import { Injectable, type OnModuleInit } from "@nestjs/common";
import { formatMoney } from "@orvistra/templates";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { type CatalogOnSource, type OnDiscountFacts, type OnProductFacts, PutOn } from "@/modules/core/team/team.module";
import { STORE_COUNTRY, STORE_CURRENCY, STORE_MINOR_UNITS, textOf } from "./catalog-rules";
import { offerLine, pageDiscount, runningWhere, stateOf } from "./discount-rules";
import { listPrice } from "./store-catalog-rules";

/** How many products and discounts a form is offered to choose among. */
const OFFERED = 50;

const money = (amount: number, language: "en" | "ar"): string => formatMoney(amount, STORE_CURRENCY, STORE_MINOR_UNITS, language, STORE_COUNTRY);
const both = (write: (language: "en" | "ar") => string) => ({ en: write("en"), ar: write("ar") });

const productSelect = { id: true, title: true, variants: { where: { archivedAt: null }, select: { price: true, salePrice: true, stock: true } } } as const;
const discountSelect = { id: true, code: true, valueKind: true, value: true, minimumSubtotal: true, startsAt: true, endsAt: true, endedAt: true, usageLimit: true, used: true } as const;

/**
 * What the store's catalog gives to be written on a picture or a video (docs/features/ai-media.md,
 * What goes on): a product's name and the price its page shows (the lowest variant's, with the
 * price crossed out beside it where the store's own rule shows one: `listPrice`), and a discount
 * worded from its own facts (`offerLine`). Every amount is written by `formatMoney`. Registered
 * with the team at start, which builds on nothing of the store. A cost, a stock number and a SKU
 * never leave here.
 */
@Injectable()
export class CatalogOnFacts implements OnModuleInit, CatalogOnSource {
  constructor(
    private readonly prisma: PrismaService,
    private readonly putOn: PutOn,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.putOn.registerCatalog(this);
  }

  async product(workspaceId: string, productId: string): Promise<OnProductFacts | null> {
    const row = await this.prisma.product.findFirst({ where: { id: productId, archivedAt: null, store: { workspaceId } }, select: { ...productSelect, storeId: true } });
    if (!row) return null;
    const [facts] = await this.priced(row.storeId, [row]);
    return facts!;
  }

  async discount(workspaceId: string, discountId: string): Promise<OnDiscountFacts | null> {
    const row = await this.prisma.discount.findFirst({ where: { id: discountId, store: { workspaceId } }, select: discountSelect });
    return row ? this.worded(row) : null;
  }

  async offered(workspaceId: string): Promise<{ products: OnProductFacts[]; discounts: OnDiscountFacts[] }> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true } });
    if (!store) return { products: [], discounts: [] };
    const [products, discounts] = await Promise.all([
      this.prisma.product.findMany({ where: { storeId: store.id, archivedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: OFFERED, select: productSelect }),
      this.prisma.discount.findMany({ where: { storeId: store.id, endedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: OFFERED, select: discountSelect }),
    ]);
    // A discount that is over is not offered: it would be left off.
    return { products: await this.priced(store.id, products), discounts: discounts.map((row) => this.worded(row)).filter((discount) => discount.state !== "over") };
  }

  /** Each product with the price its page shows now: its sale price, then a discount the store's pages show by themselves. */
  private async priced(storeId: string, rows: Array<{ id: string; title: unknown; variants: Array<{ price: number | null; salePrice: number | null; stock: number | null }> }>): Promise<OnProductFacts[]> {
    const running = await this.prisma.discount.findMany({
      where: { ...runningWhere(storeId, this.clock.now()), kind: "automatic", target: "products", minimumSubtotal: null },
      select: { id: true, kind: true, valueKind: true, value: true, target: true, minimumSubtotal: true, usageLimit: true, used: true, products: { select: { productId: true } } },
    });
    const rules = running.filter((rule) => rule.usageLimit === null || rule.used < rule.usageLimit).map((rule) => ({ ...rule, productIds: rule.products.map((item) => item.productId) }));
    return rows.map((row) => {
      const shown = listPrice(row.variants, (unitPrice) => pageDiscount(rules, row.id, unitPrice));
      return { id: row.id, name: textOf(row.title), price: shown.price === null ? null : { now: both((language) => money(shown.price!, language)), was: shown.compareAt === null ? null : both((language) => money(shown.compareAt!, language)), from: shown.from } };
    });
  }

  private worded(row: { id: string; code: string | null; valueKind: "percent" | "fixed"; value: number; minimumSubtotal: number | null; startsAt: Date; endsAt: Date | null; endedAt: Date | null; usageLimit: number | null; used: number }): OnDiscountFacts {
    const state = stateOf(row, this.clock.now());
    return { id: row.id, offer: both((language) => offerLine(row, language, money)), state: state === "active" || state === "scheduled" ? state : "over" };
  }
}
