import { INTERNAL_KEY_HEADER, SHOPPER_IP_HEADER, STORE_ID_HEADER } from "@/common/security/internal-key";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

/** test/setup-env.ts. */
const KEY = "test-storefront-internal-key-current-not-real";
const PREVIOUS_KEY = "test-storefront-internal-key-previous-not-real";
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

describe("Storefront access (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.app.close());

  /** A store that is set up and was published: one a host leads to. Its workspace has no plan, so what the host leads to is "unavailable" (store.int-spec.ts covers the states). */
  const store = (workspaceId: string, slug: string, published = true) => {
    const now = t.clock.now();
    return t.prisma.store.create({ data: { workspaceId, slug, languages: ["en"], defaultLanguage: "en", setUpAt: now, publishedAt: published ? now : null, createdAt: now, updatedAt: now } });
  };

  /** Two accounts, each with one workspace and its store. */
  async function twoStores() {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const b = await fx.account("owner-2@example.test", ["Test Business 2"]);
    const storeA = await store(a.workspaces[0]!.id, "test-store-1");
    const storeB = await store(b.workspaces[0]!.id, "test-store-2");
    return { a, b, storeA, storeB };
  }

  const bySlug = (slug: string, key: string | null = KEY) => {
    const req = t.http().get(`/v1/storefront/stores/by-slug/${slug}`);
    return key === null ? req : req.set(INTERNAL_KEY_HEADER, key);
  };
  const current = (storeId: string | null, { key = KEY, ip }: { key?: string | null; ip?: string } = {}) => {
    let req = t.http().get("/v1/storefront/store");
    if (key !== null) req = req.set(INTERNAL_KEY_HEADER, key);
    if (storeId !== null) req = req.set(STORE_ID_HEADER, storeId);
    if (ip) req = req.set(SHOPPER_IP_HEADER, ip);
    return req;
  };

  describe("the internal key", () => {
    it("refuses every storefront route without the key or with a wrong one, whatever else is sent", async () => {
      const { a, storeA } = await twoStores();
      expect((await bySlug("test-store-1", null).expect(401)).body.errorCode).toBe("unauthorized");
      expect((await bySlug("test-store-1", "test-storefront-internal-key-wrong-not-real").expect(401)).body.errorCode).toBe("unauthorized");
      expect((await current(storeA.id, { key: null }).expect(401)).body.errorCode).toBe("unauthorized");
      // A signed-in owner is still not the sites app.
      expect((await a.browser.get("/v1/storefront/store").set(STORE_ID_HEADER, storeA.id).expect(401)).body.errorCode).toBe("unauthorized");
    });

    it("accepts the current key and the previous one, so the key can be changed one side at a time", async () => {
      const { storeA } = await twoStores();
      expect((await bySlug("test-store-1").expect(200)).body.data).toEqual({ kind: "unavailable", id: storeA.id, slug: null, movedTo: null, host: null, language: null, languages: [] });
      expect((await bySlug("test-store-1", PREVIOUS_KEY).expect(200)).body.data).toEqual({ kind: "unavailable", id: storeA.id, slug: null, movedTo: null, host: null, language: null, languages: [] });
    });

    it("does not open any other route: the key is no session", async () => {
      await twoStores();
      await t.http().get("/v1/auth/me").set(INTERNAL_KEY_HEADER, KEY).expect(401);
      await t.http().get("/v1/admin/add-on-prices").set(INTERNAL_KEY_HEADER, KEY).expect(401);
    });
  });

  describe("finding a store by its host", () => {
    it("answers the store behind a slug, and store_not_found for a slug no store has or a text that is no slug", async () => {
      const { storeB } = await twoStores();
      expect((await bySlug("test-store-2").expect(200)).body.data).toEqual({ kind: "unavailable", id: storeB.id, slug: null, movedTo: null, host: null, language: null, languages: [] });
      expect((await bySlug("test-store-9").expect(404)).body.errorCode).toBe("store_not_found");
      for (const text of ["Test-Store-1", "test--store", "-test", "test_store", "a".repeat(64)]) {
        expect((await bySlug(text).expect(404)).body.errorCode).toBe("store_not_found");
      }
    });

    it("leads nowhere for a store that was never published: a draft has no public host", async () => {
      const { a } = await twoStores();
      const extra = await t.prisma.workspace.create({ data: { accountId: a.accountId, name: "Test Business 3", createdAt: t.clock.now() } });
      await store(extra.id, "test-store-3", false);
      expect((await bySlug("test-store-3").expect(404)).body.errorCode).toBe("store_not_found");
    });
  });

  describe("the store a request acts for", () => {
    it("is the store the sites app named, and no other: nothing in the address can change it", async () => {
      const { storeA, storeB } = await twoStores();
      expect((await current(storeA.id).expect(200)).body.data).toEqual({ id: storeA.id, slug: "test-store-1", language: "en", languages: ["en"], host: null });
      expect((await current(storeB.id).expect(200)).body.data).toEqual({ id: storeB.id, slug: "test-store-2", language: "en", languages: ["en"], host: null });
      // Store A's request asking for store B by the address still reads store A.
      const res = await t.http().get(`/v1/storefront/store?storeId=${storeB.id}&store=${storeB.slug}`).set(INTERNAL_KEY_HEADER, KEY).set(STORE_ID_HEADER, storeA.id).expect(200);
      expect(res.body.data).toEqual({ id: storeA.id, slug: "test-store-1", language: "en", languages: ["en"], host: null });
    });

    it("refuses with store_not_found when the id is missing, is not an id, or is no store's", async () => {
      await twoStores();
      for (const id of [null, "test-store-1", UNKNOWN_ID]) {
        expect((await current(id).expect(404)).body.errorCode).toBe("store_not_found");
      }
    });

    it("is gone with its workspace", async () => {
      const { a, storeA } = await twoStores();
      await t.prisma.workspace.delete({ where: { id: a.workspaces[0]!.id } });
      expect((await current(storeA.id).expect(404)).body.errorCode).toBe("store_not_found");
      expect((await bySlug("test-store-1").expect(404)).body.errorCode).toBe("store_not_found");
    });
  });

  describe("the database", () => {
    it("refuses a slug that is not a host label, a second store with a slug, and a second store for a workspace", async () => {
      const { a, b } = await twoStores();
      const extra = await t.prisma.workspace.create({ data: { accountId: a.accountId, name: "Test Business 3", createdAt: t.clock.now() } });
      for (const slug of ["Test-Store", "test--store", "-test", "test.store", "a".repeat(64)]) {
        await expect(store(extra.id, slug)).rejects.toThrow();
      }
      await expect(store(extra.id, "test-store-1")).rejects.toThrow();
      await expect(store(b.workspaces[0]!.id, "test-store-3")).rejects.toThrow();
      // Set up means every first fact at once, and only a store that is set up can be published.
      const now = t.clock.now();
      await expect(t.prisma.store.create({ data: { workspaceId: extra.id, slug: "test-store-3", languages: [], createdAt: now, updatedAt: now } })).rejects.toThrow();
      await expect(t.prisma.store.create({ data: { workspaceId: extra.id, languages: [], publishedAt: now, createdAt: now, updatedAt: now } })).rejects.toThrow();
      await expect(t.prisma.store.create({ data: { workspaceId: extra.id, slug: "test-store-3", languages: ["fr"], defaultLanguage: "fr", setUpAt: now, createdAt: now, updatedAt: now } })).rejects.toThrow();
      await expect(store(extra.id, "test-store-3", false)).resolves.toBeDefined();
    });
  });

  describe("rate limits", () => {
    const LIMIT = 120;

    it("count per store and shopper, never per the sites app's own address", async () => {
      const { storeA, storeB } = await twoStores();
      for (let i = 0; i < LIMIT; i += 1) await current(storeA.id, { ip: "203.0.113.7" }).expect(200);
      expect((await current(storeA.id, { ip: "203.0.113.7" }).expect(429)).body.errorCode).toBe("rate_limited");
      // Another shopper of the same store, and the same shopper in another store, are not held back.
      await current(storeA.id, { ip: "203.0.113.8" }).expect(200);
      await current(storeB.id, { ip: "203.0.113.7" }).expect(200);
    });

    it("do not count a call with no shopper: a page rendered for the cache", async () => {
      const { storeA } = await twoStores();
      for (let i = 0; i < LIMIT + 5; i += 1) await current(storeA.id).expect(200);
      // A text that is no address is no shopper either.
      await current(storeA.id, { ip: "203.0.113.7, 10.0.0.1" }).expect(200);
    });

    it("read the forwarded address only next to the key: without it, the limit is per caller as everywhere", async () => {
      const { storeA } = await twoStores();
      for (let i = 0; i < LIMIT; i += 1) await current(storeA.id, { key: null, ip: `203.0.113.${String(i % 200)}` }).expect(401);
      expect((await current(storeA.id, { key: null, ip: "198.51.100.1" }).expect(429)).body.errorCode).toBe("rate_limited");
    });
  });
});
