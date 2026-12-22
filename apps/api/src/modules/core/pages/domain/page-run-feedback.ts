import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeedbackTargets } from "@/modules/core/ai/ai.module";
import { PAGE_ACTION, PAGE_WRITER } from "./page-run-rules";

/** The Web designer's draft of a custom page, rated like a chat reply (docs/features/output-feedback.md). Only a run that wrote the page can be rated. */
@Injectable()
export class PageRunFeedback implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: FeedbackTargets,
  ) {}

  onModuleInit(): void {
    this.targets.register("page_run", {
      find: async (workspaceId, id) => {
        const row = await this.prisma.storePageRun.findFirst({ where: { id, status: "done", page: { store: { workspaceId } } }, select: { credits: true, model: true, provider: true } });
        return row ? { action: PAGE_ACTION, role: PAGE_WRITER, ...row } : null;
      },
      // The page itself may have been edited since: staff see what it is now.
      show: async (id) => {
        const row = await this.prisma.storePageRun.findUnique({ where: { id }, select: { status: true, createdAt: true, page: { select: { title: true, draft: true } } } });
        return row ? { content: JSON.stringify({ title: row.page.title, page: row.page.draft }, null, 2), status: row.status, createdAt: row.createdAt } : null;
      },
      asked: async (id) => (await this.prisma.storePageRun.findUnique({ where: { id }, select: { note: true } }))?.note ?? null,
    });
  }
}
