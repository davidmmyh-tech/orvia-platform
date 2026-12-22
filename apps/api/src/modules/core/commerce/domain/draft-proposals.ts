import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { ProposalKinds } from "@/modules/core/ai/ai.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { MAX_PICTURES } from "./catalog-rules";
import { DRAFT_WORDS_MAX, DRAFTS_PER_REQUEST } from "./product-draft-rules";
import { ProductDrafts } from "./product-drafts";

const productDrafts = z.object({
  items: z
    .array(
      z.object({
        words: z.string().trim().min(1).max(DRAFT_WORDS_MAX),
        fileIds: z.array(z.uuid()).max(MAX_PICTURES).default([]),
        productId: z.uuid().nullish(),
      }),
    )
    .min(1)
    .max(DRAFTS_PER_REQUEST),
});

/**
 * Products the Team lead hands to the Store manager (docs/features/ai-and-chat.md, Proposals):
 * confirmed, each is drafted by the Store manager's own service, and is a draft until approved on
 * the products page.
 */
@Injectable()
export class DraftProposals implements OnModuleInit {
  constructor(
    private readonly kinds: ProposalKinds,
    private readonly drafts: ProductDrafts,
    private readonly stores: Stores,
    private readonly flags: FeatureFlags,
  ) {}

  onModuleInit(): void {
    this.kinds.register({
      kind: "product_drafts",
      about: `products for the store, prepared by the Store manager as drafts: {"items": [{"words": "what the person said about one product: what it is, its options, and its price and stock only if they gave them", "fileIds": [ids of its pictures the person sent], "productId": the id of a product to improve, or null for a new one}]}, up to ${DRAFTS_PER_REQUEST} products. Never invent a price or a stock number.`,
      schema: productDrafts,
      offered: () => this.flags.isEnabled("sites"),
      confirm: async ({ workspaceId, userId }, payload) => {
        await this.stores.assertOpen();
        const made = await this.drafts.ask(workspaceId, userId, { items: payload.items.map(({ productId, ...item }) => ({ ...item, ...(productId ? { productId } : {}) })) });
        return { target: "product_drafts", id: made[0]?.id ?? null };
      },
    });
  }
}
