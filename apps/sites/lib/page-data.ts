import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { apiListSearch, type CatalogData, isKeptList, type ListQuery, type ProductData, type ProductsData } from "./catalog-view";
import type { CatalogAddresses } from "./seo";
import { shopperIp } from "./shopper-request";
import type { CustomPageData } from "./custom-page-view";
import { type PageRef, type Site, type SiteData, siteOf } from "./site";
import { callApi } from "./storefront-api";
import { isPerson } from "./visit-rules";
import { settings } from "./settings";
import { findStore } from "./stores";

/**
 * How long a cached page lives when no save clears it (plan 10 shared rules, section 7): a lost
 * revalidation heals by itself after this long.
 */
export const PAGE_CACHE_SECONDS = 300;

/** The tag every page of a store carries: revalidating it refreshes that store's pages and no other's. */
export const storeTag = (storeId: string): string => `store:${storeId}`;
/** The tag of "which store has this slug", as a page remembers it. */
export const hostTag = (slug: string): string => `host:${slug}`;

export interface StoreRef {
  id: string;
  slug: string;
  /** The store's default language: the one at the root of its address. */
  language: "en" | "ar";
  /** Every language its pages exist in. */
  languages: Array<"en" | "ar">;
  /** Its own hostname while its visitors are sent there: the address its pages give (docs/features/sites/own-domains.md). */
  host: string | null;
}

/**
 * The store a page is rendered for, from the `[store]` segment the proxy wrote. Null when no
 * store has the slug. Rendered for the cache: every call here may itself be kept (a call that may
 * not would stop the page being cached), and no shopper's address goes with it. A failed call
 * throws, and an error is never cached as a page: the next visit renders again.
 */
export async function readStore(slug: string): Promise<StoreRef | null> {
  // Only a store that is public now has pages. The proxy decides first, on fresher knowledge; this is the page's own word.
  const found = await findStore(slug, { tags: [hostTag(slug)], seconds: PAGE_CACHE_SECONDS });
  if (found?.kind !== "store") return null;
  const { id } = found;
  const res = await callApi("/store", { storeId: id, page: { tags: [storeTag(id)], seconds: PAGE_CACHE_SECONDS } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading the store answered ${String(res.status)}`);
  return ((await res.json()) as { data: StoreRef }).data;
}

/**
 * A store's site: its template's settings and the store's facts (docs/features/sites/templates.md).
 * "kept" is for a public page, cached under the store's tag like the page itself; "now" is for a
 * preview, asked on every visit. Asked once for one render: the layout and the page share the answer.
 */
export const readSite = cache(async (storeId: string, how: "kept" | "now"): Promise<Site> => {
  const [res, pages] = await Promise.all([callApi("/store/site", { storeId, ...keptFor(storeId, how) }), callApi("/pages", { storeId, ...keptFor(storeId, how) })]);
  if (!res.ok) throw new Error(`Reading the store's site answered ${String(res.status)}`);
  if (!pages.ok) throw new Error(`Reading the store's custom pages answered ${String(pages.status)}`);
  // A public page names its pictures' public copies when this server has the folder they are in; a preview never does.
  return siteOf(((await res.json()) as { data: SiteData }).data, how === "kept" && settings().publicFilesDir !== null, ((await pages.json()) as { data: { items: PageRef[] } }).data.items);
});

/** The store as it is now, for a preview: asked on every visit and never kept. Null when it is gone. */
export async function readStoreNow(storeId: string): Promise<StoreRef | null> {
  const res = await callApi("/store", { storeId });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading the store answered ${String(res.status)}`);
  return ((await res.json()) as { data: StoreRef }).data;
}

/** Kept with the store's pages and cleared with them, or asked now (a preview). */
const keptFor = (storeId: string, how: "kept" | "now") => (how === "kept" ? { page: { tags: [storeTag(storeId)], seconds: PAGE_CACHE_SECONDS } } : {});

/** The store's catalog in short (docs/features/commerce/storefront-catalog.md): its currency, its categories, what a list can be narrowed by. */
export const readCatalog = cache(async (storeId: string, how: "kept" | "now"): Promise<CatalogData> => {
  const res = await callApi("/catalog", { storeId, ...keptFor(storeId, how) });
  if (!res.ok) throw new Error(`Reading the catalog answered ${String(res.status)}`);
  return ((await res.json()) as { data: CatalogData }).data;
});

/** The address this visit came from, for a call made in its name. Only in a page drawn for each visit. */
async function visitor(): Promise<string | null> {
  return shopperIp((await headers()).get("x-forwarded-for"), settings().trustedProxies);
}

/** Who asks, for what is told once the page is on its way: their address, and whether a person's browser asks. Only in a page drawn for each visit. */
export async function asking(): Promise<{ shopperIp: string | null; person: boolean }> {
  return { shopperIp: await visitor(), person: isPerson((await headers()).get("user-agent")) };
}

export type ListAnswer = { kind: "found"; data: ProductsData } | { kind: "missing" } | { kind: "limited" };

/**
 * One page of a list. A plain list is kept with the store's pages; a narrowed one, a far page and
 * every search are asked each time in the visitor's name, so the API's limits count them and
 * nothing a visitor makes up is kept.
 */
export async function readProducts(storeId: string, how: "kept" | "now", query: ListQuery, minorUnits: number, category: string | null): Promise<ListAnswer> {
  const kept = how === "kept" && isKeptList(query);
  const path = `/catalog/${query.q ? "search" : "products"}${apiListSearch(query, minorUnits, category)}`;
  const res = await callApi(path, { storeId, ...(kept ? keptFor(storeId, "kept") : { shopperIp: await visitor() }) });
  if (res.status === 429) return { kind: "limited" };
  // A category that is gone, or parameters the API does not take: nothing is at this address.
  if (res.status === 404 || res.status === 400) return { kind: "missing" };
  if (!res.ok) throw new Error(`Reading the products answered ${String(res.status)}`);
  return { kind: "found", data: ((await res.json()) as { data: ProductsData }).data };
}

/** One product by the key in its address; null when the store shows none with it. */
export async function readProduct(storeId: string, how: "kept" | "now", key: string): Promise<ProductData | null> {
  const res = await callApi(`/catalog/products/${key}`, { storeId, ...keptFor(storeId, how) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading the product answered ${String(res.status)}`);
  return ((await res.json()) as { data: ProductData }).data;
}

/** One custom page (docs/features/sites/custom-pages.md): as it was published, or in a preview its draft, public or not. Null: the store has no such page. */
export async function readCustomPage(storeId: string, how: "kept" | "now", slug: string): Promise<CustomPageData | null> {
  const res = await callApi(`/pages/${slug}${how === "now" ? "?show=draft" : ""}`, { storeId, ...keptFor(storeId, how) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading a custom page answered ${String(res.status)}`);
  return ((await res.json()) as { data: CustomPageData }).data;
}

/** Every address the catalog has, for the sitemap. */
export async function readCatalogAddresses(storeId: string): Promise<CatalogAddresses> {
  const res = await callApi("/catalog/addresses", { storeId, ...keptFor(storeId, "kept") });
  if (!res.ok) throw new Error(`Reading the catalog's addresses answered ${String(res.status)}`);
  return ((await res.json()) as { data: CatalogAddresses }).data;
}
