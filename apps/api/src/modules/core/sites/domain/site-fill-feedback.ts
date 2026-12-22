import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeedbackTargets } from "@/modules/core/ai/ai.module";
import { SITE_FILL_ACTION, SITE_WRITER } from "./site-fill-rules";

/** The Web designer's draft of a site, rated like a chat reply (docs/features/output-feedback.md). Only a run that made something can be rated. */
@Injectable()
export class SiteFillFeedback implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: FeedbackTargets,
  ) {}

  onModuleInit(): void {
    this.targets.register("site_fill", {
      find: async (workspaceId, id) => {
        const row = await this.prisma.storeSiteFill.findFirst({ where: { id, status: "done", store: { workspaceId } }, select: { credits: true, model: true, provider: true } });
        return row ? { action: SITE_FILL_ACTION, role: SITE_WRITER, ...row } : null;
      },
      // A draft store's run was saved as it went: only a proposal keeps what it wrote.
      show: async (id) => {
        const row = await this.prisma.storeSiteFill.findUnique({ where: { id }, select: { changes: true, filled: true, pictures: true, proposal: true, status: true, createdAt: true } });
        if (!row) return null;
        const content = row.changes ? JSON.stringify(row.changes, null, 2) : `${row.filled} settings written and ${row.pictures} pictures made, saved into the site.`;
        return { content, status: row.proposal ?? row.status, createdAt: row.createdAt };
      },
      asked: async (id) => {
        const row = await this.prisma.storeSiteFill.findUnique({ where: { id }, select: { note: true, groupKey: true } });
        return row ? [row.groupKey ? `Only: ${row.groupKey}` : "The whole site", row.note].filter(Boolean).join("\n\n") : null;
      },
    });
  }
}
