import { Injectable, type OnModuleInit } from "@nestjs/common";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { isNamed, NEW_PRODUCT_DAYS, type Suggestion, SUGGEST_AHEAD_DAYS, Suggestions } from "@/modules/core/ai/ai.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { Catalogs } from "./catalogs";

const DAY = 86_400_000;
/** How many of each are looked at, for the first no campaign names. */
const LOOKED_AT = 10;
/** A stored `{ en, ar }`, a missing language as empty. */
const both = (stored: unknown) => ({ en: "", ar: "", ...(stored as Partial<Record<"en" | "ar", string>>) });

/** What the store gives the chat to suggest (docs/features/ai-and-chat.md, Suggestions): a discount about to end or start, and a new product, that no campaign names yet. */
@Injectable()
export class StoreSuggestions implements OnModuleInit {
  constructor(
    private readonly suggestions: Suggestions,
    private readonly stores: Stores,
    private readonly catalogs: Catalogs,
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.suggestions.register(async (workspaceId) => {
      await this.stores.assertOpen();
      const { id: storeId } = await this.catalogs.storeOf(workspaceId);
      const now = this.clock.now();
      const soon = new Date(now.getTime() + SUGGEST_AHEAD_DAYS * DAY);
      const select = { id: true, code: true, name: true, startsAt: true, endsAt: true } as const;
      const [texts, ending, starting, products] = await Promise.all([
        this.suggestions.campaignTexts(workspaceId),
        this.prisma.discount.findMany({ where: { storeId, endedAt: null, startsAt: { lte: now }, endsAt: { gt: now, lte: soon } }, orderBy: { endsAt: "asc" }, take: LOOKED_AT, select }),
        this.prisma.discount.findMany({ where: { storeId, endedAt: null, startsAt: { gt: now, lte: soon } }, orderBy: { startsAt: "asc" }, take: LOOKED_AT, select }),
        this.prisma.product.findMany({ where: { storeId, archivedAt: null, publishedAt: { gte: new Date(now.getTime() - NEW_PRODUCT_DAYS * DAY) } }, orderBy: { publishedAt: "desc" }, take: LOOKED_AT, select: { id: true, title: true } }),
      ]);
      const discount = (kind: "discount_ending" | "discount_starting", rows: typeof ending): Suggestion[] =>
        rows.map((row) => ({ kind, ref: row.id, name: row.code ? { en: row.code, ar: row.code } : both(row.name), at: kind === "discount_ending" ? row.endsAt : row.startsAt }));
      const found: Suggestion[] = [...discount("discount_ending", ending), ...discount("discount_starting", starting), ...products.map((row) => ({ kind: "new_product" as const, ref: row.id, name: both(row.title), at: null }))];
      return found.filter((each) => !isNamed([each.name.en, each.name.ar], texts));
    });
  }
}
