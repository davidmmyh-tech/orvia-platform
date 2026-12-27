import type { StorefrontKey, Translator } from "@orvistra/i18n";
import { catalogPath, type CatalogRoute, formatMoney, type Language, languagePrefix, LIST_SORTS, type ListSort, type Localized, type PictureFacts, PRODUCTS_PATH, richTextOf, SEARCH_PATH, textIn, VARIANT_PARAM } from "@orvistra/templates";
import type { CatalogLinkView, CatalogListView, CatalogView, ProductCardView, ProductPickView, ProductView, ShelfView, ShownPicture } from "@orvistra/templates/view";
import { ANSWER_PREFIX } from "./cart-rules";
import { CART_COUNT_API, PRODUCT_API } from "./store-routes";
import { shownPicture } from "./picture-addresses";
import { productsAddress, type Site, usesOf } from "./site";

/**
 * From the API's catalog answers to what a template is handed (docs/features/commerce/storefront-catalog.md):
 * every text in the page's language, every price written, every link an address. Pure, and the
 * one place a list's address is read and written, so a link, a form and the canonical always agree.
 */

/** The API's answers (`apps/api/src/modules/core/commerce/domain/store-catalog.dto.ts`). */
export interface CatalogData {
  currency: string | null;
  minorUnits: number;
  products: number;
  /** How many of them are on sale. */
  onSale: number;
  categories: Array<{ id: string; slug: string; name: Localized; products: number }>;
  filters: Array<{ id: string; name: Localized; choices: Array<{ id: string; label: Localized }> }>;
}
export interface CardData {
  id: string;
  key: string;
  slug: string;
  title: Localized;
  coverFileId: string | null;
  coverAlt: Localized;
  price: number | null;
  compareAt: number | null;
  from: boolean;
  available: boolean;
  /** The variant its card adds to the cart by itself; null: it is chosen on its page. */
  buyVariantId: string | null;
}
export interface ShelvesData {
  shelves: Array<{ category: string; items: CardData[] }>;
  offers: CardData[];
  pictureFacts: Record<string, PictureFacts>;
}
export interface ProductsData {
  items: CardData[];
  total: number;
  page: number;
  pages: number;
  pictureFacts: Record<string, PictureFacts>;
}
export interface VariantData {
  id: string;
  valueIds: string[];
  price: number;
  compareAt: number | null;
  available: boolean;
  pictureFileId: string | null;
}
export interface ProductData {
  id: string;
  key: string;
  slug: string;
  title: Localized;
  description: Localized;
  categories: Array<{ slug: string; name: Localized }>;
  options: Array<{ id: string; name: Localized; values: Array<{ id: string; label: Localized }> }>;
  variants: VariantData[];
  pictures: Array<{ fileId: string; alt: Localized }>;
  specs: Array<{ id: string; name: Localized; text: Localized | null; number: number | null }>;
  sections: Array<{ id: string; title: Localized; content: Record<Language, unknown> }>;
  others: CardData[];
  buyerFields: Array<{ id: string; label: Localized; required: boolean; maxLength: number }>;
  updatedAt: string;
  pictureFacts: Record<string, PictureFacts>;
}

/** What a list's address carries beside its path. Prices are as the store writes them (`49.50`), never minor units. */
export interface ListQuery {
  q: string;
  sort: ListSort | null;
  page: number;
  priceMin: string;
  priceMax: string;
  /** Only what is on sale. */
  sale: boolean;
  spec: string[];
}
export const NO_QUERY: ListQuery = { q: "", sort: null, page: 1, priceMin: "", priceMax: "", sale: false, spec: [] };

const AMOUNT = /^\d{1,9}(?:\.\d{1,3})?$/;
const SPEC = /^[0-9a-f-]{36}:[0-9a-f-]{36}$/i;
/** The API's own bounds (`store-catalog-rules.ts`): a filter before the call, the API still checks. */
const MAX_SPECS = 10;
const MAX_QUERY = 80;
const MAX_PAGE = 10_000;
/** A list page past this one, or a narrowed one, is asked for each time: nothing a visitor makes up is kept. */
const KEPT_PAGES = 20;

type Search = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? "") : (value ?? ""));

