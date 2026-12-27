/**
 * The catalog's pages as one visit asks for them (docs/features/commerce/storefront-catalog.md):
 * reads the API's answers and hands back what the page draws and says of itself. Server only.
 */
import "server-only";
import { catalogPath, catalogRouteOf, catalogRouteUsed, languagePrefix, type PictureFacts, type ShownPage, usedQuery, VARIANT_PARAM } from "@orvistra/templates";
import type { CatalogView, CustomPageView, ProductPickView } from "@orvistra/templates/view";
import { after } from "next/server";
import { cache } from "react";
import { catalogAddress, type CatalogContext, chosenVariant, isNarrowed, type ListQuery, type ListRoute, listHref, listView, NO_QUERY, pickView, pictureFactsOf, productView, shelvesView, shopView } from "./catalog-view";
import { type LiveListAnswer, liveQuery } from "./live-list-rules";
import { asking, readCatalog, readProduct, readProducts, readShelves, readSite } from "./page-data";
import { breadcrumbData, productData } from "./seo";
import { settings } from "./settings";
import { cartAddress, catalogMeta, inLanguage, type PageMeta, shopperAccountAddress, type Site, usesOf } from "./site";
import { storefrontText } from "./storefront-text";
import { countMissedSearch } from "./visits";
import { DEMO_CART_ACTION, isDemoStore } from "./demo-rules";
import { demoCart } from "./demo/demo-reads";

/** A search runs from this many letters: the API's own rule (`store-catalog-rules.ts`), said to the visitor before any call. */
const SEARCH_MIN = 2;
/** How many of the store's products its home page is handed: a template shows as many of them as suit it. */
const HOME_PRODUCTS = 12;

/**
 * What a list page hands the browser so TanStack Query can take the list over from there
 * (docs/features/commerce/storefront-catalog.md, "Lists in the browser"): the list it drew, the
 * answer it drew it from (the query's first answer, so nothing is asked again on load), and what
 * the list is drawn with, all plain data.
 */
export interface LiveListSeed {
  route: ListRoute;
  query: ListQuery;
  answer: Extract<LiveListAnswer, { kind: "list" }>;
  context: Omit<CatalogContext, "t" | "site"> & { site: Site };
}

export type CatalogPageAnswer =
  | { kind: "page"; site: Site; page: ShownPage; path: string; catalog: CatalogView; custom?: CustomPageView; pictures: Record<string, PictureFacts>; meta: PageMeta; data: object[]; live?: LiveListSeed }
  /** The product is there under another name: its one address is the one with its name as it is now. */
  | { kind: "redirect"; to: string }
  | { kind: "missing"; site: Site; catalog: CatalogView };

export async function contextOf(storeId: string, how: "kept" | "now", lang: string, base: string): Promise<CatalogContext> {
  const site = inLanguage(await readSite(storeId, how), lang);
  const kept = how === "kept";
  const catalog = await readCatalog(storeId, how);
  // The sample store (demo.md): its cart can be looked at, and a product's form leads there under the demo's own address. No account.
  if (isDemoStore(storeId)) return { site, base, t: storefrontText(site.language).t, catalog, copies: true, cart: `${base}${cartAddress(site)}`, account: null, cartAction: `${base}${languagePrefix(site.language, site.facts.defaultLanguage)}${DEMO_CART_ACTION}`, cartCount: { known: demoCart(site.template).count } };
  return { site, base, t: storefrontText(site.language).t, catalog, copies: kept && settings().publicFilesDir !== null, cart: kept && base === "" ? cartAddress(site) : null, account: kept && base === "" ? shopperAccountAddress(site) : null };
}

/**
 * What every page of the store is handed about its catalog; its home page also gets the first of
 * its products. In a store that sells one product (`uses.products`), the home page gets that
 * product whole, as its own page has it, to show it and buy it there; so does every home page read
 * now (a preview, a sample), as its owner may be looking at it in such a template. `origin`: the
 * store's public address, for what is shared.
 */
