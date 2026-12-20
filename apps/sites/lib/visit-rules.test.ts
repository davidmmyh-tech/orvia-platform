import { describe, expect, it } from "vitest";
import { visitOf } from "./visit-rules";

const PERSON = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const asked = (pathname: string, headers: Record<string, string> = {}, method = "GET") => ({
  method,
  pathname,
  host: "test-store-1.stores.test",
  headers: new Headers({ "user-agent": PERSON, ...headers }),
});

describe("a store's visits", () => {
  it("names the kind of page, in either language", () => {
    expect(visitOf(asked("/"))?.page).toBe("home");
    expect(visitOf(asked("/ar"))?.page).toBe("home");
    expect(visitOf(asked("/products"))?.page).toBe("products");
    expect(visitOf(asked("/ar/products/red-shirt-0a1b2c3d"))?.page).toBe("product");
    expect(visitOf(asked("/categories/shirts"))?.page).toBe("category");
    expect(visitOf(asked("/search"))?.page).toBe("search");
    expect(visitOf(asked("/about"))?.page).toBe("page");
    expect(visitOf(asked("/cart"))?.page).toBe("cart");
    expect(visitOf(asked("/checkout"))?.page).toBe("checkout");
    expect(visitOf(asked("/order"))?.page).toBe("order");
  });

  it("counts a visit only for a page reached from outside the store", () => {
    expect(visitOf(asked("/"))?.entry).toBe(true);
    expect(visitOf(asked("/", { referer: "https://social.example/post" }))?.entry).toBe(true);
    expect(visitOf(asked("/products", { referer: "https://test-store-1.stores.test/" }))?.entry).toBe(false);
  });

  it("counts no robot, link preview, prefetch, call or picture", () => {
    expect(visitOf(asked("/", { "user-agent": "Googlebot/2.1" }))).toBeNull();
    expect(visitOf(asked("/", { "user-agent": "WhatsApp/2.23" }))).toBeNull();
    expect(visitOf({ ...asked("/"), headers: new Headers() })).toBeNull();
    expect(visitOf(asked("/", { "sec-purpose": "prefetch" }))).toBeNull();
    expect(visitOf(asked("/api/cart", {}, "POST"))).toBeNull();
    expect(visitOf(asked("/api/store"))).toBeNull();
    expect(visitOf(asked("/media/abc"))).toBeNull();
    expect(visitOf(asked("/robots.txt"))).toBeNull();
  });
});