/** A list's address as it was asked, with anything that does not read left out. */
export function readListQuery(search: Search): ListQuery {
  const sort = LIST_SORTS.find((item) => item === first(search.sort)) ?? null;
  const page = Number(first(search.page));
  const amount = (value: string): string => (AMOUNT.test(value.trim()) ? String(Number(value.trim())) : "");
  const spec = [search.spec ?? []].flat().filter((pair) => SPEC.test(pair));
  return {
    q: first(search.q).trim().slice(0, MAX_QUERY),
    sort,
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
    priceMin: amount(first(search.priceMin)),
    priceMax: amount(first(search.priceMax)),
    sale: first(search.sale) === "1",
    spec: [...new Set(spec)].sort().slice(0, MAX_SPECS),
  };
}

const pairsOf = (query: ListQuery): Array<[string, string]> => [
  ...(query.q ? [["q", query.q] as [string, string]] : []),
  ...(query.sort ? [["sort", query.sort] as [string, string]] : []),
  ...(query.priceMin ? [["priceMin", query.priceMin] as [string, string]] : []),
  ...(query.priceMax ? [["priceMax", query.priceMax] as [string, string]] : []),
  ...(query.sale ? [["sale", "1"] as [string, string]] : []),
  ...query.spec.map((pair) => ["spec", pair] as [string, string]),
  ...(query.page > 1 ? [["page", String(query.page)] as [string, string]] : []),
];

/** A list's address: always written in the same order, so the same list has one address. */
export function listHref(path: string, query: ListQuery): string {
  const search = new URLSearchParams(pairsOf(query)).toString();
  return search ? `${path}?${search}` : path;
}

export const isNarrowed = (query: ListQuery): boolean => query.sort !== null || query.priceMin !== "" || query.priceMax !== "" || query.sale || query.spec.length > 0;
/** Whether the API's answer for this list may be kept with the store's pages. */
export const isKeptList = (query: ListQuery): boolean => query.q === "" && query.priceMin === "" && query.priceMax === "" && query.spec.length === 0 && query.page <= KEPT_PAGES;

/** The same list as the API is asked for it: prices in whole minor units. */
export function apiListSearch(query: ListQuery, minorUnits: number, category: string | null): string {
  const minor = (value: string): string => String(Math.round(Number(value) * 10 ** minorUnits));
  const search = new URLSearchParams();
  if (query.q) search.set("q", query.q);
  if (category) search.set("category", category);
  if (query.sort) search.set("sort", query.sort);
  if (query.priceMin) search.set("priceMin", minor(query.priceMin));
  if (query.priceMax) search.set("priceMax", minor(query.priceMax));
  if (query.sale) search.set("onSale", "true");
  for (const pair of query.spec) search.append("spec", pair);
  if (query.page > 1) search.set("page", String(query.page));
  const text = search.toString();
  return text ? `?${text}` : "";
}

export interface CatalogContext {
  /** `template`: what it uses decides what the views hand it (`usesOf`). */
  site: Pick<Site, "language" | "facts" | "template">;
  /** What comes before the store's own paths: nothing on its host, `/<token>` in a preview. */
  base: string;
  t: Translator<StorefrontKey>;
  catalog: CatalogData;
  /** Whether a picture's public copies may be named (a public page on a server that has their folder). */
  copies: boolean;
  /** The shopper's cart page, where this page may add to it: a public store's page. Null in a preview: nothing is bought from one. */
  cart: string | null;
  /** The shopper's account page, on the same pages as the cart. */
  account: string | null;
  /** Where a product's form posts, when not the store's own `CART_ACTION` (the demo's, demo.md). */
  cartAction?: string;
  /** The mark on the cart's link (`CatalogView.cartCount`): known in the demo, else asked by the browser where the page has a cart. */
  cartCount?: { known: number } | { from: string } | null;
}

/** Where a product's form posts: the store's own host (`app/[store]/api/cart`). */
export const CART_ACTION = "/api/cart";
/** The most of one line a form offers: the API's own bound (`CHECKOUT_BOUNDS.quantity`). */
const MAX_QUANTITY = 99;

const start = ({ base, site }: Pick<CatalogContext, "base" | "site">): string => `${base}${languagePrefix(site.language, site.facts.defaultLanguage)}`;
/** A catalog page's address as this visitor asks for it. */
export const catalogAddress = (context: Pick<CatalogContext, "base" | "site">, route: CatalogRoute): string => `${start(context)}${catalogPath(route)}`;

