import { Injectable, type OnModuleInit } from "@nestjs/common";
import { picturesInRichText, type RichText, richTextOf } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { inStore, type PictureSource, StoreChanges, StorePictureSources, type StoreScope, StoreSites } from "@/modules/core/sites/sites.module";
import { STORE_CURRENCY, STORE_MINOR_UNITS, textOf } from "./catalog-rules";
import { CommerceEvent } from "./commerce.events";
import { documentsOf } from "./product-view";
import { choicesOf, type SpecType, specValuesOf } from "./spec-rules";
import type { ListStoreProductsDto, StoreCatalogAddressesDto, StoreCatalogDto, StoreProductCardDto, StoreProductDto, StoreProductsDto, StoreShelvesDto } from "./store-catalog.dto";
import { pageDiscount, runningWhere } from "./discount-rules";
import { HOME_SHELVES, isAvailable, isProductKey, keyRange, likePattern, listPrice, OTHERS_SHOWN, type PageOff, pagesOf, productKey, quickBuyVariant, SHELF_PRODUCTS, shownPrice, SITEMAP_PRODUCTS, specFilters, STORE_LIST_PAGE } from "./store-catalog-rules";

const live = { archivedAt: null } as const;
/** A product a store shows: published, and not archived. Every read here starts from this and the request's store. */
const shown = (scope: StoreScope) => ({ ...inStore(scope), publishedAt: { not: null }, archivedAt: null }) satisfies Prisma.ProductWhereInput;

const cardSelect = {
  id: true,
  slug: true,
  title: true,
  featured: true,
  variants: { where: live, select: { id: true, price: true, salePrice: true, stock: true } },
  buyerFields: { orderBy: { position: "asc" }, select: { id: true, label: true, required: true, maxLength: true } },
  pictures: { orderBy: { position: "asc" }, select: { fileId: true, alt: true } },
} satisfies Prisma.ProductSelect;
/** The same as SQL, for a query on `products p`. */
const shownSql = (scope: StoreScope) => Prisma.sql`p.store_id = ${scope.storeId}::uuid AND p.published_at IS NOT NULL AND p.archived_at IS NULL`;
/** A list's own order: the featured ones first, then the newest. */
const FIRST = Prisma.sql`p.featured DESC, p.published_at DESC, p.id`;
type CardRow = Prisma.ProductGetPayload<{ select: typeof cardSelect }>;

const productSelect = {
  ...cardSelect,
  description: true,
  specs: true,
  updatedAt: true,
  options: { orderBy: { position: "asc" }, select: { id: true, name: true, values: { orderBy: { position: "asc" }, select: { id: true, label: true } } } },
  variants: { where: live, orderBy: { position: "asc" }, select: { id: true, price: true, salePrice: true, stock: true, pictureFileId: true, values: { select: { optionId: true, valueId: true } } } },
  categories: { orderBy: { category: { position: "asc" } }, select: { category: { select: { id: true, slug: true, name: true } } } },
  sections: { orderBy: { position: "asc" }, select: { id: true, title: true, content: true } },
} satisfies Prisma.ProductSelect;

/** `ready`: the files that are still pictures of the workspace. A cover that is gone gives way to the next picture. `offFor`: a product's page discount. */
function toCard(row: CardRow, ready: ReadonlySet<string>, offFor: (productId: string) => PageOff): StoreProductCardDto {
  const picture = row.pictures.find((item) => ready.has(item.fileId));
  return { id: row.id, key: productKey(row.id), slug: row.slug, title: textOf(row.title), coverFileId: picture?.fileId ?? null, coverAlt: textOf(picture?.alt), ...listPrice(row.variants, offFor(row.id)), featured: row.featured, buyVariantId: quickBuyVariant(row.variants, row.buyerFields.some((field) => field.required)) };
}

/**
 * A store's catalog as its pages read it (docs/features/commerce/storefront-catalog.md): only
 * products that are published and not archived, of the request's own store, and never a cost, a
 * SKU or a stock number. Also what makes a public store's pages follow its catalog: its product
 * pictures get public copies, and a change clears the pages the sites app keeps.
 */
