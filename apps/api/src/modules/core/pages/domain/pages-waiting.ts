import { Injectable, type OnModuleInit } from "@nestjs/common";
import { Proposals, WaitingWork } from "@/modules/core/ai/ai.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { PAGE_WRITER } from "./page-run-rules";
import { StorePages } from "./store-pages";

/** The pages the team wrote that nobody published yet (docs/features/ai-and-chat.md, What's waiting for me), by the pages list's own count (`teamDrafts`). Only the owner and admins publish one. */
@Injectable()
export class PagesWaiting implements OnModuleInit {
  constructor(
    private readonly waiting: WaitingWork,
    private readonly pages: StorePages,
    private readonly stores: Stores,
    private readonly proposals: Proposals,
  ) {}

  onModuleInit(): void {
    this.waiting.register({
      kind: "page",
      managersOnly: true,
      waiting: async (workspaceId) => {
        await this.stores.assertOpen();
        await this.pages.assertOpen();
        const drafts = await this.pages.teamDrafts(workspaceId);
        const chats = await this.proposals.chatsOf(workspaceId, drafts.map((page) => page.id));
        return drafts.map((page) => ({ kind: "page" as const, id: page.id, state: "review" as const, role: PAGE_WRITER, title: page.title.en || page.title.ar, campaignId: page.campaignId, campaignTitle: null, chatId: chats.get(page.id) ?? null, at: new Date(page.updatedAt) }));
      },
    });
  }
}
