import { Injectable, type OnModuleInit } from "@nestjs/common";
import { type WaitingItem, WaitingWork } from "@/modules/core/ai/ai.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { DRAFT_ROLE } from "./product-draft-rules";
import { ProductDrafts } from "./product-drafts";

/** The Store manager's drafts that wait for a person (docs/features/ai-and-chat.md, What's waiting for me): among those the products page lists, the ones that are not running. */
@Injectable()
export class DraftsWaiting implements OnModuleInit {
  constructor(
    private readonly waiting: WaitingWork,
    private readonly drafts: ProductDrafts,
    private readonly stores: Stores,
  ) {}

  onModuleInit(): void {
    this.waiting.register({
      kind: "product_draft",
      waiting: async (workspaceId) => {
        await this.stores.assertOpen();
        const drafts = await this.drafts.list(workspaceId);
        return drafts
          .filter((draft) => draft.status === "done" || draft.status === "failed")
          .map((draft): WaitingItem => ({ kind: "product_draft", id: draft.id, state: draft.decision === "open" ? "review" : "failed", role: DRAFT_ROLE, title: draft.proposal?.title.en || draft.proposal?.title.ar || draft.words, campaignId: null, campaignTitle: null, chatId: draft.chatId, at: new Date(draft.finishedAt ?? draft.createdAt) }));
      },
    });
  }
}