export const readShop = cache(async (storeId: string, how: "kept" | "now", lang: string, base: string, home: boolean, origin = ""): Promise<CatalogView> => {
  const context = await contextOf(storeId, how, lang, base);
  const one = usesOf(context.site).products === "one";
  const open = home && context.catalog.products > 0;
  const [first, shelves] = await Promise.all([open ? readProducts(storeId, how, NO_QUERY, context.catalog.minorUnits, null) : null, open && usesOf(context.site).shelves ? readShelves(storeId, how) : null]);
  const shop = { ...shopView(context, first?.kind === "found" ? first.data : null, one ? 1 : HOME_PRODUCTS), ...(shelves ? shelvesView(context, shelves) : {}) };
  const sold = (one || how === "now") && first?.kind === "found" ? first.data.items[0] : undefined;
  if (!sold) return shop;
  const product = await readProduct(storeId, how, sold.key);
  return product ? { ...shop, product: productView(context, product, null, origin) } : shop;
});

/**
 * One list as the page draws it and as the browser asks for it (`app/[store]/api/products`): the
 * whole store, a category or a search, in one place so the two never differ. A search too short
 * runs nothing; one that finds nothing anywhere in a public store is counted for its sales page.
 */
export async function readList(storeId: string, how: "kept" | "now", route: ListRoute, asked: ListQuery): Promise<LiveListAnswer> {
  const [catalog, site] = await Promise.all([readCatalog(storeId, how), readSite(storeId, how)]);
  // Only what the store's template has: no category or search list where it has none, no filter where it has no filters.
  const uses = usesOf(site);
  if (!catalogRouteUsed(route, uses)) return { kind: "missing" };
  const query = usedQuery(asked, uses);
  if (route.page === "search") {
    const typed = query.q;
    const answer = typed.length >= SEARCH_MIN ? await readProducts(storeId, how, query, catalog.minorUnits, null) : null;
    if (answer?.kind === "missing") return { kind: "missing" };
    // Nothing in the whole store has these words: the merchant's sales page may say so. Never a preview's search.
    if (how === "kept" && answer?.kind === "found" && answer.data.total === 0 && !isNarrowed({ ...query, q: "" })) {
      const { shopperIp, person } = await asking();
      if (person) after(() => countMissedSearch(storeId, typed, shopperIp));
    }
    const notice = answer?.kind === "limited" ? "limited" : typed.length > 0 && typed.length < SEARCH_MIN ? "short" : null;
    return { kind: "list", notice, data: answer?.kind === "found" ? answer.data : null };
  }
  const category = route.page === "category" ? catalog.categories.find((item) => item.slug === route.slug) : null;
  if (route.page === "category" && !category) return { kind: "missing" };
  const answer = await readProducts(storeId, how, query, catalog.minorUnits, category?.slug ?? null);
  if (answer.kind === "missing") return { kind: "missing" };
  return { kind: "list", notice: answer.kind === "limited" ? "limited" : null, data: answer.kind === "found" ? answer.data : null };
}

/** One product's choices for a card's dialog (`app/[store]/api/product`): read and written as its page is, so the two never differ. Null: no such product, or nothing is bought from here. */
export async function readPick(storeId: string, how: "kept" | "now", base: string, search: URLSearchParams): Promise<ProductPickView | null> {
  const key = search.get("key") ?? "";
  if (!/^[0-9a-f]{8}$/.test(key)) return null;
  const context = await contextOf(storeId, how, search.get("lang") ?? "", base);
  const product = context.cart ? await readProduct(storeId, how, key) : null;
  return product ? pickView(context, product, search.get(VARIANT_PARAM)) : null;
}

/**
 * One of the catalog's pages for one visit (docs/features/commerce/storefront-catalog.md): the
 * list, the category, the product or the search an address asks for, with what it says of itself.
 * Asked once for one visit: the page and its metadata share the answer, so a search counts once.
 * `search` is the address's parameters as text, `origin` the store's public address (`storeOrigin`).
 */
