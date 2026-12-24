import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { Campaigns, ProposalKinds } from "@/modules/core/ai/ai.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { PLAN_MAX_TASKS, PLAN_MAKERS, TASK_WHAT_MAX } from "./plan-rules";
import { Plans } from "./plans";
import { PRODUCT_MAKES, PRODUCT_PHOTOS_MAX } from "./product-rules";
import { ProductWork } from "./product-work";
import { Team } from "./team";

const MAX_GOAL = 500;
const MAX_NOTE = 1_000;

const campaign = z.object({
  goal: z.string().trim().min(1).max(MAX_GOAL),
  tasks: z
    .array(
      z.object({
        role: z.enum(PLAN_MAKERS as [string, ...string[]]),
        what: z.string().trim().min(1).max(TASK_WHAT_MAX),
        products: z.array(z.string().max(200)).max(20).nullish(),
        waitsFor: z.number().int().min(1).nullish(),
      }),
    )
    .min(1)
    .max(PLAN_MAX_TASKS),
});

const productWork = z.object({
  make: z.enum(PRODUCT_MAKES),
  // At least one: the product's photo is its reference, and a product is never drawn from words (productAskProblem).
  fileIds: z.array(z.uuid()).min(1).max(PRODUCT_PHOTOS_MAX),
  note: z.string().trim().max(MAX_NOTE).default(""),
});

/**
 * What the Team lead can hand to the team (docs/features/ai-and-chat.md, Proposals): a campaign
 * with its tasks, and product shots or a 3D model. Confirming goes through the plan's and the
 * product designer's own services.
 */
@Injectable()
export class TeamProposals implements OnModuleInit {
  constructor(
    private readonly kinds: ProposalKinds,
    private readonly campaigns: Campaigns,
    private readonly plans: Plans,
    private readonly productWork: ProductWork,
    private readonly team: Team,
    private readonly flags: FeatureFlags,
  ) {}

  onModuleInit(): void {
    this.kinds.register({
      kind: "campaign",
      about: `a campaign: {"goal": "what it is for, one line", "tasks": [{"role": one of ${PLAN_MAKERS.join(", ")}, "what": "what to make, under ${TASK_WHAT_MAX} characters", "products": ["product names from the brief"], "waitsFor": the number of the task it starts from, or null}]}, at most ${PLAN_MAX_TASKS} tasks. Posts are the social role's work; pictures the designer's. Confirmed, the campaign is started from this chat and the team starts its tasks.`,
      schema: campaign,
      offered: async () => (await this.flags.isEnabled("agents")) && (await this.flags.isEnabled("ai_chat")),
      confirm: async ({ caller, userId, conversationId }, payload) => {
        await this.team.assertOpen();
        const campaignId = await this.campaigns.fromChat(caller, userId, conversationId, payload.goal);
        await this.plans.adopt(caller, userId, campaignId, payload.tasks);
        return { target: "campaign", id: campaignId };
      },
    });
    this.kinds.register({
      kind: "product_work",
      about: `product shots or a 3D model of one product, by the Product designer: {"make": "shots" or "model3d", "fileIds": [ids of photos of the product the person sent, up to ${PRODUCT_PHOTOS_MAX}], "note": "the setting for shots, or what to change"}. A photo of the product is its reference: shots keep the product exactly as the photo shows it, so the note says only the setting and the mood; never describe the product's look, and never ask for another product, container, colour, flavour or size than a photo shows (for those, a photo of that very product is needed). A pack or a box of one item needs one photo of the item: the note says how many of it to show together and how. A set of different items needs a photo of each item, all in "fileIds": the note says they are a set and how they sit together, and an item with no photo is not in it until the person sends its photo. A product's picture is never made up: "fileIds" always holds at least one photo of this very product that the person sent in this chat, for shots and for a 3D model alike. You check every reference before you propose, from what its words say, and you decide: a photo that shows the product whole, sharp and well lit is used as it is. What is wrong only around the product (a hand, other objects, a busy background, a shadow) is put right by the work itself: say so in the note. What is wrong with the product in the photo (cut off by the frame, partly covered, blurred, too dark, its label unreadable, or not this product) cannot be put right without making it up: leave that photo out, tell the person in a line what is wrong with it, and ask for a better one. With no usable photo, propose nothing: ask the person to send a photo of the product here in the chat. Never propose it from a description, and never from a photo of something else.`,
      schema: productWork,
      // The photos are the person's own from this chat; with none left, there is nothing to start from.
      keepPictures: (payload, sent) => {
        const fileIds = payload.fileIds.filter((id) => sent.has(id));
        return fileIds.length > 0 ? { ...payload, fileIds } : null;
      },
      offered: async () => (await this.flags.isEnabled("agents")) && (await this.flags.isEnabled("ai_media")),
      confirm: async ({ workspaceId, userId }, payload) => {
        await this.team.assertOpen();
        const work = await this.productWork.ask(workspaceId, userId, payload);
        return { target: "product_work", id: work.taskId };
      },
    });
  }
}
