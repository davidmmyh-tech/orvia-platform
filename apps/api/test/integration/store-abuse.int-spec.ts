import { randomUUID } from "node:crypto";
import { RETENTION_RULES, type RegisteredRule } from "@/infra/retention/retention-rule";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY = 24 * 60 * 60 * 1000;
const KEY = "test-storefront-internal-key-current-not-real";
const STARTER = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const FACTS = { slug: "test-store-1", country: "EG", languages: ["en"], defaultLanguage: "en" };

/** docs/features/sites/abuse-controls.md */
describe("Stores: the abuse controls (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const path = (workspaceId: string, rest = "") => `/v1/workspaces/${workspaceId}/store${rest}`;
  const host = (slug: string) => t.http().get(`/v1/storefront/stores/by-slug/${slug}`).set("x-orvistra-internal-key", KEY);
  const report = (storeId: string, body: object, ip = "203.0.113.7") =>
    t.http().post("/v1/storefront/store/reports").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip).send(body);
  const suspend = (storeId: string, suspended: boolean, reason = "Sells what it may not") => admin.put(`/v1/admin/stores/${storeId}/suspension`, { suspended, reason });

  /** A subscribed account whose first workspace has a published store. */
  async function live(email = "owner-1@example.test", slug = "test-store-1", key = "starter") {
    const a = await fx.account(email, ["Test Business 1"]);
    const now = t.clock.now();
    const pkg = await t.prisma.package.create({
      data: {
        key,
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: now,
        publishedAt: now,
        versions: { create: { version: 1, name: { en: "Test Starter", ar: "باقة الاختبار" }, description: { en: "A test package.", ar: "باقة اختبار." }, limits: STARTER, createdAt: now, prices: { create: [{ region: "egypt", period: "month_1", amount: 34900, currency: "EGP" }] } } },
      },
    });
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: randomUUID() }).expect(201);
    const first = a.workspaces[0]!.id;
    const store = (await a.browser.put(path(first), { ...FACTS, slug }).expect(200)).body.data;
    await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${first}`, { given: true, reason: "Testing a store before launch" }).expect(200);
    await writePolicies(t.prisma, store.id as string);
    await a.browser.post(path(first, "/publish"), {}).expect(200);
    return { a, first, storeId: store.id as string };
  }

  describe("suspending a store", () => {
    it("takes it away from visitors and its preview at once, tells the owner without the reason, and is audited", async () => {
      const { a, first, storeId } = await live();
      const preview = (await a.browser.get(path(first, "/preview")).expect(200)).body.data.url as string;
      const behind = () => t.http().get(`/v1/storefront/stores/by-preview-token/${preview.split("/").pop()!}`).set("x-orvistra-internal-key", KEY);
      await host("test-store-1").expect(200);
      await behind().expect(200);
      const before = (await t.emails()).length;

      expect((await suspend(storeId, true).expect(200)).body.data).toMatchObject({ id: storeId, state: "suspended", slug: "test-store-1", ownerEmail: "owner-1@example.test" });
      expect((await host("test-store-1").expect(404)).body.errorCode).toBe("store_not_found");
      await behind().expect(404);
      // The merchant sees it, and can neither publish nor pretend otherwise.
      expect((await a.browser.get(path(first)).expect(200)).body.data).toMatchObject({ state: "suspended", publish: { allowed: false, refusal: "store_suspended" } });
      expect((await a.browser.post(path(first, "/publish"), {}).expect(403)).body.errorCode).toBe("store_suspended");

      const [event] = await t.prisma.auditEvent.findMany({ where: { action: "store.suspended" } });
      expect(event).toMatchObject({ actorType: "staff", targetType: "store", targetId: storeId, after: { suspended: true, accountId: a.accountId, slug: "test-store-1", reason: "Sells what it may not" } });
      const emails = (await t.emails()).slice(before);
      expect(emails).toHaveLength(1);
      expect(emails[0]).toMatchObject({ template: "store_suspended", to: "owner-1@example.test", params: { workspace: "Test Business 1", address: "test-store-1.stores.test" } });
      expect(JSON.stringify(emails[0])).not.toContain("Sells what it may not");

      // Suspending again changes nothing and tells no one.
      await suspend(storeId, true).expect(200);
      expect(await t.prisma.auditEvent.count({ where: { action: "store.suspended" } })).toBe(1);
      expect((await t.emails()).slice(before)).toHaveLength(1);
    });

    it("lifting it puts the store back as it was: published again, with its address", async () => {
      const { storeId } = await live();
      await suspend(storeId, true).expect(200);
      expect((await suspend(storeId, false, "Reviewed: it is fine").expect(200)).body.data).toMatchObject({ state: "published" });
      expect((await host("test-store-1").expect(200)).body.data).toMatchObject({ kind: "store", id: storeId });
      expect(await t.prisma.auditEvent.count({ where: { action: "store.restored" } })).toBe(1);
      expect((await t.emails()).at(-1)).toMatchObject({ template: "store_restored" });
    });

    it("needs a staff admin, a reason and a store that exists", async () => {
      const { a, storeId } = await live();
      await t.createStaff({ username: "test-editor-1", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      expect((await editor.put(`/v1/admin/stores/${storeId}/suspension`, { suspended: true, reason: "Not mine to do" }).expect(403)).body.errorCode).toBe("forbidden");
      await editor.get("/v1/admin/stores").expect(403);
      await a.browser.put(`/v1/admin/stores/${storeId}/suspension`, { suspended: true, reason: "A customer" }).expect(401);
      expect((await suspend(storeId, true, "x").expect(400)).body.errorCode).toBe("validation_failed");
      expect((await suspend(randomUUID(), true).expect(404)).body.errorCode).toBe("store_not_found");
      expect(await t.prisma.store.count({ where: { suspendedAt: { not: null } } })).toBe(0);
    });
  });

  describe("reports", () => {
    it("a visitor reports the store their request is for; staff read it, the store never does", async () => {
      const { storeId } = await live();
      await report(storeId, { reason: "counterfeit", note: "  Copies a known name.  ", contactEmail: "Visitor-1@Example.test" }).expect(204);
      // The oldest is first; two reports of the same instant have no order to check.
      t.clock.advance(60_000);
      await report(storeId, { reason: "other" }, "203.0.113.8").expect(204);

      const open = (await admin.get("/v1/admin/store-reports").expect(200)).body.data;
      expect(open.nextCursor).toBeNull();
      expect(open.items).toEqual([
        { id: expect.any(String), storeId, storeSlug: "test-store-1", storeSuspended: false, reason: "counterfeit", note: "Copies a known name.", contactEmail: "visitor-1@example.test", createdAt: expect.any(String), closedAt: null },
        { id: expect.any(String), storeId, storeSlug: "test-store-1", storeSuspended: false, reason: "other", note: "", contactEmail: null, createdAt: expect.any(String), closedAt: null },
      ]);
      expect((await admin.get("/v1/admin/stores?filter=reported").expect(200)).body.data.items).toMatchObject([{ id: storeId, openReports: 2 }]);
    });

    it("refuses what is not a report, a caller without the key, and a store that does not exist", async () => {
      const { storeId } = await live();
      for (const body of [{}, { reason: "spam" }, { reason: "scam", note: "x".repeat(1001) }, { reason: "scam", contactEmail: "not an address" }]) {
        expect((await report(storeId, body).expect(400)).body.errorCode).toBe("validation_failed");
      }
      await t.http().post("/v1/storefront/store/reports").set("x-orvistra-store-id", storeId).send({ reason: "scam" }).expect(401);
      expect((await report(randomUUID(), { reason: "scam" }).expect(404)).body.errorCode).toBe("store_not_found");
      expect(await t.prisma.storeReport.count()).toBe(0);
    });

    it("limits one visitor's reports about one store, and not another visitor's", async () => {
      const { storeId } = await live();
      for (let i = 0; i < 5; i++) await report(storeId, { reason: "scam" }).expect(204);
      expect((await report(storeId, { reason: "scam" }).expect(429)).body.errorCode).toBe("rate_limited");
      await report(storeId, { reason: "scam" }, "203.0.113.8").expect(204);
      expect(await t.prisma.storeReport.count()).toBe(6);
    });

    it("staff close a report: audited, off the open list, and the reporter's address is cleared 90 days later", async () => {
      const { storeId } = await live();
      await report(storeId, { reason: "scam", note: "Took my money.", contactEmail: "visitor-1@example.test" }).expect(204);
      const [open] = (await admin.get("/v1/admin/store-reports").expect(200)).body.data.items;

      expect((await admin.post(`/v1/admin/store-reports/${open.id}/close`).expect(200)).body.data).toMatchObject({ id: open.id, closedAt: expect.any(String) });
      await admin.post(`/v1/admin/store-reports/${open.id}/close`).expect(200);
      const events = await t.prisma.auditEvent.findMany({ where: { action: "store.report_closed" } });
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ actorType: "staff", targetType: "store_report", targetId: open.id, after: { closed: true, storeId } });
      expect((await admin.get("/v1/admin/store-reports").expect(200)).body.data.items).toEqual([]);
      expect((await admin.get("/v1/admin/store-reports?status=closed").expect(200)).body.data.items).toMatchObject([{ id: open.id, contactEmail: "visitor-1@example.test" }]);
      expect((await admin.post(`/v1/admin/store-reports/${randomUUID()}/close`).expect(404)).body.errorCode).toBe("not_found");

      const rule = t.app.get<RegisteredRule[]>(RETENTION_RULES, { strict: false }).find((r) => r.id === "sites.report_contact")!;
      const runner = t.app.get(RetentionRunner, { strict: false });
      t.clock.advance(89 * DAY);
      expect(await runner.run(rule, { mode: "live" })).toMatchObject({ status: "ok", rowsAnonymised: 0 });
      t.clock.advance(2 * DAY);
      expect(await runner.run(rule, { mode: "live" })).toMatchObject({ status: "ok", rowsAnonymised: 1 });
      expect(await t.prisma.storeReport.findUniqueOrThrow({ where: { id: open.id } })).toMatchObject({ contactEmail: null, note: "Took my money.", reason: "scam" });
    });
  });

  describe("taking an address back", () => {
    it("blocks the address for everyone, makes the store a draft on a generated address, tells the owner and is audited", async () => {
      const { a, first, storeId } = await live();
      const other = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const before = (await t.emails()).length;
      // The brief sends people to the store's address (sites/seo.md): not once the address leads nowhere.
      await t.prisma.workspaceBrief.upsert({
        where: { workspaceId: first },
        create: { workspaceId: first, business: { offer: "Test bags", sendTo: "https://test-store-1.stores.test" }, createdAt: t.clock.now(), updatedAt: t.clock.now() },
        update: { business: { offer: "Test bags", sendTo: "https://test-store-1.stores.test" } },
      });

      const taken = (await admin.post(`/v1/admin/stores/${storeId}/address/take-back`, { reason: "Imitates a known name" }).expect(200)).body.data;
      expect(taken).toMatchObject({ id: storeId, state: "draft", publishedAt: null });
      expect(taken.slug).toMatch(/^store-[0-9a-f]{10}$/);
      expect((await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId: first } })).business).toMatchObject({ offer: "Test bags", sendTo: null });
      // The old address leads nowhere, and does not send visitors on.
      await host("test-store-1").expect(404);
      await host(taken.slug).expect(404);
      expect(await t.prisma.storeSlugHold.count()).toBe(0);

      // Nobody takes it again: not another account, not the one that lost it.
      for (const [browser, workspaceId] of [[other.browser, other.workspaces[0]!.id], [a.browser, first]] as const) {
        expect((await browser.get(path(workspaceId, "/slug-check?slug=test-store-1")).expect(200)).body.data).toMatchObject({ available: false, problem: "reserved" });
        expect((await browser.put(path(workspaceId), FACTS).expect(400)).body.details).toEqual([{ field: "slug", rule: "reserved" }]);
      }
      // The owner chooses another and publishes again.
      await a.browser.put(path(first), { ...FACTS, slug: "test-store-2" }).expect(200);
      await a.browser.post(path(first, "/publish"), {}).expect(200);
      expect((await host("test-store-2").expect(200)).body.data).toMatchObject({ kind: "store", id: storeId });

      const [event] = await t.prisma.auditEvent.findMany({ where: { action: "store.address_taken_back" } });
      expect(event).toMatchObject({ actorType: "staff", targetType: "store", targetId: storeId, before: { slug: "test-store-1", published: true }, after: { slug: taken.slug, published: false, accountId: a.accountId, reason: "Imitates a known name" } });
      const [email] = (await t.emails()).slice(before);
      expect(email).toMatchObject({ template: "store_address_taken_back", to: "owner-1@example.test", params: { address: "test-store-1.stores.test" } });
      expect(JSON.stringify(email)).not.toContain("Imitates a known name");
    });

    it("needs a reason and a store that has an address", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const bare = (await a.browser.get(path(a.workspaces[0]!.id)).expect(200)).body.data;
      expect((await admin.post(`/v1/admin/stores/${bare.id}/address/take-back`, { reason: "Imitates a known name" }).expect(409)).body.errorCode).toBe("store_not_set_up");
      expect((await admin.post(`/v1/admin/stores/${bare.id}/address/take-back`, {}).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await admin.post(`/v1/admin/stores/${randomUUID()}/address/take-back`, { reason: "Imitates a known name" }).expect(404)).body.errorCode).toBe("store_not_found");
    });
  });

  describe("the list and the numbers", () => {
    it("lists stores that have an address with their state, filtered and searched; counts them", async () => {
      const one = await live("owner-1@example.test", "test-store-1", "starter");
      const two = await live("owner-2@example.test", "test-shop-2", "starter-2");
      // A store with no address is not listed.
      const bare = await fx.account("owner-3@example.test", ["Test Business 3"]);
      await bare.browser.get(path(bare.workspaces[0]!.id)).expect(200);
      await suspend(two.storeId, true).expect(200);
      await report(one.storeId, { reason: "scam" }).expect(204);

      const list = async (query = "") => (await admin.get(`/v1/admin/stores${query}`).expect(200)).body.data.items.map((s: { slug: string; state: string }) => `${s.slug}:${s.state}`);
      // The last changed first.
      expect(await list()).toEqual(["test-shop-2:suspended", "test-store-1:published"]);
      expect(await list("?filter=published")).toEqual(["test-store-1:published"]);
      expect(await list("?filter=suspended")).toEqual(["test-shop-2:suspended"]);
      expect(await list("?filter=reported")).toEqual(["test-store-1:published"]);
      expect(await list("?q=SHOP")).toEqual(["test-shop-2:suspended"]);
      expect(await list("?q=nothing")).toEqual([]);
      expect((await admin.get("/v1/admin/stores?filter=else").expect(400)).body.errorCode).toBe("validation_failed");
      const [row] = (await admin.get("/v1/admin/stores?filter=published").expect(200)).body.data.items;
      expect(row).toMatchObject({ id: one.storeId, url: "https://test-store-1.stores.test", accountId: one.a.accountId, workspaceId: one.first, workspaceName: "Test Business 1", ownerEmail: "owner-1@example.test", openReports: 1, suspendedAt: null });

      expect((await admin.get("/v1/admin/stores/numbers").expect(200)).body.data).toEqual({ setUp: 2, published: 1, suspended: 1, setUpLast7Days: 2, publishedLast7Days: 1, openReports: 1, blockedAddresses: 0, fillsUsed: 0, fillsFailed: 0, fillsRunning: 0 });
    });
  });
});
