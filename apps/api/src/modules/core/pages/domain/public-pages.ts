import { Injectable, type OnModuleInit } from "@nestjs/common";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Discounts, StoreCatalog, textOf } from "@/modules/core/commerce/commerce.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { inStore, type PictureSource, StorePictureSources, type StoreScope, StoreSites } from "@/modules/core/sites/sites.module";
import { blocksIn, bodiesOf, filesIn } from "./page-rules";
import type { PublicPageDto, PublicPageRefDto, PublicPagesDto } from "./public-pages.dto";

const refSelect = { slug: true, title: true, inMenu: true, listed: true, updatedAt: true } as const;
const refOf = (row: { slug: string; title: unknown; inMenu: boolean; listed: boolean; updatedAt: Date }): PublicPageRefDto => ({ slug: row.slug, title: textOf(row.title), inMenu: row.inMenu, listed: row.listed, updatedAt: row.updatedAt.toISOString() });

/**
 * A store's custom pages as its visitors read them (docs/features/sites/custom-pages.md): the
 * page as it was published, with what its live blocks show read now. A draft is answered only
 * when it is asked for by name, for a preview. With the `site_pages` flag off a store has none.
 */
@Injectable()
export class PublicPages implements PictureSource, OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly catalog: StoreCatalog,
    private readonly discounts: Discounts,
    private readonly sites: StoreSites,
    private readonly sources: StorePictureSources,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.sources.add(this);
  }

  async list(scope: StoreScope): Promise<PublicPagesDto> {
    if (!(await this.flags.isEnabled("site_pages"))) return { items: [] };
    const rows = await this.prisma.storePage.findMany({ where: { ...inStore(scope), publishedAt: { not: null } }, orderBy: [{ firstPublishedAt: "asc" }, { id: "asc" }], select: refSelect });
    return { items: rows.map(refOf) };
  }

  /** Null: the store shows no such page. */
  async page(scope: StoreScope, slug: string, draft: boolean): Promise<PublicPageDto | null> {
    if (!(await this.flags.isEnabled("site_pages"))) return null;
    const row = await this.prisma.storePage.findFirst({
      where: { ...inStore(scope), slug, ...(draft ? {} : { publishedAt: { not: null } }) },
      select: { ...refSelect, description: true, draft: true, live: true, store: { select: { orderChatPhone: true } } },
    });
    if (!row) return null;
    const bodies = bodiesOf(draft ? row.draft : row.live);
    const blocks = blocksIn(bodies);
    const products = blocks.flatMap((block) => (block.block === "product" || block.block === "buy" ? [block.product] : []));
    const discounts = blocks.flatMap((block) => (block.block === "discount" ? [block.discount] : []));
    // The same list asked twice (once per language) is read once.
    const lists = new Map<string, { category: string | null; count: number }>();
    for (const block of blocks) if (block.block === "products") lists.set(`${String(block.category)}:${String(block.count)}`, { category: block.category, count: block.count });
    const [picked, shownDiscounts, own] = await Promise.all([
      this.catalog.picked(scope, products, [...lists.values()]),
      this.discounts.onPage(scope.storeId, discounts, this.clock.now()),
      this.sites.pictureFacts(scope, filesIn(bodies)),
    ]);
    return {
      ...refOf(row),
      description: textOf(row.description),
      bodies: { en: bodies.en ?? null, ar: bodies.ar ?? null },
      products: picked.products,
      lists: picked.lists,
      discounts: shownDiscounts,
      chatPhone: blocks.some((block) => block.block === "chat") ? row.store.orderChatPhone : null,
      pictureFacts: { ...picked.pictureFacts, ...own },
    };
  }

  /** What public pages show: these get public copies. */
  async shown(storeId: string): Promise<string[]> {
    const rows = await this.prisma.storePage.findMany({ where: { storeId, publishedAt: { not: null } }, select: { live: true } });
    return [...new Set(rows.flatMap((row) => filesIn(bodiesOf(row.live))))];
  }

  /** A draft's pictures too: its preview asks for them, as a site's open proposal does. */
  async shows(storeId: string, fileId: string): Promise<boolean> {
    const rows = await this.prisma.storePage.findMany({ where: { storeId }, select: { live: true, draft: true } });
    return rows.some((row) => filesIn(bodiesOf(row.live)).includes(fileId) || filesIn(bodiesOf(row.draft)).includes(fileId));
  }
}