@Injectable()
export class StoreCatalog implements PictureSource, OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sites: StoreSites,
    private readonly sources: StorePictureSources,
    private readonly changes: StoreChanges,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreCatalog.name);
  }

  onModuleInit(): void {
    this.sources.add(this);
  }

  /** What every list page needs: the currency, the categories that have something to show, and what a list is narrowed by. */
  async catalog(scope: StoreScope): Promise<StoreCatalogDto> {
    const onSale = this.onSale((await this.pageOffs(scope)).productIds);
    const [categories, specs, products, [sale]] = await Promise.all([
      this.prisma.category.findMany({ where: inStore(scope), orderBy: { position: "asc" }, select: { id: true, slug: true, name: true, _count: { select: { products: { where: { product: shown(scope) } } } } } }),
      this.prisma.specDefinition.findMany({ where: { ...inStore(scope), filterable: true, type: "choice" }, orderBy: { position: "asc" }, select: { id: true, name: true, choices: true } }),
      this.prisma.product.count({ where: shown(scope) }),
      this.prisma.$queryRaw<Array<{ total: number }>>`SELECT count(*)::int AS total FROM products p WHERE ${shownSql(scope)} AND ${onSale}`,
    ]);
    return {
      currency: STORE_CURRENCY,
      minorUnits: STORE_MINOR_UNITS,
      products,
      onSale: sale?.total ?? 0,
      categories: categories.filter((category) => category._count.products > 0).map((category) => ({ id: category.id, slug: category.slug, name: textOf(category.name), products: category._count.products })),
      filters: specs.map((spec) => ({ id: spec.id, name: textOf(spec.name), choices: choicesOf(spec.choices) })).filter((spec) => spec.choices.length > 0),
    };
  }

  /**
   * One page of a list: the whole store or one category, narrowed by price and by specs' choices,
   * and by words when it is a search (`words`, already tidied). Null: no such category. The ids
   * are found by one query the indexes answer (trigram on titles and SKUs, GIN on specs); the
   * rows are then read as every card is.
   */
  async products(scope: StoreScope, query: ListStoreProductsDto, words: string | null = null): Promise<StoreProductsDto | null> {
    let categoryId: string | null = null;
    if (query.category !== undefined) {
      const category = await this.prisma.category.findFirst({ where: { ...inStore(scope), slug: query.category }, select: { id: true } });
      if (!category) return null;
      categoryId = category.id;
    }
    const page = query.page ?? 1;
    const sells = Prisma.sql`(SELECT min(least(v.price, coalesce(v.sale_price, v.price))) FROM product_variants v WHERE v.product_id = p.id AND v.archived_at IS NULL AND v.price IS NOT NULL)`;
    const where: Prisma.Sql[] = [shownSql(scope)];
    if (categoryId) where.push(Prisma.sql`EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id = p.id AND pc.category_id = ${categoryId}::uuid)`);
    if (query.priceMin !== undefined) where.push(Prisma.sql`${sells} >= ${query.priceMin}`);
    if (query.priceMax !== undefined) where.push(Prisma.sql`${sells} <= ${query.priceMax}`);
    if (query.onSale) where.push(this.onSale((await this.pageOffs(scope)).productIds));
    // One of the choices asked of each spec: each is "the stored values contain this pair", which the GIN index answers.
    for (const [specId, choices] of specFilters(query.spec)) where.push(Prisma.sql`(${Prisma.join(choices.map((choice) => Prisma.sql`p.specs @> ${JSON.stringify({ [specId]: choice })}::jsonb`), " OR ")})`);
    if (words !== null) {
      const pattern = likePattern(words);
      // The words anywhere in a title or a SKU, or a title with a word close to them (a slip of the finger); both languages, no stemming.
      where.push(Prisma.sql`((p.title->>'en') ILIKE ${pattern} OR (p.title->>'ar') ILIKE ${pattern} OR ${words} <% (p.title->>'en') OR ${words} <% (p.title->>'ar') OR EXISTS (SELECT 1 FROM product_variants s WHERE s.product_id = p.id AND s.archived_at IS NULL AND s.sku ILIKE ${pattern}))`);
    }
    const order =
      query.sort === "price_asc"
        ? Prisma.sql`${sells} ASC NULLS LAST, p.id`
        : query.sort === "price_desc"
          ? Prisma.sql`${sells} DESC NULLS LAST, p.id`
          : query.sort === "newest"
            ? Prisma.sql`p.published_at DESC, p.id`
            : FIRST;
    const filter = Prisma.join(where, " AND ");
    const [found, counted] = await Promise.all([
      this.prisma.$queryRaw<Array<{ id: string }>>`SELECT p.id FROM products p WHERE ${filter} ORDER BY ${order} LIMIT ${STORE_LIST_PAGE} OFFSET ${(page - 1) * STORE_LIST_PAGE}`,
      this.prisma.$queryRaw<Array<{ total: number }>>`SELECT count(*)::int AS total FROM products p WHERE ${filter}`,
    ]);
    const total = counted[0]?.total ?? 0;
    const { items, pictureFacts } = await this.cards(scope, found.map((row) => row.id));
    return { items, total, page, pages: pagesOf(total), pictureFacts };
  }

  /**
   * What a home page made of shelves shows (sites/templates.md, "What a template uses"): the first
   * categories, each with the first of its products, and the first products on sale.
   */
  async shelves(scope: StoreScope): Promise<StoreShelvesDto> {
    const [categories, { productIds }] = await Promise.all([
      this.prisma.category.findMany({ where: { ...inStore(scope), products: { some: { product: shown(scope) } } }, orderBy: { position: "asc" }, take: HOME_SHELVES, select: { id: true, slug: true } }),
      this.pageOffs(scope),
    ]);
    const [picked, onSale] = await Promise.all([
      this.picked(scope, [], categories.map((category) => ({ category: category.id, count: SHELF_PRODUCTS }))),
      this.prisma.$queryRaw<Array<{ id: string }>>`SELECT p.id FROM products p WHERE ${shownSql(scope)} AND ${this.onSale(productIds)} ORDER BY ${FIRST} LIMIT ${SHELF_PRODUCTS}`,
    ]);
    const offers = await this.cards(scope, onSale.map((row) => row.id));
    return { shelves: categories.map((category, at) => ({ category: category.slug, items: picked.lists[at]!.items })), offers: offers.items, pictureFacts: { ...picked.pictureFacts, ...offers.pictureFacts } };
  }

  /** On sale: a variant with a lower sale price, or a product a discount its page shows is on (`productIds`). */
  private onSale(productIds: readonly string[]): Prisma.Sql {
    const sale = Prisma.sql`EXISTS (SELECT 1 FROM product_variants s WHERE s.product_id = p.id AND s.archived_at IS NULL AND s.sale_price < s.price)`;
    return productIds.length === 0 ? sale : Prisma.sql`(${sale} OR p.id IN (${Prisma.join(productIds.map((id) => Prisma.sql`${id}::uuid`))}))`;
  }

  /**
   * What a custom page's blocks show (sites/custom-pages.md): these products, and the first of
   * each list, of a category or of the whole store. What the store does not show is left out.
   */
  async picked(
    scope: StoreScope,
    productIds: readonly string[],
    lists: ReadonlyArray<{ category: string | null; count: number }>,
  ): Promise<{ products: StoreProductCardDto[]; lists: Array<{ category: string | null; count: number; items: StoreProductCardDto[] }>; pictureFacts: StoreProductsDto["pictureFacts"] }> {
    const found = await Promise.all(
      lists.map((list) =>
        this.prisma.product.findMany({
          where: { ...shown(scope), ...(list.category ? { categories: { some: { categoryId: list.category } } } : {}) },
          orderBy: [{ featured: "desc" }, { publishedAt: "desc" }, { id: "asc" }],
          take: list.count,
          select: { id: true },
        }),
      ),
    );
    const { items, pictureFacts } = await this.cards(scope, [...new Set([...productIds, ...found.flat().map((row) => row.id)])]);
    const byId = new Map(items.map((item) => [item.id, item]));
    const cardsOf = (ids: readonly string[]) => ids.flatMap((id) => byId.get(id) ?? []);
    return { products: cardsOf([...new Set(productIds)]), lists: lists.map((list, at) => ({ ...list, items: cardsOf(found[at]!.map((row) => row.id)) })), pictureFacts };
  }

  /**
   * One product by the key in its address (the start of its id). Null: no shown product of this
   * store starts so. The caller compares the slug it was asked with to the one answered and
   * sends an old address on.
   */
  async product(scope: StoreScope, key: string): Promise<StoreProductDto | null> {
    if (!isProductKey(key)) return null;
    const { from, to } = keyRange(key);
    const row = await this.prisma.product.findFirst({ where: { ...shown(scope), id: { gte: from, lte: to } }, orderBy: { createdAt: "asc" }, select: productSelect });
    if (!row) return null;
    const specs = await this.prisma.specDefinition.findMany({ where: inStore(scope), orderBy: { position: "asc" }, select: { id: true, name: true, type: true, choices: true } });
    const defined = specs.map((spec) => ({ id: spec.id, name: textOf(spec.name), type: spec.type as SpecType, choices: choicesOf(spec.choices) }));
    const byId = new Map(defined.map((spec) => [spec.id, spec]));
    const sections = row.sections
      .map((section) => ({ id: section.id, title: textOf(section.title), content: { en: richTextOf(documentsOf(section.content).en), ar: richTextOf(documentsOf(section.content).ar) } }))
      .filter((section) => section.content.en !== null || section.content.ar !== null);
    const categoryIds = row.categories.map((item) => item.category.id);
    const others = categoryIds.length === 0 ? [] : await this.prisma.product.findMany({ where: { ...shown(scope), id: { not: row.id }, categories: { some: { categoryId: { in: categoryIds } } } }, orderBy: [{ publishedAt: "desc" }, { id: "asc" }], take: OTHERS_SHOWN, select: cardSelect });

    const inSections = sections.flatMap((section) => [section.content.en, section.content.ar].flatMap((doc) => (doc ? picturesInRichText(doc) : [])));
    const pictureFacts = await this.sites.pictureFacts(scope, [...row.pictures.map((picture) => picture.fileId), ...inSections, ...others.flatMap((other) => other.pictures.map((picture) => picture.fileId))]);
    const ready = new Set(Object.keys(pictureFacts));
    // A variant's values in the order of the product's options, whatever order the rows came in.
    const position = new Map(row.options.map((option, at) => [option.id, at]));
    const { offFor } = await this.pageOffs(scope);
    return {
      id: row.id,
      key: productKey(row.id),
      slug: row.slug,
      title: textOf(row.title),
      description: textOf(row.description),
      categories: row.categories.map((item) => ({ slug: item.category.slug, name: textOf(item.category.name) })),
      options: row.options.map((option) => ({ id: option.id, name: textOf(option.name), values: option.values.map((value) => ({ id: value.id, label: textOf(value.label) })) })),
      variants: row.variants.flatMap((variant) => {
        const price = shownPrice(variant, offFor(row.id));
        if (!price) return [];
        const valueIds = [...variant.values].sort((a, b) => (position.get(a.optionId) ?? 0) - (position.get(b.optionId) ?? 0)).map((value) => value.valueId);
        return [{ id: variant.id, valueIds, ...price, available: isAvailable(variant), pictureFileId: variant.pictureFileId && ready.has(variant.pictureFileId) ? variant.pictureFileId : null }];
      }),
      pictures: row.pictures.filter((picture) => ready.has(picture.fileId)).map((picture) => ({ fileId: picture.fileId, alt: textOf(picture.alt) })),
      specs: specValuesOf(defined, row.specs).map((value) => {
        const spec = byId.get(value.specId)!;
        return { id: spec.id, name: spec.name, text: value.text ?? spec.choices.find((choice) => choice.id === value.choiceId)?.label ?? null, number: value.number };
      }),
      sections: sections as unknown as StoreProductDto["sections"],
      buyerFields: row.buyerFields.map((field) => ({ id: field.id, label: textOf(field.label), required: field.required, maxLength: field.maxLength })),
      others: others.map((other) => toCard(other, ready, offFor)),
      updatedAt: row.updatedAt.toISOString(),
      pictureFacts,
    };
  }

  /** What a store's sitemap lists from its catalog. */
  async addresses(scope: StoreScope): Promise<StoreCatalogAddressesDto> {
    const [products, categories] = await Promise.all([
      this.prisma.product.findMany({ where: shown(scope), orderBy: [{ publishedAt: "desc" }, { id: "asc" }], take: SITEMAP_PRODUCTS, select: { id: true, slug: true, updatedAt: true } }),
      this.prisma.category.findMany({ where: { ...inStore(scope), products: { some: { product: shown(scope) } } }, orderBy: { position: "asc" }, select: { slug: true, updatedAt: true } }),
    ]);
    return {
      products: products.map((product) => ({ key: productKey(product.id), slug: product.slug, updatedAt: product.updatedAt.toISOString() })),
      categories: categories.map((category) => ({ slug: category.slug, updatedAt: category.updatedAt.toISOString() })),
    };
  }

  /**
   * Called after anything in a workspace's catalog changed. A public store's pages are kept by
   * the sites app, so it is told to draw them again, and the worker brings the public picture
   * copies in line (a picture added to a shown product, a product taken off the store). Not
   * waited for and never an error: the change is saved either way, and the pages' own time limit
   * shows it within minutes.
   */
  async changed(workspaceId: string): Promise<void> {
    try {
      const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true, slug: true, publishedAt: true, suspendedAt: true } });
      if (!store?.slug || !store.publishedAt || store.suspendedAt) return;
      await this.changes.send([await this.changes.write(this.prisma, store.id, { slugs: [store.slug], pictures: true })]);
    } catch (error) {
      this.logger.warn({ event: CommerceEvent.storePagesNotCleared, workspaceId, err: error }, "A store's pages could not be told of a catalog change");
    }
  }

  /** Every file the store's shown products show: their pictures, and the pictures in their formatted sections. */
  async shown(storeId: string): Promise<string[]> {
    const where = { storeId, publishedAt: { not: null }, archivedAt: null } satisfies Prisma.ProductWhereInput;
    const [pictures, sections] = await Promise.all([
      this.prisma.productPicture.findMany({ where: { product: where }, select: { fileId: true } }),
      this.prisma.productSection.findMany({ where: { product: where }, select: { content: true } }),
    ]);
    return [...new Set([...pictures.map((picture) => picture.fileId), ...sections.flatMap((section) => sectionPictures(section.content))])];
  }

  async shows(storeId: string, fileId: string): Promise<boolean> {
    const where = { storeId, publishedAt: { not: null }, archivedAt: null } satisfies Prisma.ProductWhereInput;
    if (await this.prisma.productPicture.findFirst({ where: { fileId, product: where }, select: { id: true } })) return true;
    const sections = await this.prisma.productSection.findMany({ where: { product: where }, select: { content: true } });
    return sections.some((section) => sectionPictures(section.content).includes(fileId));
  }

  /**
   * The automatic discounts on products a store runs now, as what each takes off a product's piece
   * (commerce/discounts.md). Read for each answer: the pages are kept by the sites app, which the
   * worker's sweep tells when one starts or ends.
   */
  private async pageOffs(scope: StoreScope): Promise<{ offFor: (productId: string) => PageOff; productIds: string[] }> {
    const rows = await this.prisma.discount.findMany({
      where: { ...runningWhere(scope.storeId, this.clock.now()), kind: "automatic", target: "products", minimumSubtotal: null },
      select: { id: true, kind: true, valueKind: true, value: true, target: true, minimumSubtotal: true, usageLimit: true, used: true, products: { select: { productId: true } } },
    });
    const rules = rows.filter((row) => row.usageLimit === null || row.used < row.usageLimit).map((row) => ({ ...row, productIds: row.products.map((item) => item.productId) }));
    return { offFor: (productId) => (unitPrice) => pageDiscount(rules, productId, unitPrice), productIds: [...new Set(rules.flatMap((rule) => rule.productIds))] };
  }

  /** Cards for these ids, in their order, with their covers' facts. */
  private async cards(scope: StoreScope, ids: string[]): Promise<{ items: StoreProductCardDto[]; pictureFacts: StoreProductsDto["pictureFacts"] }> {
    if (ids.length === 0) return { items: [], pictureFacts: {} };
    const rows = await this.prisma.product.findMany({ where: { ...shown(scope), id: { in: ids } }, select: cardSelect });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const ordered = ids.flatMap((id) => byId.get(id) ?? []);
    // Every picture is asked about, so a cover that is gone gives way to the next; only the covers shown are answered.
    const facts = await this.sites.pictureFacts(scope, ordered.flatMap((row) => row.pictures.map((picture) => picture.fileId)));
    const { offFor } = await this.pageOffs(scope);
    const items = ordered.map((row) => toCard(row, new Set(Object.keys(facts)), offFor));
    const covers = new Set(items.flatMap((item) => item.coverFileId ?? []));
    return { items, pictureFacts: Object.fromEntries(Object.entries(facts).filter(([id]) => covers.has(id))) };
  }
}

const sectionPictures = (content: unknown): string[] => [documentsOf(content).en, documentsOf(content).ar].flatMap((stored) => {
  const doc: RichText | null = richTextOf(stored);
  return doc ? picturesInRichText(doc) : [];
});