/** The pictures an answer names, as this page may show them. */
export function pictureFactsOf(facts: Record<string, PictureFacts>, copies: boolean): Record<string, PictureFacts> {
  return copies ? facts : Object.fromEntries(Object.entries(facts).map(([id, { width, height }]) => [id, { width, height }]));
}

/** What share of the crossed-out price is off, in whole percent, never more than it is. Null: nothing, or less than one. */
export function percentOff(price: number | null, compareAt: number | null): number | null {
  if (price === null || compareAt === null || compareAt <= price) return null;
  const percent = Math.floor(((compareAt - price) * 100) / compareAt);
  return percent > 0 ? percent : null;
}

/** How a page's language, currency and addresses are written, and one product's card with them. */
export function cardTools(context: CatalogContext, pictures: Record<string, PictureFacts>) {
  const { site, base, catalog, t, cart } = context;
  const say = (value: Localized | null | undefined): string => (value ? textIn(value, site.language, site.facts.defaultLanguage) : "");
  const money = (amount: number | null): string | null => (amount === null || !catalog.currency ? null : formatMoney(amount, catalog.currency, catalog.minorUnits, site.language, site.facts.country));
  const picture = (fileId: string | null): ShownPicture | null => (fileId && Object.hasOwn(pictures, fileId) ? shownPicture(base, fileId, pictures[fileId]!) : null);
  const saving = (price: number | null, compareAt: number | null): string | null => {
    const percent = percentOff(price, compareAt);
    return percent === null ? null : t("storefront.product.saving", { percent: new Intl.NumberFormat(`${site.language}-${site.facts.country}`, { style: "percent" }).format(percent / 100) });
  };
  const card = (item: CardData): ProductCardView => ({
    href: catalogAddress(context, { page: "product", slug: item.slug, key: item.key }),
    title: say(item.title),
    picture: picture(item.coverFileId),
    alt: say(item.coverAlt),
    price: money(item.price),
    compareAt: money(item.compareAt),
    saving: saving(item.price, item.compareAt),
    from: item.from,
    available: item.available,
    quickBuy: cart && item.available ? { action: context.cartAction ?? CART_ACTION, next: cart, variantId: item.buyVariantId, choices: `${base}${PRODUCT_API}?key=${item.key}&lang=${site.language}` } : null,
  });
  return { say, money, saving, picture, card };
}

/** The whole store, then every category that has something to show. `at`: the list the page is, or null on a page that is none. */
function categoryLinks(context: CatalogContext, at: ListRoute | null): CatalogLinkView[] {
  // A template with no categories is handed none: one list of everything.
  if (!usesOf(context.site).categories) return [];
  const { say } = cardTools(context, {});
  return [
    { label: context.t("storefront.catalog.all"), href: catalogAddress(context, { page: "products" }), current: at?.page === "products" },
    ...context.catalog.categories.filter((item) => item.products > 0).map((item) => ({ label: say(item.name), href: catalogAddress(context, { page: "category", slug: item.slug }), current: at?.page === "category" && at.slug === item.slug })),
  ];
}

/** What every page of the store is handed: whether the store shows products, and the first of them for its home page. */
export function shopView(context: CatalogContext, featured: ProductsData | null, shown: number): CatalogView {
  const { card } = cardTools(context, pictureFactsOf(featured?.pictureFacts ?? {}, context.copies));
  return { open: context.catalog.products > 0, productsHref: productsAddress(context.base, context.site), cartHref: context.cart, cartCount: context.cartCount ?? (context.cart ? { from: CART_COUNT_API } : null), accountHref: context.account, searchHref: usesOf(context.site).search ? catalogAddress(context, { page: "search" }) : null, featured: (featured?.items ?? []).slice(0, shown).map(card), categories: categoryLinks(context, null), list: null, product: null };
}

