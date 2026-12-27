import { isAvailable, isProductKey, keyRange, likePattern, listPrice, pagesOf, productKey, quickBuyVariant, searchWords, shownPrice, specFilters } from "./store-catalog-rules";

describe("a store's catalog for its visitors", () => {
  it("makes a product's key from its id, and the ids a key can start", () => {
    expect(productKey("0A1B2C3D-1111-4222-8333-444455556666")).toBe("0a1b2c3d");
    expect(isProductKey("0a1b2c3d")).toBe(true);
    expect(isProductKey("0a1b2c3")).toBe(false);
    expect(isProductKey("0a1b2c3d'")).toBe(false);
    expect(keyRange("0a1b2c3d")).toEqual({ from: "0a1b2c3d-0000-0000-0000-000000000000", to: "0a1b2c3d-ffff-ffff-ffff-ffffffffffff" });
  });

  it("searches what was typed as letters, never as wildcards, and nothing under two letters", () => {
    expect(likePattern("50%_off\\")).toBe("%50\\%\\_off\\\\%");
    expect(searchWords("  leather   bag ")).toBe("leather bag");
    expect(searchWords("a")).toBeNull();
    expect(searchWords(undefined)).toBeNull();
    expect(searchWords("x".repeat(200))).toHaveLength(80);
  });

  it("reads the choices a list is narrowed by, grouped by spec, and drops what is not a pair", () => {
    const spec = "11111111-1111-4111-8111-111111111111";
    const other = "22222222-2222-4222-8222-222222222222";
    expect([...specFilters([`${spec}:red`, `${spec}:blue`, `${other}:c1`, "nonsense", `${spec}:'; drop`])]).toEqual([
      [spec, ["red", "blue"]],
      [other, ["c1"]],
    ]);
    expect(specFilters(undefined).size).toBe(0);
  });

  it("adds to the cart from a list only what leaves the shopper nothing to choose or answer", () => {
    const one = { id: "v1", price: 100, stock: 2 };
    expect(quickBuyVariant([one], false)).toBe("v1");
    expect(quickBuyVariant([one], true)).toBeNull();
    expect(quickBuyVariant([one, { ...one, id: "v2" }], false)).toBeNull();
    expect(quickBuyVariant([{ ...one, stock: 0 }], false)).toBeNull();
    expect(quickBuyVariant([{ ...one, price: null }], false)).toBeNull();
    expect(quickBuyVariant([], false)).toBeNull();
  });

  it("shows the sale price with the price crossed out only when it is lower", () => {
    expect(shownPrice({ price: 1000, salePrice: 800 })).toEqual({ price: 800, compareAt: 1000 });
    expect(shownPrice({ price: 1000, salePrice: 1000 })).toEqual({ price: 1000, compareAt: null });
    expect(shownPrice({ price: 1000, salePrice: null })).toEqual({ price: 1000, compareAt: null });
    expect(shownPrice({ price: null, salePrice: 500 })).toBeNull();
  });

  it("says a variant can be bought only with a price and a counted number above zero", () => {
    expect(isAvailable({ price: 100, stock: 1 })).toBe(true);
    expect(isAvailable({ price: 100, stock: 0 })).toBe(false);
    expect(isAvailable({ price: 100, stock: null })).toBe(false);
    expect(isAvailable({ price: null, stock: 5 })).toBe(false);
  });

  it("gives a list the lowest price, says when variants differ, and whether any can be bought", () => {
    expect(listPrice([{ price: 1000, salePrice: null, stock: 0 }, { price: 900, salePrice: 700, stock: 3 }])).toEqual({ price: 700, compareAt: 900, from: true, available: true });
    expect(listPrice([{ price: 500, salePrice: null, stock: 0 }])).toEqual({ price: 500, compareAt: null, from: false, available: false });
    expect(listPrice([])).toEqual({ price: null, compareAt: null, from: false, available: false });
  });

  it("counts pages, one for an empty list", () => {
    expect(pagesOf(0)).toBe(1);
    expect(pagesOf(24)).toBe(1);
    expect(pagesOf(25)).toBe(2);
  });
});
