import "server-only";
import { cache } from "react";
import { type Site, type SiteData, siteOf } from "./site";
import { callApi } from "./storefront-api";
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
  const res = await callApi("/store/site", { storeId, ...(how === "kept" ? { page: { tags: [storeTag(storeId)], seconds: PAGE_CACHE_SECONDS } } : {}) });
  if (!res.ok) throw new Error(`Reading the store's site answered ${String(res.status)}`);
  // A public page names its pictures' public copies when this server has the folder they are in; a preview never does.
  return siteOf(((await res.json()) as { data: SiteData }).data, how === "kept" && settings().publicFilesDir !== null);
});

/** The store as it is now, for a preview: asked on every visit and never kept. Null when it is gone. */
export async function readStoreNow(storeId: string): Promise<StoreRef | null> {
  const res = await callApi("/store", { storeId });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading the store answered ${String(res.status)}`);
  return ((await res.json()) as { data: StoreRef }).data;
}
