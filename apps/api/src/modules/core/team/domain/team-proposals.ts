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
  fileIds: z.array(z.uuid()).max(PRODUCT_PHOTOS_MAX).default([]),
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
      about: `product shots or a 3D model of one product, by the Product designer: {"make": "shots" or "model3d", "fileIds": [ids of photos of the product the person sent, up to ${PRODUCT_PHOTOS_MAX}], "note": "the setting for shots, or what to change"}. Shots need a photo; a 3D model can be made from words alone.`,
      schema: productWork,
      offered: async () => (await this.flags.isEnabled("agents")) && (await this.flags.isEnabled("ai_media")),
      confirm: async ({ workspaceId, userId }, payload) => {
        await this.team.assertOpen();
        const work = await this.productWork.ask(workspaceId, userId, payload);
        return { target: "product_work", id: work.taskId };
      },
    });
  }
}