/** A home page's shelves, for a template that has them: each category's first products under its name, and what is on sale. A shelf with nothing on it is left out. */
export function shelvesView(context: CatalogContext, data: ShelvesData): { shelves: ShelfView[]; offers: ShelfView | null } {
  const { say, card } = cardTools(context, pictureFactsOf(data.pictureFacts, context.copies));
  const shelves = data.shelves.flatMap(({ category, items }): ShelfView[] => {
    const named = context.catalog.categories.find((item) => item.slug === category);
    return named && items.length > 0 ? [{ label: say(named.name), href: catalogAddress(context, { page: "category", slug: category }), items: items.map(card) }] : [];
  });
  // Every offer shows what it saves: one whose lowest price is not the lowered one stays in the list alone.
  const offers = data.offers.map(card).filter((item) => item.saving !== null);
  return { shelves, offers: offers.length > 0 ? { label: context.t("storefront.catalog.offers"), href: listHref(catalogAddress(context, { page: "products" }), { ...NO_QUERY, sale: true }), items: offers } : null };
}

export type ListRoute = Extract<CatalogRoute, { page: "products" | "category" | "search" }>;

/** A list page: the whole store, a category, or a search. `result` null: a search that did not run (`notice` says why). */
export function listView(context: CatalogContext, route: ListRoute, query: ListQuery, result: ProductsData | null, notice: CatalogListView["notice"]): CatalogListView {
  const { t, catalog } = context;
  const uses = usesOf(context.site);
  const { say, card } = cardTools(context, pictureFactsOf(result?.pictureFacts ?? {}, context.copies));
  const path = catalogAddress(context, route);
  const here = (change: Partial<ListQuery>): string => listHref(path, { ...query, page: 1, ...change });
  const category = route.page === "category" ? catalog.categories.find((item) => item.slug === route.slug) : undefined;
  const total = result?.total ?? 0;
  const count = route.page === "search" ? (total === 1 ? t("storefront.search.count.one", { query: query.q }) : t("storefront.search.count.other", { count: total, query: query.q })) : total === 1 ? t("storefront.catalog.count.one") : t("storefront.catalog.count.other", { count: total });
  const link = (label: string, href: string, current: boolean): CatalogLinkView => ({ label, href, current });
  const pages = result?.pages ?? 1;
  const at = Math.min(query.page, pages);
  return {
    kind: route.page,
    title: category ? say(category.name) : null,
    query: query.q,
    notice,
    summary: route.page === "search" && (notice !== null || query.q === "") ? t("storefront.search.prompt") : count,
    items: (result?.items ?? []).map(card),
    categories: categoryLinks(context, route),
    sorts: [link(t("storefront.catalog.sort.default"), here({ sort: null }), query.sort === null), ...LIST_SORTS.map((sort) => link(t(`storefront.catalog.sort.${sort}`), here({ sort }), query.sort === sort))],
    // What is on sale is a filter like any other, there while the store has an offer.
    filters: [
      ...(uses.filters && (catalog.onSale > 0 || query.sale) ? [{ name: t("storefront.catalog.offers"), choices: [link(t("storefront.catalog.offers.only"), here({ sale: !query.sale }), query.sale)] }] : []),
      ...(uses.filters ? catalog.filters : [])
      .map((filter) => ({
        name: say(filter.name),
        choices: filter.choices.map((choice) => {
          const pair = `${filter.id}:${choice.id}`;
          const chosen = query.spec.includes(pair);
          return link(say(choice.label), here({ spec: chosen ? query.spec.filter((item) => item !== pair) : [...query.spec, pair].sort() }), chosen);
        }),
      }))
      .filter((filter) => filter.choices.length > 0),
    ],
    price: uses.filters && catalog.currency
      ? { action: path, min: query.priceMin, max: query.priceMax, hidden: pairsOf({ ...query, page: 1, priceMin: "", priceMax: "" }).map(([name, value]) => ({ name, value })) }
      : null,
    clear: isNarrowed(query) ? listHref(path, { ...NO_QUERY, q: query.q }) : null,
    pages: pages > 1 ? { summary: t("storefront.catalog.pages.summary", { page: at, pages }), previous: at > 1 ? listHref(path, { ...query, page: at - 1 }) : null, next: at < pages ? listHref(path, { ...query, page: at + 1 }) : null } : null,
    searchAction: uses.search ? catalogAddress(context, { page: "search" }) : null,
  };
}

/**
 * The variant a product's page shows: the one its address names, or the first that can be bought,
 * or the first. Null for a product with none.
 */
export function chosenVariant(product: ProductData, asked: string | null): VariantData | null {
  return product.variants.find((variant) => variant.id === asked) ?? product.variants.find((variant) => variant.available) ?? product.variants[0] ?? null;
}

