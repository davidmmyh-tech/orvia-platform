import "server-only";
import { type ChatHours, isTemplateKey, type TemplateKey } from "@orvistra/templates";
import { headers } from "next/headers";
import { cache } from "react";
import { apiListSearch, type CatalogData, isKeptList, type ListQuery, type ProductData, type ProductsData, type ShelvesData } from "./catalog-view";
import type { CatalogAddresses } from "./seo";
import { shopperIp } from "./shopper-request";
import type { CustomPageData } from "./custom-page-view";
import { type PageRef, type Site, type SiteData, siteOf } from "./site";
import { callApi } from "./storefront-api";
import { demoTemplateOf } from "./demo-rules";
import { demoCatalog, demoProductByKey, demoProducts, demoShelves, demoSiteData } from "./demo/demo-reads";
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
  // The sample store (demo.md) is in code: never asked of the API.
  const demo = demoTemplateOf(storeId);
  if (demo) return siteOf(demoSiteData(demo), true);
  const [res, pages] = await Promise.all([callApi("/store/site", { storeId, ...keptFor(storeId, how) }), callApi("/pages", { storeId, ...keptFor(storeId, how) })]);
  if (!res.ok) throw new Error(`Reading the store's site answered ${String(res.status)}`);
  if (!pages.ok) throw new Error(`Reading the store's custom pages answered ${String(pages.status)}`);
  // A public page names its pictures' public copies when this server has the folder they are in; a preview never does.
  const site = siteOf(((await res.json()) as { data: SiteData }).data, how === "kept" && settings().publicFilesDir !== null, ((await pages.json()) as { data: { items: PageRef[] } }).data.items);
  // A preview shows the template's sample model where the store has chosen none, so the stage can be tried while editing.
  return how === "now" ? { ...site, sampleModels: true } : site;
});

/** The store as it is now, for a preview: asked on every visit and never kept. Null when it is gone. */
export async function readStoreNow(storeId: string): Promise<StoreRef | null> {
  const demo = demoTemplateOf(storeId);
  if (demo) return { id: storeId, slug: `demo-${demo}`, language: "en", languages: ["en", "ar"], host: null };
  const res = await callApi("/store", { storeId });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading the store answered ${String(res.status)}`);
  return ((await res.json()) as { data: StoreRef }).data;
}

/** Kept with the store's pages and cleared with them, or asked now (a preview). */
const keptFor = (storeId: string, how: "kept" | "now") => (how === "kept" ? { page: { tags: [storeTag(storeId)], seconds: PAGE_CACHE_SECONDS } } : {});

/** The store's catalog in short (docs/features/commerce/storefront-catalog.md): its currency, its categories, what a list can be narrowed by. */
export const readCatalog = cache(async (storeId: string, how: "kept" | "now"): Promise<CatalogData> => {
  const demo = demoTemplateOf(storeId);
  if (demo) return demoCatalog(demo);
  const sample = await sampleOf(storeId, how);
  return sample ? demoCatalog(sample) : askCatalog(storeId, how);
});

const askCatalog = cache(async (storeId: string, how: "kept" | "now"): Promise<CatalogData> => {
  const res = await callApi("/catalog", { storeId, ...keptFor(storeId, how) });
  if (!res.ok) throw new Error(`Reading the catalog answered ${String(res.status)}`);
  return ((await res.json()) as { data: CatalogData }).data;
});

/**
 * A preview of a store that shows no product yet shows its template's sample products in their
 * place (docs/features/sites/editor.md, "Every page"), so every page can be seen while editing.
 * Only in a preview ("now"), never on a public page; the preview says so in its banner. The
 * template's key when it does, else null.
 */
export const sampleOf = cache(async (storeId: string, how: "kept" | "now"): Promise<TemplateKey | null> => {
  if (how !== "now" || demoTemplateOf(storeId)) return null;
  if ((await askCatalog(storeId, how)).products > 0) return null;
  const { template } = await readSite(storeId, how);
  return isTemplateKey(template) ? template : null;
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
  const demo = demoTemplateOf(storeId);
  if (demo) return { kind: "found", data: demoProducts(demo, query, category) };
  const sample = await sampleOf(storeId, how);
  if (sample) return { kind: "found", data: demoProducts(sample, query, category) };
  const kept = how === "kept" && isKeptList(query);
  const path = `/catalog/${query.q ? "search" : "products"}${apiListSearch(query, minorUnits, category)}`;
  const res = await callApi(path, { storeId, ...(kept ? keptFor(storeId, "kept") : { shopperIp: await visitor() }) });
  if (res.status === 429) return { kind: "limited" };
  // A category that is gone, or parameters the API does not take: nothing is at this address.
  if (res.status === 404 || res.status === 400) return { kind: "missing" };
  if (!res.ok) throw new Error(`Reading the products answered ${String(res.status)}`);
  return { kind: "found", data: ((await res.json()) as { data: ProductsData }).data };
}

/** What a home page made of shelves shows (`uses.shelves`): kept with the store's pages. */
export async function readShelves(storeId: string, how: "kept" | "now"): Promise<ShelvesData> {
  const demo = demoTemplateOf(storeId) ?? (await sampleOf(storeId, how));
  if (demo) return demoShelves(demo);
  const res = await callApi("/catalog/shelves", { storeId, ...keptFor(storeId, how) });
  if (!res.ok) throw new Error(`Reading the shelves answered ${String(res.status)}`);
  return ((await res.json()) as { data: ShelvesData }).data;
}

/** One product by the key in its address; null when the store shows none with it. */
export async function readProduct(storeId: string, how: "kept" | "now", key: string): Promise<ProductData | null> {
  const demo = demoTemplateOf(storeId);
  if (demo) return demoProductByKey(demo, key);
  const sample = await sampleOf(storeId, how);
  if (sample) return demoProductByKey(sample, key);
  const res = await callApi(`/catalog/products/${key}`, { storeId, ...keptFor(storeId, how) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading the product answered ${String(res.status)}`);
  return ((await res.json()) as { data: ProductData }).data;
}

/** One custom page (docs/features/sites/custom-pages.md): as it was published, or in a preview its draft, public or not. Null: the store has no such page. */
export async function readCustomPage(storeId: string, how: "kept" | "now", slug: string): Promise<CustomPageData | null> {
  // The sample store has no custom pages.
  if (demoTemplateOf(storeId)) return null;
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

/**
 * Whether the store's contact page draws its message form (docs/features/sites/messages.md): the
 * `store_messages` flag is on and the store is public. Kept with its pages. An answer that does not
 * come leaves the form out and the page whole.
 */
export async function readMessageForm(storeId: string): Promise<boolean> {
  try {
    const res = await callApi("/messages/form", { storeId, ...keptFor(storeId, "kept") });
    return res.ok && ((await res.json()) as { data: { open: boolean } }).data.open;
  } catch {
    return false;
  }
}

/**
 * Whether every page of the store draws the chat bubble, and the hours it tells
 * (docs/features/sites/messages.md). Kept with its pages; saving the settings clears them. An
 * answer that does not come leaves the bubble out and the page whole.
 */
export async function readChatBubble(storeId: string): Promise<{ hours: ChatHours; timeZone: string } | null> {
  try {
    const res = await callApi("/chat/bubble", { storeId, ...keptFor(storeId, "kept") });
    if (!res.ok) return null;
    const { data } = (await res.json()) as { data: { on: boolean; hours: ChatHours | null; timeZone: string } };
    return data.on && data.hours ? { hours: data.hours, timeZone: data.timeZone } : null;
  } catch {
    return null;
  }
}
