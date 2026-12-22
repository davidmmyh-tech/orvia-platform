import { randomUUID } from "node:crypto";
import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import { SYNC_PICTURES_QUEUE } from "@/modules/core/sites/sites.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { WRITTEN_POLICIES, writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY = 24 * 60 * 60 * 1000;
const STARTER = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const FACTS = { slug: "test-store-1", languages: ["en", "ar"], defaultLanguage: "ar" };

describe("A workspace's store (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setFlag("customer_subscriptions", true);
    await t.setFlag("sites", true);
    await t.setFlag("storefront", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const path = (workspaceId: string, rest = "") => `/v1/workspaces/${workspaceId}/store${rest}`;
  const read = async (browser: Browser, workspaceId: string) => (await browser.get(path(workspaceId)).expect(200)).body.data;
  const check = async (browser: Browser, workspaceId: string, slug: string) => (await browser.get(path(workspaceId, `/slug-check?slug=${encodeURIComponent(slug)}`)).expect(200)).body.data;
  const give = (accountId: string, workspaceId: string, given: boolean, reason = "Testing a store before launch") => admin.put(`/v1/admin/customer-accounts/${accountId}/websites/${workspaceId}`, { given, reason });

  /** An account with two workspaces, subscribed for a month to a package that covers both and no website. */
  async function subscribed() {
    const a = await fx.account("owner-1@example.test", ["Test Business 1", "Test Business 2"]);
    const now = t.clock.now();
    const pkg = await t.prisma.package.create({
      data: {
        key: "starter",
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: now,
        publishedAt: now,
        versions: { create: { version: 1, name: { en: "Test Starter", ar: "باقة الاختبار" }, description: { en: "A test package.", ar: "باقة اختبار." }, limits: STARTER, createdAt: now, prices: { create: [{ period: "month_1", amount: 34_900, currency: "EGP" }] } } },
      },
    });
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: randomUUID() }).expect(201);
    return a;
  }

  describe("every workspace has a store", () => {
    it("a draft with no address until it is set up, and a suggestion for the form", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const store = await read(a.browser, a.workspaces[0]!.id);
      expect(store).toMatchObject({ setUp: false, slug: null, host: null, languages: [], defaultLanguage: null, state: "draft", canEdit: true });
      expect(store.suggested).toEqual({ slug: "test-business-1" });
      expect(store).not.toHaveProperty("country");
      expect(store.publish).toEqual({ allowed: false, refusal: "store_not_set_up" });
      // The same store at every look.
      expect((await read(a.browser, a.workspaces[0]!.id)).id).toBe(store.id);
      expect(await t.prisma.store.count()).toBe(1);
    });

    it("is closed with the flag off, and stores stay as they are", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      await a.browser.put(path(a.workspaces[0]!.id), FACTS).expect(200);
      await t.setFlag("sites", false);
      expect((await a.browser.get(path(a.workspaces[0]!.id)).expect(403)).body.errorCode).toBe("sites_closed");
      expect((await a.browser.put(path(a.workspaces[0]!.id), FACTS).expect(403)).body.errorCode).toBe("sites_closed");
      expect((await a.browser.get(path(a.workspaces[0]!.id, "/slug-check?slug=test-store-2")).expect(403)).body.errorCode).toBe("sites_closed");
      expect(await t.prisma.store.findFirstOrThrow()).toMatchObject({ slug: "test-store-1" });
    });

    it("is read by the workspace's people, set up by the owner and admins, and never reached from another account", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const workspaceId = a.workspaces[0]!.id;
      const member = await fx.member(a.accountId, [workspaceId]);
      const accountAdmin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      const other = await fx.account("owner-2@example.test", ["Test Business 9"]);

      expect((await member.browser.put(path(workspaceId), FACTS).expect(403)).body.errorCode).toBe("forbidden");
      await member.browser.get(path(workspaceId, "/slug-check?slug=test-store-1")).expect(403);
      const saved = (await accountAdmin.browser.put(path(workspaceId), FACTS).expect(200)).body.data;
      expect(saved).toMatchObject({ setUp: true, slug: "test-store-1", host: "test-store-1.stores.test", languages: ["en", "ar"], defaultLanguage: "ar", state: "draft", suggested: null, canEdit: true });
      expect(await read(member.browser, workspaceId)).toMatchObject({ slug: "test-store-1", canEdit: false });

      expect((await other.browser.get(path(workspaceId))).status).toBeGreaterThanOrEqual(403);
      expect((await other.browser.put(path(workspaceId), { ...FACTS, slug: "test-store-2" })).status).toBeGreaterThanOrEqual(403);
      expect(await t.prisma.store.findFirstOrThrow({ where: { workspaceId } })).toMatchObject({ slug: "test-store-1" });
    });
  });

  describe("the address", () => {
    it("refuses a slug that breaks the rules, saying which, and facts that do not fit", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const workspaceId = a.workspaces[0]!.id;
      for (const [slug, rule] of [["Test-Store", "invalid"], ["test--store", "invalid"], ["ab", "too_short"], ["a".repeat(41), "too_long"], ["admin", "reserved"], ["support", "reserved"]] as const) {
        const res = await a.browser.put(path(workspaceId), { ...FACTS, slug }).expect(400);
        expect(res.body).toMatchObject({ errorCode: "validation_failed", details: [{ field: "slug", rule }] });
        expect(await check(a.browser, workspaceId, slug)).toEqual({ slug, available: false, problem: rule });
      }
      expect((await a.browser.put(path(workspaceId), { ...FACTS, languages: ["en"], defaultLanguage: "ar" }).expect(400)).body.details).toEqual([{ field: "defaultLanguage", rule: "one_of_languages" }]);
      // A country is not asked: every store is in Egypt.
      for (const bad of [{ country: "EG" }, { languages: [] }, { languages: ["en", "fr"] }, { languages: ["en", "en"] }, { defaultLanguage: "fr" }]) {
        expect((await a.browser.put(path(workspaceId), { ...FACTS, ...bad }).expect(400)).body.errorCode).toBe("validation_failed");
      }
      expect(await t.prisma.store.count({ where: { setUpAt: { not: null } } })).toBe(0);
    });

    it("belongs to one store: another is refused with slug_taken, and the check says so first", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const b = await fx.account("owner-2@example.test", ["Test Business 2"]);
      await a.browser.put(path(a.workspaces[0]!.id), FACTS).expect(200);
      expect(await check(b.browser, b.workspaces[0]!.id, "test-store-1")).toEqual({ slug: "test-store-1", available: false, problem: "taken" });
      expect((await b.browser.put(path(b.workspaces[0]!.id), FACTS).expect(409)).body.errorCode).toBe("slug_taken");
      // Its own address is free to it: saving again changes nothing.
      expect(await check(a.browser, a.workspaces[0]!.id, "test-store-1")).toEqual({ slug: "test-store-1", available: true, problem: null });
      await a.browser.put(path(a.workspaces[0]!.id), { ...FACTS, languages: ["en"], defaultLanguage: "en" }).expect(200);
      expect(await t.prisma.storeSlugHold.count()).toBe(0);
      // A name another store has is not offered either.
      const c = await fx.account("owner-3@example.test", ["Test Store 1"]);
      expect((await read(c.browser, c.workspaces[0]!.id)).suggested.slug).toBeNull();
    });

    it("given up for another stays out of other accounts' reach for 90 days; its own account can take it back", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1", "Test Business 2"]);
      const b = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const [first, second] = a.workspaces.map((w) => w.id);
      await a.browser.put(path(first!), FACTS).expect(200);
      await a.browser.put(path(first!), { ...FACTS, slug: "test-store-2" }).expect(200);
      const hold = await t.prisma.storeSlugHold.findUniqueOrThrow({ where: { slug: "test-store-1" } });
      expect(hold).toMatchObject({ accountId: a.accountId });
      expect(Math.round((hold.heldUntil.getTime() - hold.releasedAt.getTime()) / DAY)).toBe(90);

      expect(await check(b.browser, b.workspaces[0]!.id, "test-store-1")).toMatchObject({ available: false, problem: "taken" });
      expect((await b.browser.put(path(b.workspaces[0]!.id), FACTS).expect(409)).body.errorCode).toBe("slug_taken");
      // Another workspace of the same account may take it, and the hold is over.
      expect(await check(a.browser, second!, "test-store-1")).toMatchObject({ available: true });
      await a.browser.put(path(second!), FACTS).expect(200);
      expect(await t.prisma.storeSlugHold.count()).toBe(0);

      // An address nobody took back is anyone's once the 90 days pass.
      await a.browser.put(path(second!), { ...FACTS, slug: "test-store-3" }).expect(200);
      t.clock.advance(89 * DAY);
      await b.browser.signInCustomer(b.owner.email);
      expect((await b.browser.put(path(b.workspaces[0]!.id), FACTS).expect(409)).body.errorCode).toBe("slug_taken");
      t.clock.advance(2 * DAY);
      await b.browser.signInCustomer(b.owner.email);
      expect((await b.browser.put(path(b.workspaces[0]!.id), FACTS).expect(200)).body.data).toMatchObject({ slug: "test-store-1" });
    });
  });

  describe("whether it may be published", () => {
    it("with no plan: edited and set up, never published", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const store = (await a.browser.put(path(a.workspaces[0]!.id), FACTS).expect(200)).body.data;
      expect(store).toMatchObject({ setUp: true, state: "draft", publish: { allowed: false, refusal: "plan_required" } });
    });

    it("with no plan: built and previewed, and publishing refused plan_required, even with a website staff gave", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const workspaceId = a.workspaces[0]!.id;
      const store = (await a.browser.put(path(workspaceId), FACTS).expect(200)).body.data;
      await writePolicies(t.prisma, store.id as string);
      expect((await a.browser.get(path(workspaceId, "/preview")).expect(200)).body.data.url).toMatch(/^https:\/\/preview\.stores\.test\//);
      expect((await read(a.browser, workspaceId)).publish).toEqual({ allowed: false, refusal: "plan_required" });
      await give(a.accountId, workspaceId, true).expect(200);
      expect((await read(a.browser, workspaceId)).publish).toEqual({ allowed: false, refusal: "plan_required" });
      expect((await a.browser.post(path(workspaceId, "/publish"), {}).expect(403)).body.errorCode).toBe("plan_required");
      expect(await t.prisma.store.findFirstOrThrow({ where: { workspaceId } })).toMatchObject({ publishedAt: null });
    });

    it("on a plan: staff give one workspace its website; it may publish and the other may not", async () => {
      const a = await subscribed();
      const [first, second] = a.workspaces.map((w) => w.id);
      await a.browser.put(path(first!), FACTS).expect(200);
      await a.browser.put(path(second!), { ...FACTS, slug: "test-store-2" }).expect(200);
      expect((await read(a.browser, first!)).publish).toEqual({ allowed: false, refusal: "website_not_paid" });

      const listed = (await give(a.accountId, first!, true).expect(200)).body.data.workspaces;
      expect(listed).toEqual([
        { workspaceId: first, workspaceName: "Test Business 1", locked: false, website: { on: false, given: true }, has: true, slug: "test-store-1", state: "draft" },
        { workspaceId: second, workspaceName: "Test Business 2", locked: false, website: { on: false, given: false }, has: false, slug: "test-store-2", state: "draft" },
      ]);
      expect(await read(a.browser, first!)).toMatchObject({ publish: { allowed: false, refusal: "policies_missing" }, website: { on: false, given: true } });
      expect((await read(a.browser, second!)).publish).toEqual({ allowed: false, refusal: "website_not_paid" });
      // A given website uses none of the account's places.
      expect(await t.prisma.workspace.count({ where: { websiteOnAt: { not: null } } })).toBe(0);

      const [event] = await t.prisma.auditEvent.findMany({ where: { action: "workspace.website_given" } });
      expect(event).toMatchObject({ targetType: "workspace", targetId: first, after: { given: true, accountId: a.accountId, reason: "Testing a store before launch" } });
      // Giving again changes nothing and records nothing.
      await give(a.accountId, first!, true).expect(200);
      expect(await t.prisma.auditEvent.count({ where: { action: "workspace.website_given" } })).toBe(1);

      await give(a.accountId, first!, false, "The test is over").expect(200);
      expect((await read(a.browser, first!)).publish).toEqual({ allowed: false, refusal: "website_not_paid" });
      expect(await t.prisma.auditEvent.count({ where: { action: "workspace.website_removed" } })).toBe(1);
    });

    it("a locked workspace's store is read and cannot change or publish", async () => {
      const a = await subscribed();
      const first = a.workspaces[0]!.id;
      await a.browser.put(path(first), FACTS).expect(200);
      await give(a.accountId, first, true).expect(200);
      await t.prisma.workspace.update({ where: { id: first }, data: { lockedAt: t.clock.now() } });
      expect(await read(a.browser, first)).toMatchObject({ slug: "test-store-1", publish: { allowed: false, refusal: "workspace_locked" } });
      expect((await a.browser.put(path(first), { ...FACTS, slug: "test-store-2" }).expect(403)).body.errorCode).toBe("workspace_locked");
    });
  });

  describe("its state", () => {
    it("follows the store, its workspace and the plan: draft, published, unavailable, suspended", async () => {
      const a = await subscribed();
      const first = a.workspaces[0]!.id;
      await a.browser.put(path(first), FACTS).expect(200);
      await give(a.accountId, first, true).expect(200);
      const state = async () => (await read(a.browser, first)).state;
      expect(await state()).toBe("draft");

      await t.prisma.store.update({ where: { workspaceId: first }, data: { publishedAt: t.clock.now() } });
      expect(await state()).toBe("published");
      // Losing its website makes it unavailable at once; having it again publishes it at once.
      await give(a.accountId, first, false, "Taken back").expect(200);
      expect(await state()).toBe("unavailable");
      await give(a.accountId, first, true).expect(200);
      expect(await state()).toBe("published");
      await t.prisma.workspace.update({ where: { id: first }, data: { lockedAt: t.clock.now() } });
      expect(await state()).toBe("unavailable");
      await t.prisma.workspace.update({ where: { id: first }, data: { lockedAt: null } });
      await t.prisma.store.update({ where: { workspaceId: first }, data: { suspendedAt: t.clock.now() } });
      expect(await read(a.browser, first)).toMatchObject({ state: "suspended", publish: { allowed: false, refusal: "store_suspended" } });
    });
  });

  describe("publishing", () => {
    const KEY = "test-storefront-internal-key-current-not-real";
    const host = (slug: string) => t.http().get(`/v1/storefront/stores/by-slug/${slug}`).set("x-orvistra-internal-key", KEY);
    const publish = (browser: Browser, workspaceId: string) => browser.post(path(workspaceId, "/publish"), {});
    const unpublish = (browser: Browser, workspaceId: string) => browser.delete(path(workspaceId, "/publish"));

    /** A subscribed account whose first workspace has a store that is set up and has its website. */
    async function ready() {
      const a = await subscribed();
      const first = a.workspaces[0]!.id;
      const store = (await a.browser.put(path(first), FACTS).expect(200)).body.data;
      await give(a.accountId, first, true).expect(200);
      await writePolicies(t.prisma, store.id as string);
      return { a, first, storeId: store.id as string };
    }

    it("is refused while a policy is not written in the store's default language, and only then", async () => {
      const a = await subscribed();
      const first = a.workspaces[0]!.id;
      const store = (await a.browser.put(path(first), FACTS).expect(200)).body.data;
      await give(a.accountId, first, true).expect(200);
      // Everything else is in place: the policies are the last thing asked for.
      expect((await read(a.browser, first)).publish).toEqual({ allowed: false, refusal: "policies_missing" });
      expect((await publish(a.browser, first).expect(403)).body.errorCode).toBe("policies_missing");

      // The store's default language is Arabic: English alone is not enough, and three of four are not.
      const site = (changes: object) => a.browser.patch(path(first, "/site"), { template: "essential", version: 1, changes }).expect(200);
      await site(Object.fromEntries(Object.entries(WRITTEN_POLICIES).map(([key, text]) => [`site.policies.${key}`, { en: (text as { en: string }).en, ar: "" }])));
      expect((await read(a.browser, first)).publish.refusal).toBe("policies_missing");
      await site(Object.fromEntries(Object.entries(WRITTEN_POLICIES).filter(([key]) => key !== "terms").map(([key, text]) => [`site.policies.${key}`, text])));
      expect((await publish(a.browser, first).expect(403)).body.errorCode).toBe("policies_missing");
      await site({ "site.policies.terms": WRITTEN_POLICIES.terms });
      expect((await read(a.browser, first)).publish).toEqual({ allowed: true, refusal: null });
      expect((await publish(a.browser, first).expect(200)).body.data.state).toBe("published");

      // A published store stays public when a policy is emptied; it could not be published again like that.
      await site({ "site.policies.terms": { en: "", ar: "" } });
      expect((await read(a.browser, first)).state).toBe("published");
      expect((await host("test-store-1").expect(200)).body.data.kind).toBe("store");
      expect(store.id).toBeDefined();
    });

    it("tells the stores app the store's languages, the default first, and when they change", async () => {
      const { a, first, storeId } = await ready();
      await publish(a.browser, first).expect(200);
      expect((await host("test-store-1").expect(200)).body.data).toMatchObject({ language: "ar", languages: ["ar", "en"] });
      const asStore = () => t.http().get("/v1/storefront/store").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId);
      expect((await asStore().expect(200)).body.data).toEqual({ id: storeId, slug: "test-store-1", language: "ar", languages: ["ar", "en"], host: null });

      // The default language changes on a published store: allowed, and the answer follows at once.
      await a.browser.put(path(first), { ...FACTS, defaultLanguage: "en" }).expect(200);
      expect((await host("test-store-1").expect(200)).body.data).toMatchObject({ kind: "store", language: "en", languages: ["en", "ar"] });
      await a.browser.put(path(first), { ...FACTS, languages: ["en"], defaultLanguage: "en" }).expect(200);
      expect((await asStore().expect(200)).body.data.languages).toEqual(["en"]);
    });

    it("an owner publishes: public at once on its address; unpublishing takes it back to a draft; both audited", async () => {
      const { a, first, storeId } = await ready();
      const member = await fx.member(a.accountId, [first]);
      expect((await publish(member.browser, first).expect(403)).body.errorCode).toBe("forbidden");
      await host("test-store-1").expect(404);

      expect((await publish(a.browser, first).expect(200)).body.data).toMatchObject({ state: "published", publish: { allowed: true, refusal: null } });
      expect((await host("test-store-1").expect(200)).body.data).toEqual({ kind: "store", id: storeId, slug: "test-store-1", movedTo: null, host: null, language: "ar", languages: ["ar", "en"] });
      // Its pictures' public copies are the worker's to make (sites/pictures.md): asked for with the publish.
      const pictures = t.app.get<Queue>(getQueueToken(SYNC_PICTURES_QUEUE), { strict: false });
      expect((await pictures.getJobs(["waiting", "delayed", "prioritized"])).map((job) => job.data.storeId)).toContain(storeId);
      const [published] = await t.prisma.auditEvent.findMany({ where: { action: "store.published" } });
      expect(published).toMatchObject({ actorType: "user", actorId: a.owner.id, targetType: "store", targetId: storeId, after: { published: true, workspaceId: first, accountId: a.accountId, slug: "test-store-1" } });
      // Publishing a published store changes nothing and records nothing.
      await publish(a.browser, first).expect(200);
      expect(await t.prisma.auditEvent.count({ where: { action: "store.published" } })).toBe(1);

      expect((await unpublish(member.browser, first).expect(403)).body.errorCode).toBe("forbidden");
      expect((await unpublish(a.browser, first).expect(200)).body.data).toMatchObject({ state: "draft", slug: "test-store-1" });
      expect((await host("test-store-1").expect(404)).body.errorCode).toBe("store_not_found");
      await unpublish(a.browser, first).expect(200);
      expect(await t.prisma.auditEvent.count({ where: { action: "store.unpublished" } })).toBe(1);
    });

    /** docs/features/sites/seo.md, "The brief's link" */
    it("makes the store's address where the brief sends people, whatever was there; the link follows the store while it is still its address", async () => {
      const { a, first } = await ready();
      // The business section as the brief's own routes save it (workspace-brief.int-spec.ts), with a link the person typed.
      const business = { name: null, offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" };
      const typed = async (link: string) => {
        const now = t.clock.now();
        await t.prisma.workspaceBrief.upsert({ where: { workspaceId: first }, create: { workspaceId: first, business: { ...business, sendTo: link }, createdAt: now, updatedAt: now }, update: { business: { ...business, sendTo: link } } });
      };
      const section = async () => (await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId: first } })).business as { sendTo: string | null };
      const sendTo = async () => (await section()).sendTo;
      await typed("https://shop.example.test/typed");

      // Published: the store's address, over the link the person typed.
      await publish(a.browser, first).expect(200);
      expect(await sendTo()).toBe("https://test-store-1.stores.test");
      // A new address is followed.
      await a.browser.put(path(first), { ...FACTS, slug: "test-store-moved" }).expect(200);
      expect(await sendTo()).toBe("https://test-store-moved.stores.test");
      // Back to a draft: campaigns no longer send people to an address that leads nowhere.
      await unpublish(a.browser, first).expect(200);
      expect(await sendTo()).toBeNull();

      // A link typed after publishing is the person's: neither a new address nor unpublishing touches it.
      await publish(a.browser, first).expect(200);
      expect(await sendTo()).toBe("https://test-store-moved.stores.test");
      await typed("https://shop.example.test/typed-since");
      await a.browser.put(path(first), { ...FACTS, slug: "test-store-again" }).expect(200);
      await unpublish(a.browser, first).expect(200);
      expect(await sendTo()).toBe("https://shop.example.test/typed-since");
      // The rest of the section is as it was written.
      expect(await section()).toMatchObject({ offer: "Handmade leather bags", customersIn: "Cairo" });
      expect((await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId: first } })).updatedById).toBe(a.owner.id);
    });

    it("publishes a store whose brief has no business section yet, and writes none for it", async () => {
      const { a, first } = await ready();
      expect((await publish(a.browser, first).expect(200)).body.data.state).toBe("published");
      expect(await t.prisma.workspaceBrief.findUnique({ where: { workspaceId: first } })).toBeNull();
    });

    it("is refused with the first thing in the way, and never reached from another account", async () => {
      const free = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const lone = free.workspaces[0]!.id;
      expect((await publish(free.browser, lone).expect(409)).body.errorCode).toBe("store_not_set_up");
      await free.browser.put(path(lone), { ...FACTS, slug: "test-store-9" }).expect(200);
      expect((await publish(free.browser, lone).expect(403)).body.errorCode).toBe("plan_required");

      const a = await subscribed();
      const first = a.workspaces[0]!.id;
      await a.browser.put(path(first), FACTS).expect(200);
      expect((await publish(a.browser, first).expect(403)).body.errorCode).toBe("website_not_paid");
      await publish(free.browser, first).expect(404);
      expect(await t.prisma.store.count({ where: { publishedAt: { not: null } } })).toBe(0);
    });

    it("is closed until staff open it: the storefront flag off refuses every publish and takes every store off its address", async () => {
      const { a, first, storeId } = await ready();
      await t.setFlag("storefront", false);
      expect((await read(a.browser, first)).publish).toEqual({ allowed: false, refusal: "publishing_closed" });
      expect((await publish(a.browser, first).expect(403)).body.errorCode).toBe("publishing_closed");

      await t.setFlag("storefront", true);
      await publish(a.browser, first).expect(200);
      // The kill switch: published stores answer "unavailable", and come back when it is on again.
      await t.setFlag("storefront", false);
      expect((await host("test-store-1").expect(200)).body.data).toEqual({ kind: "unavailable", id: storeId, slug: null, movedTo: null, host: null, language: null, languages: [] });
      expect((await read(a.browser, first)).state).toBe("unavailable");
      // Taking a store down is never closed.
      await unpublish(a.browser, first).expect(200);
      await host("test-store-1").expect(404);
    });

    it("what its address leads to follows the workspace with no request from the merchant", async () => {
      const { a, first, storeId } = await ready();
      await publish(a.browser, first).expect(200);
      const leads = async () => (await host("test-store-1")).body.data?.kind ?? null;
      expect(await leads()).toBe("store");
      await give(a.accountId, first, false, "Taken back").expect(200);
      expect((await host("test-store-1").expect(200)).body.data).toEqual({ kind: "unavailable", id: storeId, slug: null, movedTo: null, host: null, language: null, languages: [] });
      await give(a.accountId, first, true).expect(200);
      expect(await leads()).toBe("store");
      await t.prisma.workspace.update({ where: { id: first }, data: { lockedAt: t.clock.now() } });
      expect(await leads()).toBe("unavailable");
      await t.prisma.workspace.update({ where: { id: first }, data: { lockedAt: null } });
      // A suspended store's address leads nowhere.
      await t.prisma.store.update({ where: { id: storeId }, data: { suspendedAt: t.clock.now() } });
      expect(await leads()).toBeNull();
    });

    it("an address it gave up sends visitors to the new one while it is held and the store is public", async () => {
      const { a, first, storeId } = await ready();
      await publish(a.browser, first).expect(200);
      await a.browser.put(path(first), { ...FACTS, slug: "test-store-2" }).expect(200);
      expect(await t.prisma.storeSlugHold.findUniqueOrThrow({ where: { slug: "test-store-1" } })).toMatchObject({ storeId });
      expect((await host("test-store-1").expect(200)).body.data).toEqual({ kind: "moved", id: null, slug: null, movedTo: "test-store-2", host: null, language: null, languages: [] });
      expect((await host("test-store-2").expect(200)).body.data).toMatchObject({ kind: "store" });

      // Not public: the old address leads nowhere, and never to an "unavailable" page.
      await unpublish(a.browser, first).expect(200);
      await host("test-store-1").expect(404);
      await publish(a.browser, first).expect(200);
      await give(a.accountId, first, false, "Taken back").expect(200);
      await host("test-store-1").expect(404);
      await give(a.accountId, first, true).expect(200);
      await host("test-store-1").expect(200);
      // The hold over: nobody is sent on.
      await t.prisma.storeSlugHold.update({ where: { slug: "test-store-1" }, data: { heldUntil: new Date(t.clock.now().getTime() - DAY) } });
      await host("test-store-1").expect(404);
    });

    it("a deleted workspace's address is held like one given up", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1", "Test Business 2"]);
      const b = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const second = a.workspaces[1]!.id;
      await a.browser.put(path(second), FACTS).expect(200);
      await a.browser.delete(`/v1/workspaces/${second}`).expect(204);

      const hold = await t.prisma.storeSlugHold.findUniqueOrThrow({ where: { slug: "test-store-1" } });
      expect(hold).toMatchObject({ accountId: a.accountId, storeId: null });
      expect(Math.round((hold.heldUntil.getTime() - hold.releasedAt.getTime()) / DAY)).toBe(90);
      expect(await check(b.browser, b.workspaces[0]!.id, "test-store-1")).toMatchObject({ available: false, problem: "taken" });
      expect(await check(a.browser, a.workspaces[0]!.id, "test-store-1")).toMatchObject({ available: true });
      await host("test-store-1").expect(404);
    });
  });

  describe("the preview link", () => {
    const KEY = "test-storefront-internal-key-current-not-real";
    const link = async (browser: Browser, workspaceId: string) => (await browser.get(path(workspaceId, "/preview")).expect(200)).body.data.url as string;
    const behind = (url: string) => t.http().get(`/v1/storefront/stores/by-preview-token/${url.split("/").pop()!}`).set("x-orvistra-internal-key", KEY);

    it("is one link per store, the same for everyone in the workspace, and leads to the draft", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const workspaceId = a.workspaces[0]!.id;
      // Nothing to show before the store has an address.
      expect((await a.browser.get(path(workspaceId, "/preview")).expect(409)).body.errorCode).toBe("store_not_set_up");
      await a.browser.put(path(workspaceId), FACTS).expect(200);
      const store = await read(a.browser, workspaceId);

      const url = await link(a.browser, workspaceId);
      expect(url).toMatch(/^https:\/\/preview\.stores\.test\/[A-Za-z0-9_-]{43}$/);
      const member = await fx.member(a.accountId, [workspaceId]);
      expect(await link(member.browser, workspaceId)).toBe(url);
      expect(await link(a.browser, workspaceId)).toBe(url);
      // A store that was never published is found by its link, and not by its host.
      expect((await behind(url).expect(200)).body.data).toEqual({ id: store.id, slug: "test-store-1", language: "ar", languages: ["ar", "en"], host: null });
      await t.http().get("/v1/storefront/stores/by-slug/test-store-1").set("x-orvistra-internal-key", KEY).expect(404);
    });

    it("works with no plan and in a locked workspace, where nothing else changes", async () => {
      const a = await subscribed();
      const first = a.workspaces[0]!.id;
      await a.browser.put(path(first), FACTS).expect(200);
      await t.prisma.workspace.update({ where: { id: first }, data: { lockedAt: t.clock.now() } });
      const url = await link(a.browser, first);
      await behind(url).expect(200);
      // Resetting is a change: a locked workspace refuses it.
      expect((await a.browser.delete(path(first, "/preview")).expect(403)).body.errorCode).toBe("workspace_locked");
      await behind(url).expect(200);
    });

    it("is reset by the owner or an admin: the old link stops at once and a new one is made", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const workspaceId = a.workspaces[0]!.id;
      await a.browser.put(path(workspaceId), FACTS).expect(200);
      const member = await fx.member(a.accountId, [workspaceId]);
      const url = await link(member.browser, workspaceId);

      expect((await member.browser.delete(path(workspaceId, "/preview")).expect(403)).body.errorCode).toBe("forbidden");
      await behind(url).expect(200);
      await a.browser.delete(path(workspaceId, "/preview")).expect(204);
      expect((await behind(url).expect(404)).body.errorCode).toBe("store_not_found");
      // Resetting again changes nothing.
      await a.browser.delete(path(workspaceId, "/preview")).expect(204);

      const next = await link(a.browser, workspaceId);
      expect(next).not.toBe(url);
      await behind(next).expect(200);
    });

    it("is closed with the flag off, and never given to another account", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const other = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const workspaceId = a.workspaces[0]!.id;
      await a.browser.put(path(workspaceId), FACTS).expect(200);
      expect((await other.browser.get(path(workspaceId, "/preview"))).status).toBeGreaterThanOrEqual(403);
      expect((await other.browser.delete(path(workspaceId, "/preview"))).status).toBeGreaterThanOrEqual(403);
      expect(await t.prisma.store.count({ where: { previewToken: { not: null } } })).toBe(0);
      await t.setFlag("sites", false);
      expect((await a.browser.get(path(workspaceId, "/preview")).expect(403)).body.errorCode).toBe("sites_closed");
      expect((await a.browser.delete(path(workspaceId, "/preview")).expect(403)).body.errorCode).toBe("sites_closed");
    });

    it("the lookup needs the internal key, asks nothing for a text that is no token, and is limited per visitor", async () => {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      await a.browser.put(path(a.workspaces[0]!.id), FACTS).expect(200);
      const url = await link(a.browser, a.workspaces[0]!.id);
      const token = url.split("/").pop()!;
      await t.http().get(`/v1/storefront/stores/by-preview-token/${token}`).expect(401);
      await a.browser.get(`/v1/storefront/stores/by-preview-token/${token}`).expect(401);
      for (const text of ["test-store-1", "a".repeat(42), `${token}x`, "a".repeat(43)]) {
        expect((await t.http().get(`/v1/storefront/stores/by-preview-token/${text}`).set("x-orvistra-internal-key", KEY).expect(404)).body.errorCode).toBe("store_not_found");
      }
      // One visitor guessing tokens runs into the limit; another is not held back.
      let limited = 0;
      for (let i = 0; i < 400 && limited === 0; i++) {
        const res = await behind(url).set("x-orvistra-shopper-ip", "203.0.113.7");
        if (res.status === 429) limited = i;
      }
      expect(limited).toBeGreaterThan(0);
      await behind(url).set("x-orvistra-shopper-ip", "203.0.113.8").expect(200);
    });
  });

  describe("staff", () => {
    it("need the admin role, a reason, and a workspace of that account", async () => {
      const a = await subscribed();
      const other = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const first = a.workspaces[0]!.id;
      expect((await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${first}`, { given: true, reason: "x" }).expect(400)).body.errorCode).toBe("validation_failed");
      await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${first}`, { reason: "No value given" }).expect(400);
      await give(a.accountId, other.workspaces[0]!.id, true).expect(404);
      await give(other.accountId, first, true).expect(404);

      await t.createStaff({ username: "test-editor-1", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      expect((await editor.get(`/v1/admin/customer-accounts/${a.accountId}/websites`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await editor.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${first}`, { given: true, reason: "Not allowed to" }).expect(403)).body.errorCode).toBe("forbidden");
      expect(await t.prisma.workspace.count({ where: { websiteGivenAt: { not: null } } })).toBe(0);
      // A customer's session opens none of it.
      await a.browser.get(`/v1/admin/customer-accounts/${a.accountId}/websites`).expect(401);
    });
  });
});