export const loadCatalogPage = cache(async (storeId: string, origin: string, how: "kept" | "now", lang: string, base: string, pathname: string, search: string): Promise<CatalogPageAnswer> => {
  const context = await contextOf(storeId, how, lang, base);
  const site = context.site as Site;
  const { t, catalog } = context;
  const shop = shopView(context, null, 0);
  const missing: CatalogPageAnswer = { kind: "missing", site, catalog: shop };
  const route = catalogRouteOf(pathname);
  if (!route || !catalogRouteUsed(route, usesOf(site))) return missing;
  const params = new URLSearchParams(search);
  const path = catalogPath(route);
  // The page as the public store has it: what a shared link and a search engine are told, whatever `base` is.
  const open = { base: "", site };

  if (route.page === "product") {
    const product = await readProduct(storeId, how, route.key);
    if (!product) return missing;
    const asked = params.get(VARIANT_PARAM);
    if (product.slug !== route.slug) return { kind: "redirect", to: `${catalogAddress(context, { ...route, slug: product.slug })}${asked ? `?${VARIANT_PARAM}=${encodeURIComponent(asked)}` : ""}` };
    const view = productView(context, product, asked, origin);
    const cover = view.pictures[0]?.picture ?? null;
    const trail = productView({ ...context, ...open }, product, asked, origin).trail;
    return {
      kind: "page",
      site,
      page: "product",
      path,
      catalog: { ...shop, product: view },
      pictures: pictureFactsOf(product.pictureFacts, context.copies),
      // A variant is a way of looking at the product: the page's one address is the product's.
      meta: catalogMeta(site, base, { title: view.title, description: view.description || null, path, canonical: path, listed: true, picture: cover ? { url: cover.src, ...(cover.width && cover.height ? { width: cover.width, height: cover.height } : {}) } : null }),
      data: productData(
        {
          address: catalogAddress(open, route),
          title: view.title,
          description: view.description,
          images: view.pictures.map((item) => item.picture.src),
          store: site.facts.name,
          currency: catalog.currency,
          minorUnits: catalog.minorUnits,
          // What the page shows is what is said: the chosen variant alone when the address names one.
          variants: (product.variants.some((variant) => variant.id === asked) ? [chosenVariant(product, asked)!] : product.variants).map(({ price, available }) => ({ price, available })),
          trail,
        },
        origin,
      ),
    };
  }

  const query = usedQuery(liveQuery(route, params), usesOf(site));
  const answer = await readList(storeId, how, route, query);
  if (answer.kind === "missing") return missing;
  const list = listView(context, route, query, answer.data, answer.notice);
  const live: LiveListSeed = { route, query, answer, context: { site, base: context.base, catalog, copies: context.copies, cart: context.cart, account: context.account, ...(context.cartAction ? { cartAction: context.cartAction } : {}) } };
  if (route.page === "search") {
    // A search's results are never listed; its one address is the search page itself.
    return { kind: "page", site, page: "search", path, catalog: { ...shop, list }, pictures: {}, meta: catalogMeta(site, base, { title: t("storefront.search.title"), description: null, path, canonical: path, listed: false }), data: [], live };
  }
  const plain = query;
  const category = route.page === "category" ? catalog.categories.find((item) => item.slug === route.slug) : null;
  const title = list.title ?? t("storefront.catalog.title");
  // A sorted or narrowed list is a way of looking at the list: its one address is the list's, page by page.
  const canonical = listHref(path, { ...NO_QUERY, page: isNarrowed(plain) ? 1 : plain.page });
  return {
    kind: "page",
    site,
    page: route.page,
    path,
    catalog: { ...shop, list },
    pictures: {},
    meta: catalogMeta(site, base, { title, description: null, path, canonical, listed: !isNarrowed(plain) && answer.data !== null }),
    data: category ? [breadcrumbData(origin, [{ label: t("storefront.catalog.title"), href: catalogAddress(open, { page: "products" }) }, { label: title, href: catalogAddress(open, route) }])] : [],
    live,
  };
});

/** An address's parameters as one text, the same for the same parameters: what `loadCatalogPage` is asked with. */
export function searchText(search: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(search).sort()) for (const value of [search[key] ?? []].flat()) params.append(key, value);
  return params.toString();
}
