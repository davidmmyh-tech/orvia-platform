import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { Proposals, WaitingWork } from "@/modules/core/ai/ai.module";
import { SITE_WRITER } from "./site-fill-rules";
import { Stores } from "./stores";

/** The Web designer's proposal for a public store, while it waits (docs/features/ai-and-chat.md, What's waiting for me). Only the owner and admins answer it. */
@Injectable()
export class SiteFillWaiting implements OnModuleInit {
  constructor(
    private readonly waiting: WaitingWork,
    private readonly stores: Stores,
    private readonly proposals: Proposals,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    this.waiting.register({
      kind: "site_fill",
      managersOnly: true,
      waiting: async (workspaceId) => {
        await this.stores.assertOpen();
        const fills = await this.prisma.storeSiteFill.findMany({ where: { proposal: "open", store: { workspaceId } }, orderBy: { createdAt: "desc" }, select: { id: true, note: true, createdAt: true, finishedAt: true } });
        const chats = await this.proposals.chatsOf(workspaceId, fills.map((fill) => fill.id));
        return fills.map((fill) => ({ kind: "site_fill" as const, id: fill.id, state: "review" as const, role: SITE_WRITER, title: fill.note ?? "", campaignId: null, campaignTitle: null, chatId: chats.get(fill.id) ?? null, at: fill.finishedAt ?? fill.createdAt }));
      },
    });
  }
}
