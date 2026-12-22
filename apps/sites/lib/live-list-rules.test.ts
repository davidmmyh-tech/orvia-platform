import { describe, expect, it } from "vitest";
import { NO_QUERY } from "./catalog-view";
import { LIST_API, liveListAddress, liveListKey, liveQuery, readLiveRoute } from "./live-list-rules";

const SPEC = "00000000-0000-4000-8000-000000020000:00000000-0000-4000-8000-000300000000";

describe("lists in the browser (storefront-catalog.md)", () => {
  it("reads a list's address as the page does, and drops a search from a list that is not the search page", () => {
    const search = new URLSearchParams({ sort: "price_asc", q: "beans", page: "2" });
    expect(liveQuery({ page: "products" }, search)).toMatchObject({ sort: "price_asc", q: "", page: 2 });
    expect(liveQuery({ page: "search" }, search)).toMatchObject({ q: "beans" });
  });

  it("asks for a list with its own parameters and which list it is, and reads the same list back", () => {
    const route = { page: "category", slug: "beans" } as const;
    const address = liveListAddress(LIST_API, route, { ...NO_QUERY, spec: [SPEC] });
    expect(address.startsWith(`${LIST_API}?`)).toBe(true);
    const search = new URL(address, "https://store.test").searchParams;
    expect(readLiveRoute(search)).toEqual(route);
    expect(liveQuery(route, search).spec).toEqual([SPEC]);
  });

  it("reads no list it does not draw", () => {
    for (const list of ["", "product", "category:", "category:Bad Slug", "products;x"]) expect(readLiveRoute(new URLSearchParams({ list }))).toBeNull();
  });

  it("keeps the same list under one key, whatever order its parameters were written in", () => {
    const route = { page: "products" } as const;
    const a = liveQuery(route, new URLSearchParams("sort=newest&priceMin=10"));
    const b = liveQuery(route, new URLSearchParams("priceMin=10&sort=newest"));
    expect(liveListKey(LIST_API, route, a)).toEqual(liveListKey(LIST_API, route, b));
    expect(liveListKey(LIST_API, route, a)).not.toEqual(liveListKey(LIST_API, route, NO_QUERY));
  });
});
