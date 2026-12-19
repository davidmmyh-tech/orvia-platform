import { describe, expect, it } from "vitest";
import { catalogPath, catalogRouteOf, formatMoney } from "./catalog.ts";

describe("the catalog's addresses", () => {
  it("reads each page's address, and nothing else", () => {
    expect(catalogRouteOf("/products")).toEqual({ page: "products" });
    expect(catalogRouteOf("/products/")).toEqual({ page: "products" });
    expect(catalogRouteOf("/search")).toEqual({ page: "search" });
    expect(catalogRouteOf("/categories/bags")).toEqual({ page: "category", slug: "bags" });
    expect(catalogRouteOf("/products/test-bag-0a1b2c3d")).toEqual({ page: "product", slug: "test-bag", key: "0a1b2c3d" });
    // The key alone finds the product; the page then sends the visitor to its whole address.
    expect(catalogRouteOf("/products/0a1b2c3d")).toEqual({ page: "product", slug: "", key: "0a1b2c3d" });
    for (const path of ["/", "/about", "/products/test-bag", "/products/a/b-0a1b2c3d", "/categories/", "/categories/Bags", "/categories/a/b", "/search/x", "/products/test-bag-0A1B2C3D"]) expect(catalogRouteOf(path), path).toBeNull();
  });

  it("writes the address it reads", () => {
    for (const path of ["/products", "/search", "/categories/bags", "/products/test-bag-0a1b2c3d", "/products/0a1b2c3d"]) expect(catalogPath(catalogRouteOf(path)!)).toBe(path);
  });
});

describe("formatMoney", () => {
  it("writes whole minor units in the currency's own form, with no empty decimals", () => {
    expect(formatMoney(4950, "USD", 2, "en", "US")).toBe("$49.50");
    expect(formatMoney(5000, "USD", 2, "en", "US")).toBe("$50");
    expect(formatMoney(1500, "JPY", 0, "en", "JP")).toBe("¥1,500");
  });

  it("writes in the page's language", () => {
    expect(formatMoney(4950, "EGP", 2, "ar", "EG")).toMatch(/٤٩[٫.,]٥٠/);
  });

  it("still writes an amount for a currency it does not know", () => {
    expect(formatMoney(4950, "not a currency", 2, "en", "")).toBe("49.50 not a currency");
  });
});
