import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeedbackTargets } from "@/modules/core/ai/ai.module";
import { PLAN_ACTION } from "./plan-rules";
import { PRODUCT_MODEL_ACTION, PRODUCT_PREVIEW_ACTION, PRODUCT_SHOT_ACTION } from "./product-rules";
import { TALK_ACTION } from "./role-work-rules";
import { TEAM_CHAT } from "./roles";
import { DESIGN_ACTION, TASK_ACTION } from "./task-rules";
import { VIDEO_ACTION, VIDEO_MAKE } from "./video-rules";

const json = (value: unknown): string => JSON.stringify(value, null, 2);

/**
 * What the team makes, rated like a chat reply (docs/features/output-feedback.md): a role's answer
 * in a talk, a campaign's plan, a task's draft and each picture of a set.
 */
@Injectable()
export class TeamFeedback implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: FeedbackTargets,
  ) {}

  onModuleInit(): void {
    this.targets.register("role_reply", {
      find: async (workspaceId, id) => {
        const row = await this.prisma.roleChatMessage.findFirst({ where: { id, role: "assistant", chat: { workspaceId } }, select: { credits: true, model: true, provider: true, chat: { select: { role: true } } } });
        return row ? { action: TALK_ACTION, role: row.chat.role, credits: row.credits, model: row.model, provider: row.provider } : null;
      },
      show: async (id) => {
        const row = await this.prisma.roleChatMessage.findUnique({ where: { id }, select: { content: true, createdAt: true } });
        return row ? { ...row, status: "complete" } : null;
      },
      asked: async (id) => {
        const reply = await this.prisma.roleChatMessage.findUnique({ where: { id }, select: { chatId: true, createdAt: true } });
        if (!reply) return null;
        const asked = await this.prisma.roleChatMessage.findFirst({ where: { chatId: reply.chatId, role: "user", createdAt: { lt: reply.createdAt } }, orderBy: { createdAt: "desc" }, select: { content: true } });
        return asked?.content ?? null;
      },
    });

    this.targets.register("campaign_plan", {
      find: async (workspaceId, id) => {
        const row = await this.prisma.campaignPlan.findFirst({ where: { id, workspaceId }, select: { credits: true, model: true, provider: true } });
        return row ? { action: PLAN_ACTION, role: TEAM_CHAT, ...row } : null;
      },
      // Approved, a plan's lines are its tasks.
      show: async (id) => {
        const row = await this.prisma.campaignPlan.findUnique({ where: { id }, select: { status: true, lines: true, createdAt: true, tasks: { orderBy: { createdAt: "asc" }, select: { role: true, what: true } } } });
        return row ? { content: json(row.status === "draft" ? row.lines : row.tasks), status: row.status, createdAt: row.createdAt } : null;
      },
      asked: async (id) => (await this.prisma.campaignPlan.findUnique({ where: { id }, select: { campaign: { select: { goal: true } } } }))?.campaign.goal ?? null,
    });

    this.targets.register("task_draft", {
      find: async (workspaceId, id) => {
        const row = await this.prisma.taskDraft.findFirst({ where: { id, workspaceId }, select: { credits: true, model: true, provider: true, preview: true, fileId: true, text: true, task: { select: { role: true, make: true } } } });
        if (!row) return null;
        const action = row.task.make === "model3d" ? (row.preview ? PRODUCT_PREVIEW_ACTION : PRODUCT_MODEL_ACTION) : row.task.make === VIDEO_MAKE ? VIDEO_ACTION : TASK_ACTION;
        return { action, role: row.task.role, credits: row.credits, model: row.model, provider: row.provider };
      },
      show: async (id) => {
        const row = await this.prisma.taskDraft.findUnique({ where: { id }, select: { text: true, fileId: true, preview: true, version: true, createdAt: true, task: { select: { make: true } } } });
        if (!row) return null;
        // A video: the lines it was made from, and its file.
        const content = row.task.make === VIDEO_MAKE ? `${row.text}\n\n(a video${row.fileId ? `, file ${row.fileId}` : ", file deleted"})` : row.text || (row.fileId ? `A 3D model${row.preview ? " (preview)" : ""}: file ${row.fileId}` : "");
        return { content, status: `version ${row.version}`, createdAt: row.createdAt };
      },
      asked: (id) => this.askedOfDraft(id),
    });

    this.targets.register("draft_picture", {
      find: async (workspaceId, id) => {
        const row = await this.prisma.taskDraftPicture.findFirst({ where: { id, workspaceId }, select: { model: true, provider: true, draft: { select: { task: { select: { role: true, make: true } } } } } });
        if (!row) return null;
        return { action: row.draft.task.make === "shots" ? PRODUCT_SHOT_ACTION : DESIGN_ACTION, role: row.draft.task.role, credits: null, model: row.model, provider: row.provider };
      },
      show: async (id) => {
        const row = await this.prisma.taskDraftPicture.findUnique({ where: { id }, select: { prompt: true, format: true, fileId: true, createdAt: true } });
        return row ? { content: `${row.prompt}\n\n(${row.format}${row.fileId ? `, file ${row.fileId}` : ", file deleted"})`, status: "complete", createdAt: row.createdAt } : null;
      },
      asked: async (id) => {
        const row = await this.prisma.taskDraftPicture.findUnique({ where: { id }, select: { draftId: true } });
        return row ? this.askedOfDraft(row.draftId) : null;
      },
    });
  }

  /** What a task was asked to make: its line, and the products it names. */
  private async askedOfDraft(draftId: string): Promise<string | null> {
    const row = await this.prisma.taskDraft.findUnique({ where: { id: draftId }, select: { task: { select: { what: true } } } });
    return row?.task.what ?? null;
  }
}
