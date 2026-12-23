import { describe, expect, it } from "vitest";
import { readSettings } from "./settings-rules";

const valid = {
  STORES_DOMAIN: "stores.test",
  API_INTERNAL_URL: "http://api.internal:4000/",
  STOREFRONT_INTERNAL_KEY: "test-storefront-internal-key-not-real",
  CACHE_REDIS_URL: "redis://cache.internal:6379/0",
  TRUST_PROXY: "1",
  EDITOR_ORIGINS: "https://app.orvistra.test, http://localhost:5173",
};

describe("readSettings", () => {
  it("reads every setting", () => {
    expect(readSettings(valid)).toEqual({
      settings: { storesDomain: "stores.test", apiUrl: "http://api.internal:4000", internalKey: valid.STOREFRONT_INTERNAL_KEY, cacheRedisUrl: valid.CACHE_REDIS_URL, trustedProxies: 1, editorOrigins: ["https://app.orvistra.test", "http://localhost:5173"], indexable: false, publicFilesDir: null, realtimeUrl: null },
    });
  });

  it("reads the storage's public folder when this server has one", () => {
    expect(readSettings({ ...valid, PUBLIC_FILES_DIR: " /data/public " })).toMatchObject({ settings: { publicFilesDir: "/data/public" } });
    expect(readSettings({ ...valid, REALTIME_URL: "https://api.orvistra.test" })).toMatchObject({ settings: { realtimeUrl: "https://api.orvistra.test" } });
    expect(readSettings({ ...valid, REALTIME_URL: "https://api.orvistra.test/v1" })).toHaveProperty("problems");
  });

  it("takes an empty cache address and an empty proxy count as unset", () => {
    expect(readSettings({ ...valid, CACHE_REDIS_URL: "", TRUST_PROXY: "", EDITOR_ORIGINS: "" })).toMatchObject({ settings: { cacheRedisUrl: null, trustedProxies: 0, editorOrigins: [] } });
  });

  it("takes only origins for the editor: a scheme and a host, with no path", () => {
    for (const bad of ["app.orvistra.test", "https://app.orvistra.test/", "https://app.orvistra.test/editor", "*", "https://app.orvistra.test, nope"]) {
      const result = readSettings({ ...valid, EDITOR_ORIGINS: bad });
      expect("problems" in result && result.problems.map((problem) => problem.split(" ")[0]), bad).toEqual(["EDITOR_ORIGINS"]);
    }
  });

  it("names every setting that is missing or wrong, and never a value", () => {
    const result = readSettings({ STORES_DOMAIN: "https://stores.test:3001", API_INTERNAL_URL: "api", STOREFRONT_INTERNAL_KEY: "too-short-key", CACHE_REDIS_URL: "http://cache", TRUST_PROXY: "one" });
    expect("problems" in result && result.problems.map((problem) => problem.split(" ")[0])).toEqual(["STORES_DOMAIN", "API_INTERNAL_URL", "STOREFRONT_INTERNAL_KEY", "CACHE_REDIS_URL", "TRUST_PROXY"]);
    expect(JSON.stringify(result)).not.toContain("too-short-key");
    expect(readSettings({})).toMatchObject({ problems: expect.any(Array) });
  });

  it("lists stores for search engines only where it is told to", () => {
    expect(readSettings(valid)).toMatchObject({ settings: { indexable: false } });
    expect(readSettings({ ...valid, STORES_INDEXABLE: "false" })).toMatchObject({ settings: { indexable: false } });
    expect(readSettings({ ...valid, STORES_INDEXABLE: "true" })).toMatchObject({ settings: { indexable: true } });
    const result = readSettings({ ...valid, STORES_INDEXABLE: "yes" });
    expect("problems" in result && result.problems.map((problem) => problem.split(" ")[0])).toEqual(["STORES_INDEXABLE"]);
  });
});
