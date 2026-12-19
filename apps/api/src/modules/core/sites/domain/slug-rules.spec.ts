import { isSlug, RESERVED_SLUGS, SLUG_CHOICE_MAX, SLUG_MAX_LENGTH, slugProblem, storeUrl, suggestSlug } from "./slug-rules";

describe("storeUrl", () => {
  it("is the slug on the stores domain, with the scheme and port of the preview's address", () => {
    expect(storeUrl("test-store-1", "stores.test", "https://preview.stores.test")).toBe("https://test-store-1.stores.test");
    expect(storeUrl("test-store-1", "localhost", "http://preview.localhost:3001/")).toBe("http://test-store-1.localhost:3001");
  });

  it("is null when the store has no address yet or a setting is missing", () => {
    expect(storeUrl(null, "stores.test", "https://preview.stores.test")).toBeNull();
    expect(storeUrl("test-store-1", undefined, "https://preview.stores.test")).toBeNull();
    expect(storeUrl("test-store-1", "stores.test", undefined)).toBeNull();
  });
});

describe("slug rules", () => {
  it("accepts lowercase letters, digits and single hyphens between them", () => {
    for (const slug of ["a", "test-store-1", "shop2", "9lives"]) expect(isSlug(slug)).toBe(true);
  });

  it("refuses anything that is not a DNS label", () => {
    for (const slug of ["", "Shop", "-shop", "shop-", "my--shop", "my_shop", "my.shop", "shop/1", "متجر", " shop"]) expect(isSlug(slug)).toBe(false);
  });

  it("refuses a label longer than a host allows", () => {
    expect(isSlug("a".repeat(SLUG_MAX_LENGTH))).toBe(true);
    expect(isSlug("a".repeat(SLUG_MAX_LENGTH + 1))).toBe(false);
  });

  it("says why a merchant cannot choose a slug", () => {
    expect(slugProblem("test-store-1")).toBeNull();
    expect(slugProblem("abc")).toBeNull();
    expect(slugProblem("a".repeat(SLUG_CHOICE_MAX))).toBeNull();
    expect(slugProblem("ab")).toBe("too_short");
    expect(slugProblem("")).toBe("too_short");
    expect(slugProblem("a".repeat(SLUG_CHOICE_MAX + 1))).toBe("too_long");
    for (const slug of ["Test-Store", "test--store", "-test", "test-", "test_store", "متجر", "A"]) expect(slugProblem(slug)).toBe("invalid");
    for (const slug of ["admin", "www", "api", "login", "support", "billing", "orvistra"]) expect(slugProblem(slug)).toBe("reserved");
  });

  it("keeps every reserved name a slug someone could otherwise have chosen", () => {
    for (const name of RESERVED_SLUGS) expect(isSlug(name)).toBe(true);
  });

  it("offers a slug from a workspace's name, or none when nothing usable is left", () => {
    expect(suggestSlug("Test Business 1")).toBe("test-business-1");
    expect(suggestSlug("  Café & Co.  ")).toBe("cafe-co");
    expect(suggestSlug("x".repeat(60))).toBe("x".repeat(SLUG_CHOICE_MAX));
    expect(suggestSlug("متجر الاختبار")).toBeNull();
    expect(suggestSlug("Admin")).toBeNull();
    expect(suggestSlug("A")).toBeNull();
  });
});
