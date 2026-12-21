import type { PinoLogger } from "nestjs-pino";
import type { AppConfig } from "@/config/app-config";
import { SitesCache } from "./sites-cache";

const ID = "00000000-0000-4000-8000-0000000000a1";
const KEY = "test-storefront-internal-key-current-not-real";

function build(settings: Record<string, string | undefined>) {
  const warn = jest.fn();
  const logger = { setContext: jest.fn(), warn } as unknown as PinoLogger;
  const config = { get: (name: string) => settings[name] } as unknown as AppConfig;
  return { cache: new SitesCache(config, logger), warn };
}

describe("SitesCache", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("tells the sites app which store and which addresses, with the internal key", async () => {
    const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>(async () => new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const { cache, warn } = build({ SITES_REVALIDATE_URL: "http://sites.test/api/revalidate", STOREFRONT_INTERNAL_KEY: KEY });
    await cache.clear(ID, ["test-store-1", null, "test-store-2"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://sites.test/api/revalidate");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-orvistra-internal-key"]).toBe(KEY);
    expect(JSON.parse(init.body as string)).toEqual({ storeId: ID, slugs: ["test-store-1", "test-store-2"], hosts: [] });
    expect(warn).not.toHaveBeenCalled();
  });

  it("asks nothing when the address or the key is not set", async () => {
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await build({ STOREFRONT_INTERNAL_KEY: KEY }).cache.clear(ID, ["test-store-1"]);
    await build({ SITES_REVALIDATE_URL: "http://sites.test/api/revalidate" }).cache.clear(ID, ["test-store-1"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails with a stable code for the outbox to try again: a refusal and an unreachable app are logged, with no key in the log", async () => {
    const settings = { SITES_REVALIDATE_URL: "http://sites.test/api/revalidate", STOREFRONT_INTERNAL_KEY: KEY };
    globalThis.fetch = jest.fn(async () => new Response(null, { status: 401 })) as unknown as typeof fetch;
    const refused = build(settings);
    await expect(refused.cache.clear(ID, ["test-store-1"])).rejects.toMatchObject({ code: "sites_status_401" });
    expect(refused.warn).toHaveBeenCalledWith({ event: "store.cache_clear_failed", storeId: ID, status: 401 }, expect.any(String));

    globalThis.fetch = jest.fn(async () => Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch;
    const away = build(settings);
    await expect(away.cache.clear(ID, ["test-store-1"])).rejects.toMatchObject({ code: "sites_unreachable" });
    expect(away.warn).toHaveBeenCalledWith({ event: "store.cache_clear_failed", storeId: ID, reason: "TypeError" }, expect.any(String));
    expect(JSON.stringify(away.warn.mock.calls) + JSON.stringify(refused.warn.mock.calls)).not.toContain(KEY);
  });
});
