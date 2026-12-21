import { describe, expect, it, vi } from "vitest";
import type { PreviewLookup } from "./preview-lookup";
import { decide, LOOKUP_RETRY_SECONDS, place, UNAVAILABLE_RETRY_SECONDS } from "./request-path";
import type { Lookup } from "./store-lookup";

const ID = "00000000-0000-4000-8000-0000000000a1";
const found: Lookup = { kind: "store", id: ID, slug: "test-store-1", host: null, language: "en", languages: ["en"] };
/** A store that answers in both languages, Arabic at the root of its address. */
const both: Lookup = { kind: "store", id: ID, slug: "test-store-1", host: null, language: "ar", languages: ["ar", "en"] };
const noPreview = async (): Promise<PreviewLookup> => ({ kind: "unknown" });
/** A visitor's GET for a host and a path, with the given answer to "which store has this slug". */
const get = (host: string | null, pathname: string, store: (slug: string) => Promise<Lookup>) => decide({ host, pathname, method: "GET" }, "stores.test", { store, preview: noPreview });

describe("decide", () => {
  it("sends a store's host to that store's pages", async () => {
    const lookup = vi.fn(async () => found);
    expect(await get("test-store-1.stores.test", "/", lookup)).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en", missing: false });
    expect(await get("test-store-1.stores.test", "/policies/returns", lookup)).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/policies/returns", missing: false });
    expect(await get("test-store-1.stores.test", "/products/chair", lookup)).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/-/missing", missing: true });
    expect(lookup).toHaveBeenCalledWith("test-store-1");
  });

  it("writes the page's language: the store's default one at the root, the other under its code", async () => {
    const at = (pathname: string) => get("test-store-1.stores.test", pathname, async () => both);
    expect(await at("/")).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/ar", missing: false });
    expect(await at("/about")).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/ar/about", missing: false });
    expect(await at("/en")).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en", missing: false });
    expect(await at("/en/policies/terms")).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/policies/terms", missing: false });
    expect(await at("/en/report")).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/report", missing: false });
    // No page there in that language: its "not found", in that language.
    expect(await at("/en/products/chair")).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/-/missing", missing: true });
    // A picture and a call have one address whatever the language: under a language they are nothing.
    expect(await at("/media/00000000-0000-4000-8000-0000000000f1")).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/media/00000000-0000-4000-8000-0000000000f1", missing: false });
    expect(await at("/api/reports")).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/api/reports", missing: false });
    expect(await at("/en/media/00000000-0000-4000-8000-0000000000f1")).toMatchObject({ pathname: "/test-store-1/en/-/missing", missing: true });
  });

  it("sends the default language's own code to the address without it, for good: old addresses keep working when the default changes", async () => {
    const at = (pathname: string, store = both) => get("test-store-1.stores.test", pathname, async () => store);
    expect(await at("/ar")).toEqual({ kind: "redirect", to: "/", kept: true });
    expect(await at("/ar/about")).toEqual({ kind: "redirect", to: "/about", kept: true });
    expect(await at("/ar/products/chair")).toEqual({ kind: "redirect", to: "/products/chair", kept: true });
    expect(await at("/en/about", found)).toEqual({ kind: "redirect", to: "/about", kept: true });
    // Only looking is sent on.
    expect(await decide({ host: "test-store-1.stores.test", pathname: "/ar/api/reports", method: "POST" }, "stores.test", { store: async () => both, preview: noPreview })).toEqual({ kind: "refuse", status: 404, notice: null });
  });

  it("answers the store's \"not found\" for a language it does not have", async () => {
    expect(await get("test-store-1.stores.test", "/ar/about", async () => found)).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/-/missing", missing: true });
    expect(await get("test-store-1.stores.test", "/ar", async () => found)).toMatchObject({ pathname: "/test-store-1/en/-/missing", missing: true });
  });

  it("keeps a host under its own store even when the path names another", async () => {
    const decision = await get("test-store-1.stores.test", "/test-store-2", async () => found);
    expect(decision).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/-/missing", missing: true });
  });

  it("refuses a host that is no store's, with no lookup", async () => {
    const lookup = vi.fn(async () => found);
    for (const host of ["stores.test", "localhost:3001", "10.0.0.1", "my--shop.stores.test", "a.b.stores.test", null]) {
      expect(await get(host, "/", lookup)).toEqual({ kind: "refuse", status: 404, notice: "noStore" });
    }
    expect(lookup).not.toHaveBeenCalled();
  });

  it("answers 404 for a slug no store has, and 503 with a wait when the lookup is down", async () => {
    expect(await get("test-store-9.stores.test", "/", async () => ({ kind: "unknown" }))).toEqual({ kind: "refuse", status: 404, notice: "noStore" });
    expect(await get("test-store-1.stores.test", "/", async () => ({ kind: "down" }))).toEqual({ kind: "refuse", status: 503, notice: "down", retryAfterSeconds: LOOKUP_RETRY_SECONDS });
  });

  it("answers 503 with a long wait on every path of a store that is unavailable", async () => {
    const unavailable = async (): Promise<Lookup> => ({ kind: "unavailable", id: ID });
    for (const path of ["/", "/products/chair", "/api/store"]) {
      expect(await get("test-store-1.stores.test", path, unavailable)).toEqual({ kind: "refuse", status: 503, notice: "unavailable", retryAfterSeconds: UNAVAILABLE_RETRY_SECONDS });
    }
  });

  it("sends an address a store gave up to the store's new one", async () => {
    expect(await get("test-store-1.stores.test", "/products/chair", async () => ({ kind: "moved", to: "test-store-2", host: null }))).toEqual({ kind: "moved", toHost: "test-store-2.stores.test", forGood: true });
    // Straight to its own domain when it has one, not by way of its new address.
    expect(await get("test-store-1.stores.test", "/", async () => ({ kind: "moved", to: "test-store-2", host: "www.example.com" }))).toEqual({ kind: "moved", toHost: "www.example.com", forGood: true });
  });

  describe("with a domain of its own", () => {
    const own: Lookup = { ...found, host: "www.example.com" };

    it("serves the store there, from the same pages", async () => {
      const lookup = vi.fn(async () => own);
      expect(await get("WWW.example.com:3001", "/about", lookup)).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/about", missing: false });
      expect(lookup).toHaveBeenCalledWith("www.example.com");
    });

    it("sends every path of its address on the stores domain there for good", async () => {
      for (const path of ["/", "/products/chair", "/robots.txt", "/sitemap.xml", "/en/about"]) {
        expect(await get("test-store-1.stores.test", path, async () => own)).toEqual({ kind: "moved", toHost: "www.example.com", forGood: true });
      }
    });

    it("sends visitors back for now when the domain is not in use, or another took its place", async () => {
      expect(await get("www.example.com", "/about", async () => found)).toEqual({ kind: "moved", toHost: "test-store-1.stores.test", forGood: false });
      expect(await get("shop.example.com", "/about", async () => own)).toEqual({ kind: "moved", toHost: "www.example.com", forGood: true });
    });

    it("answers like any other host when there is no store, or it is unavailable", async () => {
      expect(await get("www.example.com", "/", async () => ({ kind: "unknown" }))).toEqual({ kind: "refuse", status: 404, notice: "noStore" });
      expect(await get("www.example.com", "/", async () => ({ kind: "unavailable", id: ID }))).toMatchObject({ status: 503, notice: "unavailable" });
    });
  });

  it("lets the API's own route through only on a host that is no store's", async () => {
    const lookup = vi.fn(async () => found);
    expect(await get("localhost:3001", "/api/revalidate", lookup)).toEqual({ kind: "internal" });
    expect(await get("sites:3001", "/api/revalidate", lookup)).toEqual({ kind: "internal" });
    expect(await get("127.0.0.1:3000", "/api/health", lookup)).toEqual({ kind: "internal" });
    expect(await get("sites:3001", "/api/revalidate/x", lookup)).toEqual({ kind: "refuse", status: 404, notice: "noStore" });
    expect(lookup).not.toHaveBeenCalled();
    // On a store's host it is that store's path like any other, and on the preview host it is no token.
    expect(await get("test-store-1.stores.test", "/api/revalidate", lookup)).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/-/missing", missing: true });
    expect(await decide({ host: "test-store-1.stores.test", pathname: "/api/revalidate", method: "POST" }, "stores.test", { store: lookup, preview: noPreview })).toEqual({ kind: "refuse", status: 404, notice: null });
    expect(await get("preview.stores.test", "/api/revalidate", lookup)).toEqual({ kind: "refuse", status: 404, notice: "noPreview" });
  });

  it("never serves a preview's pages on a store's host", async () => {
    const token = "a".repeat(43);
    expect(await get("test-store-1.stores.test", `/preview/${token}`, async () => found)).toEqual({ kind: "rewrite", slug: "test-store-1", storeId: ID, pathname: "/test-store-1/en/-/missing", missing: true });
  });

  describe("on the preview host", () => {
    const token = "a".repeat(43);
    const store = vi.fn(async () => found);
    const ask = (pathname: string, preview: () => Promise<PreviewLookup>, method = "GET") => decide({ host: "preview.stores.test", pathname, method }, "stores.test", { store, preview });

    it("sends a token's address to that store's preview pages, and never asks which store has the slug preview", async () => {
      const preview = vi.fn(async (): Promise<PreviewLookup> => ({ kind: "store", id: "store-1", language: "en", languages: ["en"] }));
      expect(await ask(`/${token}`, preview)).toEqual({ kind: "preview", storeId: "store-1", pathname: `/preview/${token}/en`, missing: false });
      expect(await ask(`/${token}/about`, preview)).toEqual({ kind: "preview", storeId: "store-1", pathname: `/preview/${token}/en/about`, missing: false });
      // No page there, and nothing is sent from a preview: the store's own "not found".
      for (const rest of ["/products/chair", "/report"]) expect(await ask(`/${token}${rest}`, preview)).toEqual({ kind: "preview", storeId: "store-1", pathname: `/preview/${token}/en/-/missing`, missing: true });
      expect(preview).toHaveBeenCalledWith(token);
      expect(store).not.toHaveBeenCalled();
    });

    it("shows each language of a preview under the token, and sends the default one's code to the address without it", async () => {
      const preview = async (): Promise<PreviewLookup> => ({ kind: "store", id: "store-1", language: "ar", languages: ["ar", "en"] });
      expect(await ask(`/${token}`, preview)).toEqual({ kind: "preview", storeId: "store-1", pathname: `/preview/${token}/ar`, missing: false });
      expect(await ask(`/${token}/en/about`, preview)).toEqual({ kind: "preview", storeId: "store-1", pathname: `/preview/${token}/en/about`, missing: false });
      expect(await ask(`/${token}/media/00000000-0000-4000-8000-0000000000f1`, preview)).toMatchObject({ pathname: `/preview/${token}/media/00000000-0000-4000-8000-0000000000f1`, missing: false });
      // Never remembered by a browser: the address holds the token.
      expect(await ask(`/${token}/ar/about`, preview)).toEqual({ kind: "redirect", to: `/${token}/about`, kept: false });
      expect(await ask(`/${token}/ar`, preview)).toEqual({ kind: "redirect", to: `/${token}`, kept: false });
    });

    it("refuses an address with no token before any lookup", async () => {
      const preview = vi.fn(async (): Promise<PreviewLookup> => ({ kind: "store", id: "store-1", language: "en", languages: ["en"] }));
      for (const path of ["/", "/test-store-1", `/preview/${token}`, `/${token}x`]) expect(await ask(path, preview)).toEqual({ kind: "refuse", status: 404, notice: "noPreview" });
      expect(preview).not.toHaveBeenCalled();
    });

    it("lets nothing through that changes anything, whatever the token", async () => {
      const preview = vi.fn(async (): Promise<PreviewLookup> => ({ kind: "store", id: "store-1", language: "en", languages: ["en"] }));
      for (const method of ["POST", "PUT", "PATCH", "DELETE"]) expect(await ask(`/${token}/api/cart`, preview, method)).toEqual({ kind: "refuse", status: 403, notice: null });
      expect(preview).not.toHaveBeenCalled();
    });

    it("answers 404 for a token no store has, 429 for too many asks, 503 when the lookup is down", async () => {
      expect(await ask(`/${token}`, async () => ({ kind: "unknown" }))).toEqual({ kind: "refuse", status: 404, notice: "noPreview" });
      expect(await ask(`/${token}`, async () => ({ kind: "limited" }))).toEqual({ kind: "refuse", status: 429, notice: "tooMany" });
      expect(await ask(`/${token}`, async () => ({ kind: "down" }))).toEqual({ kind: "refuse", status: 503, notice: "down", retryAfterSeconds: LOOKUP_RETRY_SECONDS });
    });
  });

describe("the catalog's pages (docs/features/commerce/storefront-catalog.md)", () => {
  it("places them apart from the kept pages, under their language", () => {
    expect(place("/products", found, "public")).toEqual({ pathname: "/en/-/catalog/products", missing: false });
    expect(place("/products/test-bag-0a1b2c3d", found, "preview")).toEqual({ pathname: "/en/-/catalog/products/test-bag-0a1b2c3d", missing: false });
    expect(place("/en/categories/bags", both, "public")).toEqual({ pathname: "/en/-/catalog/categories/bags", missing: false });
    expect(place("/search", both, "public")).toEqual({ pathname: "/ar/-/catalog/search", missing: false });
    expect(place("/ar/search", both, "public")).toEqual({ redirectTo: "/search" });
  });

  it("answers \"not found\" for the place itself and for an address that is none of theirs", () => {
    for (const path of ["/-/catalog/products", "/products/test-bag", "/categories", "/en/-/catalog/search"]) expect(place(path, both, "public"), path).toMatchObject({ missing: true });
  });

  it("gives a picture no language", () => {
    expect(place("/en/media/00000000-0000-4000-8000-0000000000f2", both, "public")).toMatchObject({ missing: true });
  });
});
});
