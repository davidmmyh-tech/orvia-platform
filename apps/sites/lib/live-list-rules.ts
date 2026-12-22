/**
 * A store's lists in the browser (docs/features/commerce/storefront-catalog.md, "Lists in the
 * browser"): which list an address is, how it is asked of the store's own host, and the key
 * TanStack Query keeps its answer under. Pure, and the same for the server and the browser.
 */
import type { CatalogListView } from "@orvistra/templates/view";
import { type ListQuery, type ListRoute, listHref, type ProductsData, readListQuery } from "./catalog-view";
export { LIST_API } from "./store-routes";

/** What the list's call answers: the list as the API has it, and what the page says when there is none. */
export type LiveListAnswer = { kind: "list"; notice: CatalogListView["notice"]; data: ProductsData | null } | { kind: "missing" };

/** The list a page shows and what it was asked, read the same way as the page reads its address. */
export function liveQuery(route: ListRoute, search: URLSearchParams): ListQuery {
  const query = readListQuery(Object.fromEntries([...new Set(search.keys())].map((key) => [key, search.getAll(key)])));
  // A search belongs to the search page: a list's own address carries none.
  return route.page === "search" ? query : { ...query, q: "" };
}

/** The call for one list: its address's own parameters, and which list it is. */
export function liveListAddress(api: string, route: ListRoute, query: ListQuery): string {
  const search = new URLSearchParams(listHref("", query).replace(/^\?/, ""));
  search.set("list", route.page === "category" ? `category:${route.slug}` : route.page);
  return `${api}?${search.toString()}`;
}

/** Which list a call asks for, or null: one this app does not draw. */
export function readLiveRoute(search: URLSearchParams): ListRoute | null {
  const list = search.get("list") ?? "";
  if (list === "products" || list === "search") return { page: list };
  const slug = /^category:([a-z0-9-]{1,80})$/.exec(list)?.[1];
  return slug ? { page: "category", slug } : null;
}

/** The key one list's answer is kept under in the browser: the store's call and the list. */
export const liveListKey = (api: string, route: ListRoute, query: ListQuery) => ["storefront", "list", liveListAddress(api, route, query)] as const;
