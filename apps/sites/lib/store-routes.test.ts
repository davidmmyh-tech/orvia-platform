import { describe, expect, it } from "vitest";
import { routeOf } from "./store-routes";

describe("routeOf", () => {
  it("knows the pages every store has, with or without a closing slash", () => {
    for (const path of ["/", "", "/about", "/about/", "/contact", "/policies/returns", "/policies/terms"]) {
      expect(routeOf(path, "public")).toBe("page");
      expect(routeOf(path, "preview")).toBe("page");
    }
  });

  it("knows pictures, and the platform's own routes on a public store only", () => {
    expect(routeOf("/media/00000000-0000-4000-8000-0000000000f1", "public")).toBe("plain");
    expect(routeOf("/media/00000000-0000-4000-8000-0000000000f1", "preview")).toBe("plain");
    // The report page is a document, in each language; the call it makes has one address.
    expect(routeOf("/report", "public")).toBe("page");
    expect(routeOf("/api/reports", "public")).toBe("plain");
    // What a search engine asks a store's host for, and never a preview.
    for (const path of ["/sitemap.xml", "/robots.txt"]) {
      expect(routeOf(path, "public")).toBe("plain");
      expect(routeOf(path, "preview")).toBeNull();
    }
    // A shopper's account, on a public store only.
    for (const path of ["/account", "/account/privacy"]) {
      expect(routeOf(path, "public")).toBe("page");
      expect(routeOf(path, "preview")).toBeNull();
    }
    expect(routeOf("/api/account", "public")).toBe("plain");
    // A preview shows a sample cart and checkout (editor.md, "Every page"); nothing of an order.
    for (const path of ["/cart", "/checkout"]) expect(routeOf(path, "preview")).toBe("page");
    expect(routeOf("/order", "preview")).toBeNull();
    expect(routeOf("/report", "preview")).toBeNull();
    expect(routeOf("/api/reports", "preview")).toBeNull();
    // A shopper's message to the store: sent from a public store only; the preview's form sends nothing.
    expect(routeOf("/api/messages", "public")).toBe("plain");
    expect(routeOf("/api/messages", "preview")).toBeNull();
    expect(routeOf("/api/messages", "demo")).toBeNull();
    // The chat bubble's calls, and its pictures, on a public store only.
    for (const path of ["/api/chat", "/api/chat/lines", "/api/chat/contact", "/api/chat/ticket", "/api/chat/pictures/3f2b1c4d-0000-4000-8000-000000000001"]) expect(routeOf(path, "public")).toBe("plain");
    expect(routeOf("/api/chat/pictures/not-an-id", "public")).toBeNull();
    expect(routeOf("/api/chat", "preview")).toBeNull();
    // The app's own routes are no store's.
    for (const path of ["/api/health", "/api/revalidate", "/api/anything"]) expect(routeOf(path, "public")).toBeNull();
  });

  it("knows a custom page's address, drawn for each visit like the catalog's", () => {
    expect(routeOf("/pages/winter-sale", "public")).toBe("catalog");
    expect(routeOf("/pages/winter-sale", "preview")).toBe("catalog");
    for (const path of ["/pages", "/pages/a/b", "/pages/Winter"]) expect(routeOf(path, "public")).toBeNull();
  });

  it("refuses everything else", () => {
    for (const path of ["/products/chair", "/policies", "/policies/cookies", "/About", "/-/missing", "/test-store-2", "/media"]) expect(routeOf(path, "public")).toBeNull();
  });
});
