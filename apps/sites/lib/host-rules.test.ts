import { describe, expect, it } from "vitest";
import { looksLikeSlug, movedLocation, ownHostOf, removeTracking, slugOfHost, storePath } from "./host-rules";

describe("slugOfHost", () => {
  it("reads the slug of a store's host, whatever the port or the letters' case", () => {
    expect(slugOfHost("test-store-1.stores.test", "stores.test")).toBe("test-store-1");
    expect(slugOfHost("test-store-1.localhost:3001", "localhost")).toBe("test-store-1");
    expect(slugOfHost("Test-Store-1.Stores.Test", "stores.test")).toBe("test-store-1");
  });

  it("refuses every other host: another domain, the bare domain, a deeper subdomain, no host", () => {
    for (const host of ["test-store-1.example.test", "stores.test", "a.b.stores.test", "evilstores.test", "test-store-1.stores.test.example.test", "", null, undefined]) {
      expect(slugOfHost(host, "stores.test")).toBeNull();
    }
  });

  it("refuses a first label that is not a slug", () => {
    for (const label of ["-shop", "shop-", "my--shop", "my_shop", "xn--", "a".repeat(64)]) {
      expect(slugOfHost(`${label}.stores.test`, "stores.test")).toBeNull();
    }
    expect(looksLikeSlug("a".repeat(63))).toBe(true);
  });
});

describe("ownHostOf", () => {
  it("reads a hostname that may be a merchant's own, whatever the port or the letters' case", () => {
    expect(ownHostOf("www.example.com", "stores.test")).toBe("www.example.com");
    expect(ownHostOf("Shop.Example.COM.:3001", "stores.test")).toBe("shop.example.com");
    expect(ownHostOf("xn--igbfb3b.example.com", "stores.test")).toBe("xn--igbfb3b.example.com");
  });

  it("refuses what cannot be one, so no lookup is spent on it", () => {
    for (const host of ["stores.test", "test-store-1.stores.test", "a.b.stores.test", "localhost:3001", "sites:3000", "127.0.0.1:3000", "a..example.com", "-a.example.com", "a_b.example.com", "", null]) {
      expect(ownHostOf(host, "stores.test")).toBeNull();
    }
    expect(ownHostOf("evilstores.test", "stores.test")).toBe("evilstores.test");
  });
});

describe("storePath", () => {
  it("puts the store's segment first", () => {
    expect(storePath("test-store-1", "/")).toBe("/test-store-1");
    expect(storePath("test-store-1", "/products/chair")).toBe("/test-store-1/products/chair");
  });

  it("never lets a path reach another store's pages: it stays under the host's own store", () => {
    expect(storePath("test-store-1", "/test-store-2/products")).toBe("/test-store-1/test-store-2/products");
  });
});

describe("movedLocation", () => {
  it("keeps the page, the port and the question, and changes only the host", () => {
    expect(movedLocation("https", "test-store-1.stores.test", "www.example.com", "/products/chair", "?size=m")).toBe("https://www.example.com/products/chair?size=m");
    expect(movedLocation("http", "Test-Store-1.localhost:3001", "test-store-2.localhost", "/", "")).toBe("http://test-store-2.localhost:3001/");
  });
});

describe("removeTracking", () => {
  it("removes what only says where a visitor came from, and keeps the rest", () => {
    const search = new URLSearchParams("utm_source=test&UTM_Medium=x&fbclid=1&gclid=2&page=2&q=chair");
    removeTracking(search);
    expect(search.toString()).toBe("page=2&q=chair");
  });
});
