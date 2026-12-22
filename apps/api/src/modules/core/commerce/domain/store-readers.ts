import { Injectable, type OnModuleInit } from "@nestjs/common";
import { WorkspaceReaders } from "@/modules/core/ai/ai.module";
import { Discounts } from "./discounts";
import { MerchantOrders } from "./merchant-orders";
import { Products } from "./products";
import { Sales } from "./sales";

/**
 * What the Team lead can read of the store (docs/features/ai-and-chat.md, Reading), through the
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

  onModuleInit(): void {
    this.readers.register({
      name: "products",
      about: "the store's products, newest first: name, state, lowest and highest price (in minor units of EGP), stock, how many variants. The question searches by name.",
      read: async ({ workspaceId }, query) => (await this.products.list(workspaceId, query ? { q: query } : {})).items,
    });
    this.readers.register({
      name: "product",
      about: "one product in full: its texts, options, each variant's price, sale price and stock, its specs and categories. The question is its name.",
      read: async ({ workspaceId }, query) => {
        const [found] = (await this.products.list(workspaceId, query ? { q: query } : {})).items;
        return found ? this.products.get(workspaceId, found.id) : "No product by that name.";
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