/** One product's page. `origin`: the store's public address, for what is shared. */
export function productView(context: CatalogContext, product: ProductData, asked: string | null, origin: string): ProductView {
  const { t, site } = context;
  const { say, money, saving, picture, card } = cardTools(context, pictureFactsOf(product.pictureFacts, context.copies));
  const address = catalogAddress(context, { page: "product", slug: product.slug, key: product.key });
  const chosen = chosenVariant(product, asked);
  const title = say(product.title);
  const category = product.categories[0];
  // The chosen variant's own picture first; a file that is gone is in no answer and is left out.
  const order = chosen?.pictureFileId ? [...product.pictures.filter((item) => item.fileId === chosen.pictureFileId), ...product.pictures.filter((item) => item.fileId !== chosen.pictureFileId)] : product.pictures;
  const publicAddress = `${origin}${catalogAddress({ base: "", site }, { page: "product", slug: product.slug, key: product.key })}`;
  return {
    title,
    description: say(product.description),
    trail: [
      { label: usesOf(site).products === "one" ? t("storefront.nav.home") : t("storefront.catalog.title"), href: productsAddress(context.base, site) },
      ...(category ? [{ label: say(category.name), href: catalogAddress(context, { page: "category", slug: category.slug }) }] : []),
    ],
    pictures: order.flatMap((item) => {
      const shown = picture(item.fileId);
      return shown ? [{ picture: shown, alt: say(item.alt) || title }] : [];
    }),
    options: product.options.map((option) => ({
      name: say(option.name),
      values: option.values.map((value) => {
        // This value with the other choices as they are; when no variant is that, any variant that has this value.
        const others = (chosen?.valueIds ?? []).filter((id) => !option.values.some((item) => item.id === id));
        const exact = product.variants.find((variant) => variant.valueIds.includes(value.id) && others.every((id) => variant.valueIds.includes(id)));
        const target = exact ?? product.variants.find((variant) => variant.valueIds.includes(value.id));
        return { label: say(value.label), href: target ? `${address}?${VARIANT_PARAM}=${target.id}` : null, variantId: target?.id ?? null, chosen: chosen?.valueIds.includes(value.id) ?? false, available: target?.available ?? false };
      }),
    })),
    price: money(chosen?.price ?? null),
    compareAt: money(chosen?.compareAt ?? null),
    saving: saving(chosen?.price ?? null, chosen?.compareAt ?? null),
    available: chosen?.available ?? false,
    variantId: chosen?.id ?? null,
    buy:
      context.cart && chosen?.available
        ? {
            action: context.cartAction ?? CART_ACTION,
            next: context.cart,
            variantId: chosen.id,
            maxQuantity: MAX_QUANTITY,
            questions: product.buyerFields.map((field) => ({ name: `${ANSWER_PREFIX}${field.id}`, label: say(field.label), required: field.required, maxLength: field.maxLength })),
          }
        : null,
    specs: product.specs.flatMap((spec) => {
      const value = spec.text ? say(spec.text) : spec.number !== null ? new Intl.NumberFormat(site.language).format(spec.number) : "";
      return value ? [{ name: say(spec.name), value }] : [];
    }),
    sections: product.sections.flatMap((section) => {
      const content = richTextOf(section.content[site.language]) ?? richTextOf(section.content[site.facts.defaultLanguage]);
      return content && content.content.length > 0 ? [{ title: say(section.title), content }] : [];
    }),
    others: product.others.map(card),
    share: { whatsapp: `https://wa.me/?text=${encodeURIComponent(`${t("storefront.product.share.text", { title, store: site.facts.name })} ${publicAddress}`)}`, url: publicAddress },
  };
}

/** What a card's dialog is told of a product: the page's own answer for that variant, and nothing more of it. */
export function pickView(context: CatalogContext, product: ProductData, asked: string | null): ProductPickView {
  const { title, options, price, compareAt, saving, available, buy, pictures } = productView(context, product, asked, "");
  const first = pictures[0];
  return { title, options, price, compareAt, saving, available, buy, href: catalogAddress(context, { page: "product", slug: product.slug, key: product.key }), picture: first?.picture ?? null, alt: first?.alt ?? title };
}

export { PRODUCTS_PATH, SEARCH_PATH };
