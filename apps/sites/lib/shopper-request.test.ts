import { describe, expect, it } from "vitest";
import { fromOwnOrigin, shopperIp } from "./shopper-request";

describe("shopperIp", () => {
  it("takes the entry the trusted proxy wrote, never one the client sent", () => {
    expect(shopperIp("203.0.113.7", 1)).toBe("203.0.113.7");
    // The client claimed 198.51.100.1; the proxy added the address it really saw.
    expect(shopperIp("198.51.100.1, 203.0.113.7", 1)).toBe("203.0.113.7");
    expect(shopperIp("198.51.100.1, 203.0.113.7, 10.0.0.2", 2)).toBe("203.0.113.7");
  });

  it("with no proxy in front, takes the last entry: the one the server wrote", () => {
    expect(shopperIp("127.0.0.1", 0)).toBe("127.0.0.1");
    expect(shopperIp("::ffff:127.0.0.1", 0)).toBe("127.0.0.1");
    expect(shopperIp("2001:db8::1", 0)).toBe("2001:db8::1");
  });

  it("answers null when there is no address to believe", () => {
    expect(shopperIp(null, 1)).toBeNull();
    expect(shopperIp("", 1)).toBeNull();
    expect(shopperIp("not-an-address", 1)).toBeNull();
    expect(shopperIp("203.0.113.7", 2)).toBeNull();
  });
});

describe("fromOwnOrigin", () => {
  it("lets through what changes nothing", () => {
    expect(fromOwnOrigin("GET", null, "test-store-1.stores.test")).toBe(true);
    expect(fromOwnOrigin("head", "https://example.test", "test-store-1.stores.test")).toBe(true);
  });

  it("lets a changing request through only from the store's own host", () => {
    expect(fromOwnOrigin("POST", "https://test-store-1.stores.test", "test-store-1.stores.test")).toBe(true);
    expect(fromOwnOrigin("POST", "http://test-store-1.localhost:3001", "test-store-1.localhost:3001")).toBe(true);
    expect(fromOwnOrigin("POST", "https://test-store-2.stores.test", "test-store-1.stores.test")).toBe(false);
    expect(fromOwnOrigin("DELETE", "https://example.test", "test-store-1.stores.test")).toBe(false);
    expect(fromOwnOrigin("POST", "http://test-store-1.localhost:3002", "test-store-1.localhost:3001")).toBe(false);
  });

  it("refuses a changing request that does not say where it came from", () => {
    expect(fromOwnOrigin("POST", null, "test-store-1.stores.test")).toBe(false);
    expect(fromOwnOrigin("POST", "null", "test-store-1.stores.test")).toBe(false);
    expect(fromOwnOrigin("POST", "https://test-store-1.stores.test", null)).toBe(false);
  });
});
