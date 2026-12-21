import { randomUUID } from "node:crypto";
import type { SimulatedStoreDomains } from "@/infra/providers/store-domains/adapters/simulated-store-domains.adapter";
import { STORE_DOMAINS } from "@/infra/providers/store-domains/store-domains.port";
import { MAX_REMOVAL_ATTEMPTS, OwnDomains } from "@/modules/core/sites/domain/own-domains";
import { StoreAddresses } from "@/modules/core/sites/sites.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const KEY = "test-storefront-internal-key-current-not-real";
const LIMITS = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 3 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };

/** docs/features/sites/own-domains.md */
describe("Stores at their merchants' own domains (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;
  let dns: SimulatedStoreDomains;
  let domains: OwnDomains;

  beforeAll(async () => {
    t = await createTestApp();
    dns = t.app.get<SimulatedStoreDomains>(STORE_DOMAINS);
    domains = t.app.get(OwnDomains);
  });
  beforeEach(async () => {
    await t.reset();
    await t.prisma.storeDomainRemoval.deleteMany();
    dns.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront", "own_domains"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const path = (workspaceId: string, rest = "") => `/v1/workspaces/${workspaceId}/store${rest}`;
  const internal = (rest: string) => t.http().get(`/v1/storefront${rest}`).set("x-orvistra-internal-key", KEY);
  const bySlug = (slug: string) => internal(`/stores/by-slug/${slug}`);
  const byHost = (hostname: string) => internal(`/stores/by-host/${hostname}`);
  const later = async (ms: number) => {
    t.clock.advance(ms);
    await domains.sweep();
  };
  const templates = async () => (await t.emails()).map((email) => email.template);

  /** A subscribed account with a published store in each of its workspaces. */
  async function live(email: string, slugs: string[], includesOwnDomain = true) {
    const a = await fx.account(email, slugs.map((_, index) => `Test Business ${String(index + 1)}`));
    const now = t.clock.now();
    const pkg = await t.prisma.package.create({
      data: {
        key: `test-${randomUUID().slice(0, 8)}`,
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: now,
        publishedAt: now,
        versions: { create: { version: 1, name: { en: "Test Starter", ar: "باقة الاختبار" }, description: { en: "A test package.", ar: "باقة اختبار." }, limits: LIMITS, includesOwnDomain, createdAt: now, prices: { create: [{ period: "month_1", amount: 34900, currency: "EGP" }] } } },
      },
    });
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: randomUUID() }).expect(201);
    const stores = [];
    for (const [index, slug] of slugs.entries()) {
      const workspaceId = a.workspaces[index]!.id;
      const store = (await a.browser.put(path(workspaceId), { slug, languages: ["en"], defaultLanguage: "en" }).expect(200)).body.data;
      await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${workspaceId}`, { given: true, reason: "Testing a store before launch" }).expect(200);
      await writePolicies(t.prisma, store.id as string);
      await a.browser.post(path(workspaceId, "/publish"), {}).expect(200);
      stores.push({ workspaceId, storeId: store.id as string, slug });
    }
    return { ...a, stores, first: stores[0]! };
  }
  const connect = (a: { browser: Browser }, workspaceId: string, hostname: string) => a.browser.put(path(workspaceId, "/domain"), { hostname });

  it("takes a bare domain for its www, shows both records, and goes live when they are found", async () => {
    const a = await live("owner-1@example.test", ["test-store-1"]);
    const { workspaceId, storeId } = a.first;
    dns.willProve("_orvistra.example.com", false);
    dns.willBe("www.example.com", "waiting");

    const asked = (await connect(a, workspaceId, "https://Example.com/").expect(200)).body.data;
    expect(asked).toMatchObject({ open: true, included: true, domain: { hostname: "www.example.com", status: "unproved", problem: "proof_missing", inUse: false, forwardFrom: "example.com" } });
    expect(asked.domain.records).toEqual([
      { purpose: "proof", type: "TXT", name: "_orvistra.example.com", host: "_orvistra", value: expect.stringMatching(/^orvistra-verify=[0-9a-f]{32}$/), found: false },
      { purpose: "route", type: "CNAME", name: "www.example.com", host: "www", value: dns.target, found: false },
    ]);
    // Nothing costs money, and no visitor is sent anywhere, before it is proved.
    expect(dns.calls.map((call) => call.operation)).toEqual(["store_domains.proof"]);
    await byHost("www.example.com").expect(404);

    dns.willProve("_orvistra.example.com", true);
    await later(2 * MINUTE);
    expect((await a.browser.get(path(workspaceId, "/domain")).expect(200)).body.data.domain).toMatchObject({ status: "connecting", problem: "not_pointing" });
    // Proved and not there yet: whoever arrives by it is sent to the store's other address.
    expect((await byHost("www.example.com").expect(200)).body.data).toMatchObject({ kind: "store", slug: "test-store-1", host: null });

    dns.willBe("www.example.com", "securing");
    await later(2 * MINUTE);
    expect((await a.browser.get(path(workspaceId, "/domain"))).body.data.domain).toMatchObject({ status: "connecting", problem: "securing", records: [{ found: true }, { found: true }] });

    dns.willBe("www.example.com", "live");
    t.clock.advance(MINUTE);
    expect((await a.browser.post(path(workspaceId, "/domain/check"), {}).expect(200)).body.data.domain).toMatchObject({ status: "live", problem: null, inUse: true });
    const found = { kind: "store", id: storeId, slug: "test-store-1", host: "www.example.com", language: "en" };
    expect((await bySlug("test-store-1").expect(200)).body.data).toMatchObject(found);
    expect((await byHost("WWW.example.com").expect(200)).body.data).toMatchObject(found);
    expect((await a.browser.get(path(workspaceId))).body.data).toMatchObject({ ownHost: "www.example.com", host: expect.stringContaining("test-store-1.") });
    expect((await internal("/store").set("x-orvistra-store-id", storeId).expect(200)).body.data.host).toBe("www.example.com");
    expect(await t.app.get(StoreAddresses).urlOf({ id: storeId, workspaceId, slug: "test-store-1" })).toMatch(/^https?:\/\/www\.example\.com/);
    expect((await templates()).filter((template) => template.startsWith("store_domain"))).toEqual(["store_domain_live"]);
    expect(await t.prisma.auditEvent.count({ where: { action: "store.domain_added", targetId: storeId } })).toBe(1);

    // An old address of the store leads straight to its domain.
    await a.browser.put(path(workspaceId), { slug: "test-store-2", languages: ["en"], defaultLanguage: "en" }).expect(200);
    expect((await bySlug("test-store-1").expect(200)).body.data).toMatchObject({ kind: "moved", movedTo: "test-store-2", host: "www.example.com" });
  });

  it("belongs to the store that proved it, and one nobody proved keeps nobody out", async () => {
    const a = await live("owner-1@example.test", ["test-store-1"]);
    const b = await live("owner-2@example.test", ["test-store-2"]);
    dns.willProve("_orvistra.example.com", false);
    await connect(a, a.first.workspaceId, "www.example.com").expect(200);
    await connect(b, b.first.workspaceId, "www.example.com").expect(200);
    const values = await t.prisma.storeDomain.findMany({ select: { proofToken: true } });
    expect(new Set(values.map((row) => row.proofToken)).size).toBe(2);

    dns.willProve("_orvistra.example.com", true);
    t.clock.advance(MINUTE);
    expect((await b.browser.post(path(b.first.workspaceId, "/domain/check"), {}).expect(200)).body.data.domain.status).toBe("live");
    // The first to ask is told someone else proved it, and a new ask is refused.
    expect((await a.browser.post(path(a.first.workspaceId, "/domain/check"), {}).expect(200)).body.data.domain).toMatchObject({ status: "unproved", problem: "taken" });
    await a.browser.delete(path(a.first.workspaceId, "/domain")).expect(200);
    expect((await connect(a, a.first.workspaceId, "example.com").expect(409)).body.errorCode).toBe("own_domain_taken");
    // Letting go of what was never proved touches nothing of the store that did.
    expect(await t.prisma.storeDomainRemoval.count()).toBe(0);
    expect((await byHost("www.example.com")).body.data.slug).toBe("test-store-2");

    // Staff step in: with a reason, audited, and the domain is free again.
    await admin.post(`/v1/admin/stores/${b.first.storeId}/domain/remove`, { reason: "x" }).expect(400);
    expect((await admin.post(`/v1/admin/stores/${b.first.storeId}/domain/remove`, { reason: "The domain is another merchant's" }).expect(200)).body.data.domain).toBeNull();
    expect((await connect(a, a.first.workspaceId, "example.com").expect(200)).body.data.domain.status).toBe("live");
    // The removal still queued for that name does not take the new store down.
    dns.calls.length = 0;
    await domains.sweep();
    expect(dns.calls).toEqual([]);
    expect(await t.prisma.storeDomainRemoval.count()).toBe(0);
  });

  it("proves a domain once for an account's stores", async () => {
    const a = await live("owner-1@example.test", ["test-store-1", "test-store-2"]);
    const [one, two] = a.stores;
    const first = (await connect(a, one!.workspaceId, "one.example.com").expect(200)).body.data.domain;
    const second = (await connect(a, two!.workspaceId, "two.example.com").expect(200)).body.data.domain;
    expect(second.records[0]).toEqual(first.records[0]);
    expect((await byHost("one.example.com")).body.data.slug).toBe("test-store-1");
    expect((await byHost("two.example.com")).body.data.slug).toBe("test-store-2");
  });

  it("refuses what cannot be connected, and who may not", async () => {
    const a = await live("owner-1@example.test", ["test-store-1"]);
    const { workspaceId } = a.first;
    for (const [hostname, rule] of [["shop", "invalid"], ["10.0.0.1", "invalid"], ["shop.com.eg/", null], ["", null]] as const) {
      if (rule) expect((await connect(a, workspaceId, hostname).expect(400)).body.details).toEqual([{ field: "hostname", rule }]);
    }
    await connect(a, workspaceId, "").expect(400);
    await a.browser.post(path(workspaceId, "/domain/check"), {}).expect(404);
    await t.setFlag("own_domains", false);
    expect((await connect(a, workspaceId, "www.example.com").expect(403)).body.errorCode).toBe("own_domains_closed");
    expect((await a.browser.get(path(workspaceId, "/domain")).expect(200)).body.data).toMatchObject({ open: false, included: true, domain: null });

    await t.setFlag("own_domains", true);
    const plain = await live("owner-2@example.test", ["test-store-2"], false);
    expect((await connect(plain, plain.first.workspaceId, "www.example.com").expect(403)).body.errorCode).toBe("own_domain_not_in_plan");
    // Another account's workspace is not there at all.
    await connect(plain, workspaceId, "www.example.com").expect(404);
    await byHost("www.example.com").expect(404);
    await t.http().get("/v1/storefront/stores/by-host/www.example.com").expect(401);
  });

  it("keeps the domain and sends its visitors to the store's other address while the plan leaves it out", async () => {
    const a = await live("owner-1@example.test", ["test-store-1"]);
    await connect(a, a.first.workspaceId, "www.example.com").expect(200);
    const included = (value: boolean) => t.prisma.subscriptionPeriod.updateMany({ data: { includesOwnDomain: value } });
    await included(false);
    expect((await byHost("www.example.com").expect(200)).body.data).toMatchObject({ kind: "store", host: null });
    expect((await bySlug("test-store-1").expect(200)).body.data).toMatchObject({ kind: "store", host: null });
    expect((await a.browser.get(path(a.first.workspaceId, "/domain"))).body.data).toMatchObject({ included: false, domain: { status: "live", inUse: false } });
    await included(true);
    expect((await bySlug("test-store-1")).body.data.host).toBe("www.example.com");
  });

  it("brings the store back to its other address when the domain stops leading to it, after a second look", async () => {
    const a = await live("owner-1@example.test", ["test-store-1"]);
    const { workspaceId } = a.first;
    await connect(a, workspaceId, "www.example.com").expect(200);
    dns.willBe("www.example.com", "waiting");
    await later(30 * MINUTE);
    // One failed look changes nothing for visitors.
    expect((await bySlug("test-store-1")).body.data.host).toBe("www.example.com");
    dns.willBe("www.example.com", "live");
    await later(2 * MINUTE);
    dns.willBe("www.example.com", null);
    await later(30 * MINUTE);
    expect((await bySlug("test-store-1")).body.data.host).toBe("www.example.com");
    await later(2 * MINUTE);
    expect((await bySlug("test-store-1")).body.data.host).toBeNull();
    expect(await templates()).toContain("store_domain_lost");

    // It is given its days again, then stopped, taken off the service, and one press starts it over.
    dns.willBe("www.example.com", "waiting");
    await later(7 * DAY + MINUTE);
    await a.browser.signInCustomer("owner-1@example.test");
    expect((await a.browser.get(path(workspaceId, "/domain"))).body.data.domain).toMatchObject({ status: "stopped", problem: "not_pointing", waitsUntil: null });
    expect(dns.calls.filter((call) => call.operation === "store_domains.remove")).toEqual([{ operation: "store_domains.remove", hostname: "www.example.com" }]);
    expect(await templates()).toContain("store_domain_stopped");
    dns.willBe("www.example.com", "live");
    expect((await a.browser.post(path(workspaceId, "/domain/check"), {}).expect(200)).body.data.domain.status).toBe("live");
  });

  it("changes nothing when DNS or the service is away", async () => {
    const a = await live("owner-1@example.test", ["test-store-1"]);
    const { workspaceId } = a.first;
    // Asking for it still answers the records; only a person's own check says it could not look.
    expect((await connect(a, workspaceId, "www.away-1.com").expect(200)).body.data.domain.status).toBe("unproved");
    expect((await a.browser.post(path(workspaceId, "/domain/check"), {}).expect(503)).body.errorCode).toBe("own_domain_check_failed");
    expect((await connect(a, workspaceId, "www.refused-1.com").expect(200)).body.data.domain).toMatchObject({ status: "stopped", problem: "refused" });
  });

  it("forgets one nobody proved, and takes a deleted store's off the service", async () => {
    const a = await live("owner-1@example.test", ["test-store-1", "test-store-2"]);
    const [one, two] = a.stores;
    await connect(a, one!.workspaceId, "www.unproved-1.com").expect(200);
    await connect(a, two!.workspaceId, "www.example.com").expect(200);
    await later(7 * DAY + MINUTE);
    await a.browser.signInCustomer("owner-1@example.test");
    expect((await a.browser.get(path(one!.workspaceId, "/domain"))).body.data.domain).toBeNull();
    expect(await t.prisma.storeDomainRemoval.count()).toBe(0);

    dns.calls.length = 0;
    await t.prisma.workspace.delete({ where: { id: two!.workspaceId } });
    await byHost("www.example.com").expect(404);
    await domains.sweep();
    expect(dns.calls).toEqual([{ operation: "store_domains.remove", hostname: "www.example.com" }]);
    expect(await t.prisma.storeDomainRemoval.count()).toBe(0);
  });

  it("keeps a removal that fails for the next round and shows staff the stuck ones", async () => {
    await t.prisma.storeDomainRemoval.createMany({ data: [{ hostname: "www.away-1.com" }, { hostname: "www.away-2.com", attempts: MAX_REMOVAL_ATTEMPTS }] });
    await domains.sweep();
    expect(await t.prisma.storeDomainRemoval.findFirst({ where: { hostname: "www.away-1.com" } })).toMatchObject({ attempts: 1, lastError: "provider_unreachable" });
    expect((await admin.get("/v1/admin/stores/domain-numbers").expect(200)).body.data).toEqual({ offered: true, live: 0, connecting: 0, unproved: 0, stopped: 0, removalsWaiting: 1, removalsStuck: 1 });
  });

  it("lets staff connect one for a merchant, and finds a store by it; a member only looks", async () => {
    const a = await live("owner-1@example.test", ["test-store-1"]);
    const { storeId, workspaceId } = a.first;
    await admin.put(`/v1/admin/stores/${storeId}/domain`, { hostname: "www.example.com" }).expect(400);
    expect((await admin.put(`/v1/admin/stores/${storeId}/domain`, { hostname: "www.example.com", reason: "Asked by email" }).expect(200)).body.data.domain.status).toBe("live");
    expect((await admin.get("/v1/admin/stores?q=www.example").expect(200)).body.data.items).toMatchObject([{ id: storeId, ownDomain: { hostname: "www.example.com", status: "live" } }]);
    expect((await admin.get(`/v1/admin/stores/${storeId}/domain`).expect(200)).body.data.domain.inUse).toBe(true);
    expect(await t.prisma.auditEvent.findFirst({ where: { action: "store.domain_added", targetId: storeId } })).toMatchObject({ actorType: "staff" });

    const { browser: member } = await fx.member(a.accountId, [workspaceId]);
    expect((await member.get(path(workspaceId, "/domain")).expect(200)).body.data.domain.hostname).toBe("www.example.com");
    await member.put(path(workspaceId, "/domain"), { hostname: "www.example.org" }).expect(403);
    await member.delete(path(workspaceId, "/domain")).expect(403);
  });

  it("keeps the brief's link on the store's address as it moves", async () => {
    const a = await live("owner-1@example.test", ["test-store-1"]);
    const { workspaceId } = a.first;
    const platform = t.app.get(StoreAddresses).platformUrl("test-store-1");
    await t.prisma.workspaceBrief.upsert({ where: { workspaceId }, create: { workspaceId, business: { sendTo: platform }, createdAt: t.clock.now(), updatedAt: t.clock.now() }, update: { business: { sendTo: platform } } });
    const link = async () => ((await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId } })).business as { sendTo: string }).sendTo;
    await connect(a, workspaceId, "www.example.com").expect(200);
    expect(await link()).toMatch(/^https?:\/\/www\.example\.com/);
    await a.browser.delete(path(workspaceId, "/domain")).expect(200);
    expect(await link()).toBe(platform);
  });
});
