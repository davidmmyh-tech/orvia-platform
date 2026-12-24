import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { Campaigns, ProposalKinds, type ProposalNote } from "@/modules/core/ai/ai.module";
import { SocialAccounts } from "@/modules/core/social/social.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { DESIGN_PICTURES_MAX } from "./design-rules";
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
  // Photos of the product the person sent in the chat: what the Designer's pictures show it from.
  photos: z.array(z.uuid()).max(PRODUCT_PHOTOS_MAX).nullish(),
});

const productWork = z.object({
  make: z.enum(PRODUCT_MAKES),
  // At least one: the product's photo is its reference, and a product is never drawn from words (productAskProblem).
  fileIds: z.array(z.uuid()).min(1).max(PRODUCT_PHOTOS_MAX),
  note: z.string().trim().max(MAX_NOTE).default(""),
});

/**
 * What the Team lead can hand to the team (docs/features/ai-and-chat.md, Proposals): a campaign
 * with its tasks, and product shots (the Designer's) or a 3D model (the Product designer's).
 * Confirming goes through the plan's and the product work's own services.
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
    private readonly accounts: SocialAccounts,
  ) {}

  onModuleInit(): void {
    this.kinds.register({
      kind: "campaign",
      about: `a campaign: {"goal": "what it is for and who it is for, one line", "photos": [file ids of photos of the product the person sent in this chat, or leave it out], "tasks": [{"role": one of ${PLAN_MAKERS.join(", ")}, "what": "what to make, under ${TASK_WHAT_MAX} characters", "products": ["product names from the brief"], "waitsFor": the number of the task it starts from, or null}]}, at most ${PLAN_MAX_TASKS} tasks. Posts have one writer: the social role writes every post whole, its caption included, in one task. Pictures are the designer's, in one task whose "waitsFor" is the social task, so each post gets its picture; it makes at most ${DESIGN_PICTURES_MAX} pictures, so never promise more, and with more posts say that some share one. A product is shown in a picture only from its photo, never from words: the photos the person sent of it in this chat are the Designer's reference, and every picture is drawn from them. So "photos" holds every one of them, each time: when you propose again or change a campaign, name the same photos again, also ones sent many messages ago; a campaign proposed without them loses the product. When the pictures should show a product and the person sent no photo of it in this chat, ask for one before you propose, once; if they would rather go on without, propose with no "photos" and say that the pictures will show the mood and not the product. A post carries a link only when the brief says where to send people: when the campaign needs one and the brief has none, ask where people should be sent before you propose, once. Each "what" says the idea's angle and who it speaks to, so whoever makes it needs nothing else from this chat. Confirmed, the campaign is started from this chat and the team starts its tasks.`,
      schema: campaign,
      replaces: true,
      // The photos are the person's own from this chat; any other id is dropped, and the campaign still stands.
      keepPictures: (payload, sent) => (payload.photos ? { ...payload, photos: payload.photos.filter((id) => sent.has(id)) } : payload),
      notes: async (workspaceId, payload) => {
        const notes: ProposalNote[] = [];
        if (payload.tasks.some((task) => task.role === "social") && !(await this.accounts.list(workspaceId)).some((account) => account.state === "connected")) notes.push("no_social_account");
        if (payload.tasks.some((task) => task.role === "designer") && payload.tasks.some((task) => (task.products ?? []).length > 0) && (payload.photos ?? []).length === 0) notes.push("pictures_without_product");
        return notes;
      },
      offered: async () => (await this.flags.isEnabled("agents")) && (await this.flags.isEnabled("ai_chat")),
      confirm: async ({ caller, userId, conversationId }, payload) => {
        await this.team.assertOpen();
        const campaignId = await this.campaigns.fromChat(caller, userId, conversationId, payload.goal);
        await this.plans.adopt(caller, userId, campaignId, payload.tasks, payload.photos ?? []);
        return { target: "campaign", id: campaignId };
      },
    });
    this.kinds.register({
      kind: "product_work",
      about: `product shots, or a 3D model, of one product: {"make": "shots" or "model3d", "fileIds": [ids of photos of the product the person sent, up to ${PRODUCT_PHOTOS_MAX}], "note": "the setting for shots, or what to change"}. Every picture is the Designer's work, product shots included: "shots" goes to the Designer. The Product designer makes one thing, a 3D model ("model3d"), and only when one is needed: the person asked for a 3D model, or for something only a model gives (the product turned and seen from every side on their store's page). Never propose a 3D model for pictures, in place of shots, or beside them unasked; when you are not sure which they mean, it is shots. The photos are the reference, and they go with the work every time: "fileIds" holds every photo of this product the person sent in this chat, also ones sent many messages ago, and when you propose again or change what you proposed, the same photos again. A photo of the product is its reference: shots keep the product exactly as the photo shows it, so the note says only the setting and the mood; never describe the product's look, and never ask for another product, container, colour, flavour or size than a photo shows (for those, a photo of that very product is needed). A pack or a box of one item needs one photo of the item: the note says how many of it to show together and how. A set of different items needs a photo of each item, all in "fileIds": the note says they are a set and how they sit together, and an item with no photo is not in it until the person sends its photo. A product's picture is never made up: "fileIds" always holds at least one photo of this very product that the person sent in this chat, for shots and for a 3D model alike. You check every reference before you propose, from what its words say, and you decide: a photo that shows the product whole, sharp and well lit is used as it is. What is wrong only around the product (a hand, other objects, a busy background, a shadow) is put right by the work itself: say so in the note. What is wrong with the product in the photo (cut off by the frame, partly covered, blurred, too dark, its label unreadable, or not this product) cannot be put right without making it up: leave that photo out, tell the person in a line what is wrong with it, and ask for a better one. With no usable photo, propose nothing: ask the person to send a photo of the product here in the chat. Never propose it from a description, and never from a photo of something else.`,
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
