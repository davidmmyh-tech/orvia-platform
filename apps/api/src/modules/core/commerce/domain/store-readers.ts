import { Injectable, type OnModuleInit } from "@nestjs/common";
import { WorkspaceReaders } from "@/modules/core/ai/ai.module";
import { Discounts } from "./discounts";
import { MerchantOrders } from "./merchant-orders";
import { findByWords } from "./product-search-rules";
import { Products } from "./products";
import { Sales } from "./sales";

/**
 * What the Team chat can read of the store (docs/features/ai-and-chat.md, Reading), through the
 * catalog's and the orders' own services: what the person could see on those pages. A cost and a
 * shopper's details never reach it; money on the sales page only for the owner and admins.
 */
@Injectable()
export class StoreReaders implements OnModuleInit {
  constructor(
    private readonly readers: WorkspaceReaders,
    private readonly products: Products,
    private readonly orders: MerchantOrders,
    private readonly sales: Sales,
    private readonly discounts: Discounts,
  ) {}

  /**
   * The products a question is about (stage 12: "tote bag" missed "Real leather tote", as the page's
   * own search looks for the words as one phrase, and the Team chat then said there was no such
   * product). The page's search first; with nothing found, its words one by one (`findByWords`),
   * those with the most of them first. `near`: what the store has, when no word is in any name.
   */
  private async search(workspaceId: string, query: string) {
    const list = async (q: string) => (await this.products.list(workspaceId, q ? { q } : {})).items;
    const whole = await list(query);
    if (whole.length > 0 || query === "") return { found: whole, near: [] };
    const found = await findByWords(query, list);
    return { found, near: found.length > 0 ? [] : await list("") };
  }

  onModuleInit(): void {
    this.readers.register({
      name: "products",
      about: "the store's products, newest first: id, name, state, lowest and highest price (in minor units of EGP), stock, how many variants. The question searches by name, in Arabic or English: one or two words that must be in it; with no question, all of them.",
      read: async ({ workspaceId }, query) => {
        const { found, near } = await this.search(workspaceId, query);
        if (found.length > 0 || query === "") return found;
        return near.length > 0 ? { note: `No product has these words in its name. What the store does have, newest first: one of these may be it under another name`, products: near } : "The store has no product yet.";
      },
    });
    this.readers.register({
      name: "product",
      about: "one product in full: its texts, options, each variant's price, sale price and stock, its specs and categories. The question is its name.",
      read: async ({ workspaceId }, query) => {
        const { found, near } = await this.search(workspaceId, query);
        // More than one fits: which one is not guessed.
        if (query !== "" && found.length > 1) return { note: "More than one product fits. Ask for one of these by its whole name", names: found.map((product) => product.title) };
        if (found[0]) return this.products.get(workspaceId, found[0].id);
        return near.length > 0 ? { note: "No product has these words in its name. Ask for one of these by its whole name, if it is one of them", names: near.map((product) => product.title) } : "The store has no product yet.";
      },
    });
    this.readers.register({
      name: "orders",
      about: "the store's latest orders: reference, status, total, when placed, and how many orders are in each status. The question searches by reference.",
      read: async ({ workspaceId }, query) => this.orders.list(workspaceId, query ? { q: query } : {}),
    });
    this.readers.register({
      name: "sales",
      moneyOnly: true,
      about: "the store's sales over the last 30 days compared with the 30 before: money, orders, best products, visits. The question may be today, 7d, 30d or month.",
      read: async ({ workspaceId }, query) => this.sales.read(workspaceId, { period: (["today", "7d", "30d", "month"] as const).find((period) => period === query.trim()) ?? "30d" }, true),
    });
    this.readers.register({
      name: "discounts",
      about: "the store's discounts: codes and automatic ones, what they take off, when they run, and how often they were used.",
      read: async ({ workspaceId }) => this.discounts.list(workspaceId),
    });
  }
}
