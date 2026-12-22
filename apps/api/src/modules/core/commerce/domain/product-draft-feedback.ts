import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeedbackTargets } from "@/modules/core/ai/ai.module";
import { DRAFT_ACTION, DRAFT_ROLE } from "./product-draft-rules";

/** The Store manager's drafts, rated like a chat reply (docs/features/output-feedback.md). Only one that came back can be rated. */
@Injectable()
export class ProductDraftFeedback implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: FeedbackTargets,
  ) {}

  onModuleInit(): void {
    this.targets.register("product_draft", {
      find: async (workspaceId, id) => {
        const row = await this.prisma.productDraft.findFirst({ where: { id, status: "done", store: { workspaceId } }, select: { credits: true, model: true, provider: true } });
        return row ? { action: DRAFT_ACTION, role: DRAFT_ROLE, ...row } : null;
      },
      show: async (id) => {
        const row = await this.prisma.productDraft.findUnique({ where: { id }, select: { proposal: true, decision: true, status: true, createdAt: true } });
        return row ? { content: row.proposal ? JSON.stringify(row.proposal, null, 2) : "", status: row.decision ?? row.status, createdAt: row.createdAt } : null;
      },
      asked: async (id) => {
        const row = await this.prisma.productDraft.findUnique({ where: { id }, select: { words: true, note: true } });
        return row ? [row.words, row.note].filter(Boolean).join("\n\n") : null;
      },
    });
  }
}
