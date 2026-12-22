import { ALL_USES, PAGE_KEYS } from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import { placeAddress, placeOf, previewPlaces } from "./preview-places";
import { routeOf } from "./store-routes";

const HAS = { category: "beans", product: { slug: "house-blend", key: "0a1b2c3d" } };

describe("previewPlaces", () => {
  it("has every page of the store, one of each of the catalog's, the cart, the checkout and the not found page", () => {
    const places = previewPlaces(ALL_USES, HAS);
    for (const page of PAGE_KEYS) expect(places[page]).toBeDefined();
    expect(places).toMatchObject({ home: "/", products: "/products", category: "/categories/beans", product: "/products/house-blend-0a1b2c3d", search: "/search", cart: "/cart", checkout: "/checkout" });
    // Each is somewhere a preview answers, and "not found" is where nothing is.
    for (const [place, path] of Object.entries(places)) expect(routeOf(path, "preview"), place).toBe(place === "notFound" ? null : place === "products" || place === "category" || place === "product" || place === "search" ? "catalog" : "page");
  });

  it("leaves out what the template does not use, and a category or a product the store has none of", () => {
    expect(previewPlaces({ ...ALL_USES, categories: false, search: false }, HAS)).not.toHaveProperty("category");
    expect(previewPlaces({ ...ALL_USES, categories: false, search: false }, HAS)).not.toHaveProperty("search");
    expect(previewPlaces(ALL_USES, { category: null, product: null })).not.toHaveProperty("product");
    expect(previewPlaces(ALL_USES, { category: null, product: null })).not.toHaveProperty("category");
  });
});

describe("placeOf and placeAddress", () => {
  it("knows the place of a page that has one, and writes its address in a language under the token", () => {
    expect(placeOf("cart")).toBe("cart");
    expect(placeOf("custom")).toBeNull();
    expect(placeOf("order")).toBeNull();
    expect(placeAddress("/tok", "/", "en", "en")).toBe("/tok");
    expect(placeAddress("/tok", "/", "ar", "en")).toBe("/tok/ar");
    expect(placeAddress("/tok", "/cart", "ar", "en")).toBe("/tok/ar/cart");
    expect(placeAddress("", "/", "en", "en")).toBe("/");
  });
});
