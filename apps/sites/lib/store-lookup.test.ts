import { describe, expect, it, vi } from "vitest";
import { forget, type Found, HOST_CACHE_SECONDS, hostCacheKey, lookupStore, type LookupCache } from "./store-lookup";
import { UnknownHosts } from "./unknown-hosts";

const ID = "00000000-0000-4000-8000-0000000000a1";
const STORE: Found = { kind: "store", id: ID, slug: "test-store-1", host: null, language: "en", languages: ["en", "ar"] };

function memoryCache(): LookupCache & { entries: Map<string, { value: string; seconds: number }> } {
  const entries = new Map<string, { value: string; seconds: number }>();
  return {
    entries,
    get: async (key) => entries.get(key)?.value ?? null,
    set: async (key, value, seconds) => void entries.set(key, { value, seconds }),
    del: async (keys) => keys.forEach((key) => entries.delete(key)),
  };
}
const brokenCache: LookupCache = {
  get: () => Promise.reject(new Error("cache away")),
  set: () => Promise.reject(new Error("cache away")),
  del: () => Promise.reject(new Error("cache away")),
};

describe("lookupStore", () => {
  it("asks the API once, then answers from the cache", async () => {
    const cache = memoryCache();
    const find = vi.fn(async () => STORE);
    const deps = { cache, find, unknown: new UnknownHosts() };
    expect(await lookupStore("test-store-1", deps)).toEqual(STORE);
    expect(cache.entries.get(hostCacheKey("test-store-1"))).toEqual({ value: JSON.stringify(STORE), seconds: HOST_CACHE_SECONDS });
    expect(await lookupStore("test-store-1", deps)).toEqual(STORE);
    expect(find).toHaveBeenCalledTimes(1);
  });

  it("remembers a slug no store has in this process, not in the cache", async () => {
    const cache = memoryCache();
    const find = vi.fn(async () => null);
    const deps = { cache, find, unknown: new UnknownHosts() };
    expect(await lookupStore("test-store-9", deps)).toEqual({ kind: "unknown" });
    expect(await lookupStore("test-store-9", deps)).toEqual({ kind: "unknown" });
    expect(find).toHaveBeenCalledTimes(1);
    expect(cache.entries.size).toBe(0);
  });

  it("says the lookup is down, never unknown, when the API cannot be asked and nothing is cached", async () => {
    const unknown = new UnknownHosts();
    const deps = { cache: memoryCache(), find: () => Promise.reject(new Error("api away")), unknown };
    expect(await lookupStore("test-store-1", deps)).toEqual({ kind: "down" });
    // Nothing is remembered: the next request asks again.
    expect(unknown.size).toBe(0);
  });

  it("still answers a host it has cached while the API is away", async () => {
    const cache = memoryCache();
    await cache.set(hostCacheKey("test-store-1"), JSON.stringify(STORE), HOST_CACHE_SECONDS);
    const deps = { cache, find: () => Promise.reject(new Error("api away")), unknown: new UnknownHosts() };
    expect(await lookupStore("test-store-1", deps)).toEqual(STORE);
  });

  it("remembers a store that is unavailable and an address that moved, as the API said", async () => {
    for (const answer of [{ kind: "unavailable", id: ID }, { kind: "moved", to: "test-store-2", host: null }] as Found[]) {
      const find = vi.fn(async () => answer);
      const deps = { cache: memoryCache(), find, unknown: new UnknownHosts() };
      expect(await lookupStore("test-store-1", deps)).toEqual(answer);
      expect(await lookupStore("test-store-1", deps)).toEqual(answer);
      expect(find).toHaveBeenCalledTimes(1);
    }
  });

  it("asks again when the cache holds something that is no answer", async () => {
    const find = vi.fn(async () => STORE);
    for (const value of [ID, "{", JSON.stringify({ kind: "store" }), JSON.stringify({ kind: "else", id: ID }), JSON.stringify({ kind: "store", id: ID }), JSON.stringify({ kind: "store", id: ID, language: "fr", languages: ["fr"] })]) {
      const cache = memoryCache();
      await cache.set(hostCacheKey("test-store-1"), value, HOST_CACHE_SECONDS);
      expect(await lookupStore("test-store-1", { cache, find, unknown: new UnknownHosts() })).toEqual(STORE);
    }
    // An entry kept before a store's languages were, or with a language no store has, is no answer either.
    expect(find).toHaveBeenCalledTimes(6);
  });

  it("works with the cache away or absent: the API is asked each time", async () => {
    const find = vi.fn(async () => STORE);
    expect(await lookupStore("test-store-1", { cache: brokenCache, find, unknown: new UnknownHosts() })).toEqual(STORE);
    expect(await lookupStore("test-store-1", { cache: null, find, unknown: new UnknownHosts() })).toEqual(STORE);
    expect(find).toHaveBeenCalledTimes(2);
  });
});

describe("forget", () => {
  it("makes the next request ask the API: a store taken down, and a slug that was unknown", async () => {
    const cache = memoryCache();
    const unknown = new UnknownHosts();
    let answer: Found | null = STORE;
    const find = vi.fn(async () => answer);
    const deps = { cache, find, unknown };
    expect(await lookupStore("test-store-1", deps)).toEqual(STORE);
    // Unpublished: remembered as public until it is forgotten.
    answer = null;
    expect(await lookupStore("test-store-1", deps)).toEqual(STORE);
    await forget(["test-store-1"], deps);
    expect(await lookupStore("test-store-1", deps)).toEqual({ kind: "unknown" });
    // Published again: remembered as unknown until it is forgotten.
    answer = STORE;
    expect(await lookupStore("test-store-1", deps)).toEqual({ kind: "unknown" });
    await forget(["test-store-1"], deps);
    expect(await lookupStore("test-store-1", deps)).toEqual(STORE);
  });

  it("never fails with the cache away, absent, or nothing to forget", async () => {
    await expect(forget(["test-store-1"], { cache: brokenCache, unknown: new UnknownHosts() })).resolves.toBeUndefined();
    await expect(forget(["test-store-1"], { cache: null, unknown: new UnknownHosts() })).resolves.toBeUndefined();
    await expect(forget([], { cache: brokenCache, unknown: new UnknownHosts() })).resolves.toBeUndefined();
  });
});
