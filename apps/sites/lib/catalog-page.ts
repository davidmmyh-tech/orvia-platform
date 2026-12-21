/**
 * The catalog's pages as one visit asks for them (docs/features/commerce/storefront-catalog.md):
 * reads the API's answers and hands back what the page draws and says of itself. Server only.
 */
import "server-only";
import { catalogPath, catalogRouteOf, type PictureFacts, type ShownPage, VARIANT_PARAM } from "@orvistra/templates";
import type { CatalogView, CustomPageView } from "@orvistra/templates/view";
import { after } from "next/server";
import { cache } from "react";
import { catalogAddress, type CatalogContext, chosenVariant, isNarrowed, listHref, listView, NO_QUERY, pictureFactsOf, productView, readListQuery, shopView } from "./catalog-view";
import { asking, readCatalog, readProduct, readProducts, readSite } from "./page-data";
import { breadcrumbData, productData } from "./seo";
import { settings } from "./settings";
import { cartAddress, catalogMeta, inLanguage, type PageMeta, type Site } from "./site";
import { storefrontText } from "./storefront-text";
import { countMissedSearch } from "./visits";

/** A search runs from this many letters: the API's own rule (`store-catalog-rules.ts`), said to the visitor before any call. */
const SEARCH_MIN = 2;
/** How many of the store's products its home page is handed: a template shows as many of them as suit it. */
const HOME_PRODUCTS = 12;

export type CatalogPageAnswer =
  | { kind: "page"; site: Site; page: ShownPage; path: string; catalog: CatalogView; custom?: CustomPageView; pictures: Record<string, PictureFacts>; meta: PageMeta; data: object[] }
  /** The product is there under another name: its one address is the one with its name as it is now. */
  | { kind: "redirect"; to: string }
  | { kind: "missing"; site: Site; catalog: CatalogView };

export async function contextOf(storeId: string, how: "kept" | "now", lang: string, base: string): Promise<CatalogContext> {
  const site = inLanguage(await readSite(storeId, how), lang);
  const kept = how === "kept";
  return { site, base, t: storefrontText(site.language).t, catalog: await readCatalog(storeId, how), copies: kept && settings().publicFilesDir !== null, cart: kept && base === "" ? cartAddress(site) : null };
}

/** What every page of the store is handed about its catalog; its home page also gets the first of its products. */
export const readShop = cache(async (storeId: string, how: "kept" | "now", lang: string, base: string, home: boolean): Promise<CatalogView> => {
  const context = await contextOf(storeId, how, lang, base);
  const first = home && context.catalog.products > 0 ? await readProducts(storeId, how, NO_QUERY, context.catalog.minorUnits, null) : null;
  return shopView(context, first?.kind === "found" ? first.data : null, HOME_PRODUCTS);
});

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
  if (!route) return missing;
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

  const query = readListQuery(Object.fromEntries([...new Set(params.keys())].map((key) => [key, params.getAll(key)])));
  if (route.page === "search") {
    const typed = query.q;
    const answer = typed.length >= SEARCH_MIN ? await readProducts(storeId, how, query, catalog.minorUnits, null) : null;
    if (answer?.kind === "missing") return missing;
    // Nothing in the whole store has these words: the merchant's sales page may say so. Never a preview's search.
    if (how === "kept" && answer?.kind === "found" && answer.data.total === 0 && !isNarrowed({ ...query, q: "" })) {
      const { shopperIp, person } = await asking();
      if (person) after(() => countMissedSearch(storeId, typed, shopperIp));
    }
    const notice = answer?.kind === "limited" ? "limited" : typed.length > 0 && typed.length < SEARCH_MIN ? "short" : null;
    const list = listView(context, route, query, answer?.kind === "found" ? answer.data : null, notice);
    // A search's results are never listed; its one address is the search page itself.
    return { kind: "page", site, page: "search", path, catalog: { ...shop, list }, pictures: {}, meta: catalogMeta(site, base, { title: t("storefront.search.title"), description: null, path, canonical: path, listed: false }), data: [] };
  }

  const category = route.page === "category" ? catalog.categories.find((item) => item.slug === route.slug) : null;
  if (route.page === "category" && !category) return missing;
  // A search belongs to the search page: a list's own address carries none.
  const plain = { ...query, q: "" };
  const answer = await readProducts(storeId, how, plain, catalog.minorUnits, category?.slug ?? null);
  if (answer.kind === "missing") return missing;
  const list = listView(context, route, plain, answer.kind === "found" ? answer.data : null, answer.kind === "limited" ? "limited" : null);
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
    meta: catalogMeta(site, base, { title, description: null, path, canonical, listed: !isNarrowed(plain) && answer.kind === "found" }),
    data: category ? [breadcrumbData(origin, [{ label: t("storefront.catalog.title"), href: catalogAddress(open, { page: "products" }) }, { label: title, href: catalogAddress(open, route) }])] : [],
  };
});

/** An address's parameters as one text, the same for the same parameters: what `loadCatalogPage` is asked with. */
export function searchText(search: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(search).sort()) for (const value of [search[key] ?? []].flat()) params.append(key, value);
  return params.toString();
}
