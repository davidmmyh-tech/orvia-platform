import { describe, expect, it } from "vitest";
import { ALL_USES, catalogRouteUsed, describeUses, usedQuery } from "./uses.ts";

/** docs/features/sites/templates.md, "What a template uses". */
describe("what the Web designer is told the store has", () => {
  it("names every feature the template uses, and nothing it leaves out", () => {
    const all = describeUses(ALL_USES);
    expect(all).toContain("a page for each category");
    expect(all).toContain("a search page");
    expect(all).not.toContain("Not in this store");
  });

  it("says what is missing, so no text points at it, and judges nothing", () => {
    const few = describeUses({ ...ALL_USES, categories: false, search: false, accounts: false });
    expect(few).toContain("Not in this store: a page for each category of products, and links to them; a search page and a search box on the lists; shoppers' accounts");
    expect(few).toContain("Never mention or link to these.");
    expect(few).toContain("filters on the lists");
    // Facts only: never who the store is for or how it should look.
    expect(few).not.toMatch(/suits|should|best|ideal/i);
  });

  it("says a store selling one product has it on its home page, and no list", () => {
    const one = describeUses({ ...ALL_USES, products: "one", categories: false, search: false, filters: false });
    expect(one).toContain("one product, presented on the home page");
    expect(one).toContain("It has no list of products");
    expect(one).not.toContain("a list of all the store's products");
  });
});

/** docs/features/sites/templates.md, "What a template uses" */
describe("the catalog's pages a template has", () => {
  it("has its shelves told as a fact, only where the template draws them", () => {
    expect(describeUses({ ...ALL_USES, shelves: true })).not.toBe(describeUses(ALL_USES));
    expect(describeUses({ ...ALL_USES, shelves: true })).toMatch(/categor/);
    const query = { spec: [], priceMin: "", priceMax: "", sale: true };
    expect(usedQuery(query, ALL_USES).sale).toBe(true);
    expect(usedQuery(query, { ...ALL_USES, filters: false }).sale).toBe(false);
  });

  it("are the product's page alone where the store sells one product", () => {
    const one = { ...ALL_USES, products: "one" as const };
    expect(catalogRouteUsed({ page: "product", slug: "the-qolla", key: "0a1b2c3d" }, one)).toBe(true);
    for (const route of [{ page: "products" }, { page: "category", slug: "jugs" }, { page: "search" }] as const) expect(catalogRouteUsed(route, one), route.page).toBe(false);
    expect(catalogRouteUsed({ page: "products" }, ALL_USES)).toBe(true);
  });
});
