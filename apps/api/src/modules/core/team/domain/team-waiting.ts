import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { WAITING_LISTED, type WaitingItem, type WaitingState, WaitingWork } from "@/modules/core/ai/ai.module";
import { TEAM_CHAT } from "./roles";
import type { TaskWorkDto } from "./task-work.dto";
import { Tasks } from "./tasks";
import { Team } from "./team";

const stateOf = (task: TaskWorkDto): WaitingState => (task.status === "in_review" ? "review" : task.status === "failed" ? "failed" : "paused");

/**
 * The team's work that waits for a person (docs/features/ai-and-chat.md, What's waiting for me):
 * the tasks the Tasks page lists under "needs you", by its own rule, and the campaigns' plans
 * nobody approved yet. Nothing while the flag `agents` is off: nothing could be answered.
 */
@Injectable()
export class TeamWaiting implements OnModuleInit {
  constructor(
    private readonly waiting: WaitingWork,
    private readonly team: Team,
    private readonly tasks: Tasks,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    this.waiting.register({
      kind: "task",
      waiting: async (workspaceId) => {
        await this.team.assertOpen();
        const { items } = await this.tasks.list(workspaceId, { group: "needs_you" });
        return items.map((task): WaitingItem => ({ kind: "task", id: task.taskId, state: stateOf(task), role: task.role, title: task.what, campaignId: task.campaignId, campaignTitle: task.campaignTitle, chatId: task.chatId, at: task.updatedAt }));
      },
    });
    this.waiting.register({
      kind: "plan",
      waiting: async (workspaceId) => {
        await this.team.assertOpen();
        const plans = await this.prisma.campaignPlan.findMany({ where: { workspaceId, status: "draft" }, orderBy: { createdAt: "desc" }, take: WAITING_LISTED, select: { campaignId: true, createdAt: true, campaign: { select: { title: true, conversation: { select: { id: true } } } } } });
        return plans.map((plan): WaitingItem => ({ kind: "plan", id: plan.campaignId, state: "review", role: TEAM_CHAT, title: plan.campaign.title, campaignId: plan.campaignId, campaignTitle: plan.campaign.title, chatId: plan.campaign.conversation?.id ?? null, at: plan.createdAt }));
      },
    });
  }
}
