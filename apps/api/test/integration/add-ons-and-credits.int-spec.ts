import { SimulatedPaymentsProvider } from "@/infra/providers/payments/adapters/simulated-payments.adapter";
import { PAYMENT_SLOTS, type PaymentSlots } from "@/infra/providers/payments/payment-provider.port";
import { Credits } from "@/modules/core/entitlements/entitlements.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const DAY = 24 * 60 * 60 * 1000;
const limit = (max: number | null) => (max === null ? { unlimited: true } : { unlimited: false, max });
const STARTER = { users: limit(3), workspaces: limit(1), aiCredits: limit(500), storageMb: limit(1024) };
const PRICES = { users: { egypt: 9_900, global: 300 }, aiCredits: { egypt: 4_900, global: 200 } };
const addOns = (accountId: string) => `/v1/accounts/${accountId}/add-ons`;
let keys = 0;
const key = () => `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`;

/** docs/features/billing/add-ons-and-credits.md */
describe("Add-ons and AI credits (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let egypt: SimulatedPaymentsProvider;
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
    egypt = t.app.get<PaymentSlots>(PAYMENT_SLOTS).forSlot("egypt") as SimulatedPaymentsProvider;
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    egypt.reset();
    await t.setFlag("customer_subscriptions", true);
    await t.setFlag("add_ons", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  async function setPrices(body: Record<string, unknown> = {}, status = 200) {
    const state = (await admin.get("/v1/admin/add-on-prices").expect(200)).body.data;
    return admin.put("/v1/admin/add-on-prices", { revision: state.setting?.revision ?? 0, prices: PRICES, creditPackSize: 500, ...body }).expect(status);
  }

  /** An active package straight into the database, with its limits and rollover. */
  async function activePackage(limits: object = STARTER, rollover: { enabled: boolean; cap: number | null } = { enabled: false, cap: null }) {
    return t.prisma.package.create({
      data: {
        key: "starter",
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: t.clock.now(),
        publishedAt: t.clock.now(),
        versions: {
          create: {
            version: 1,
            name: { en: "Test Starter", ar: "باقة الاختبار" },
            description: { en: "A test package.", ar: "باقة اختبار." },
            limits,
            rolloverEnabled: rollover.enabled,
            rolloverCap: rollover.cap,
            createdAt: t.clock.now(),
            prices: { create: [{ region: "egypt", period: "month_1", amount: 34_900, currency: "EGP" }] },
          },
        },
      },
    });
  }

  /** An account with one workspace, subscribed to the package. */
  async function subscribed(limits: object = STARTER, rollover?: { enabled: boolean; cap: number | null }) {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const pkg = await activePackage(limits, rollover);
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: key() }).expect(201);
    return a;
  }

  const buy = (browser: Browser, accountId: string, feature: string, quantity: number, purchaseKey = key()) => browser.post(addOns(accountId), { feature, quantity, purchaseKey });
  const usage = async (browser: Browser, accountId: string) => (await browser.get(`/v1/accounts/${accountId}/usage`).expect(200)).body.data;
  const credits = () => t.app.get(Credits);
  const balance = (accountId: string) => t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } });
  /** An action that uses all it holds. */
  const spendAll = async (accountId: string, amount: number) => credits().settle(await credits().hold(accountId, amount, "test"), { credits: amount, detail: {} });
  const templates = async () => (await t.emails()).map((e) => e.template);

  describe("add-ons", () => {
    it("the owner buys room for two more people at the region's price: it counts at once, for good", async () => {
      await setPrices();
      const a = await subscribed();
      const offers = (await a.browser.get(addOns(a.accountId)).expect(200)).body.data;
      expect(offers).toMatchObject({ region: "egypt", open: true, simulated: true, bought: [] });
      expect(offers.offers).toContainEqual({ feature: "users", unitPrice: 9_900, currency: "EGP", packSize: null, unavailable: null });
      // An extra workspace is a renewing line now (renewing-lines.md), not an add-on.
      expect(offers.offers.map((o: { feature: string }) => o.feature)).toEqual(["users", "aiCredits"]);

      const purchaseKey = key();
      const bought = (await buy(a.browser, a.accountId, "users", 2, purchaseKey).expect(201)).body.data;
      expect(bought).toMatchObject({ status: "succeeded", addOn: { feature: "users", quantity: 2, removedAt: null }, checkoutUrl: null });
      expect(egypt.calls.at(-1)).toMatchObject({ operation: "checkout", amount: 19_800 });
      // The same key again answers the same purchase.
      expect((await buy(a.browser, a.accountId, "users", 2, purchaseKey).expect(201)).body.data.paymentId).toBe(bought.paymentId);
      expect(await t.prisma.payment.count({ where: { purpose: "add_on" } })).toBe(1);

      const row = (await usage(a.browser, a.accountId)).features.find((f: { feature: string }) => f.feature === "users");
      expect(row).toMatchObject({ limit: { unlimited: false, max: 5 }, used: 1, addOns: 2 });
      // auth_me carries the same usage, so the app knows the limits from the start.
      const me = (await a.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts[0].usage.features).toContainEqual(row);
      expect(me.accounts[0].usage.credits).toMatchObject({ allowance: 500, monthly: 500 });
      // Workspaces are not bought this way: the plan's one is still the limit.
      expect((await a.browser.post(`/v1/accounts/${a.accountId}/workspaces`, { name: "Second" }).expect(403)).body.errorCode).toBe("limit_reached");

      const [payment] = (await a.browser.get(`/v1/accounts/${a.accountId}/payments`).expect(200)).body.data.filter((p: { addOn: unknown }) => p.addOn);
      expect(payment).toMatchObject({ amount: 19_800, addOn: { feature: "users", quantity: 2, credits: null }, packageName: null, lines: [] });
      expect(await templates()).toContain("add_on_bought");
    });

    it("is refused while the flag is off, without a price, on an unlimited feature, without a plan, and for members", async () => {
      const a = await subscribed({ ...STARTER, users: limit(null) });
      await t.setFlag("add_ons", false);
      expect((await buy(a.browser, a.accountId, "aiCredits", 1).expect(403)).body.errorCode).toBe("add_ons_closed");
      await t.setFlag("add_ons", true);
      expect((await buy(a.browser, a.accountId, "aiCredits", 1).expect(409)).body.errorCode).toBe("add_on_unavailable");
      await setPrices();
      expect((await buy(a.browser, a.accountId, "users", 1).expect(409)).body.errorCode).toBe("add_on_unavailable");
      await buy(a.browser, a.accountId, "aiCredits", 0).expect(400);
      await buy(a.browser, a.accountId, "aiCredits", 101).expect(400);
      // A workspace is no longer sold once and for good.
      await buy(a.browser, a.accountId, "workspaces", 1).expect(400);

      const workspaceId = (await t.prisma.workspace.findFirstOrThrow({ where: { accountId: a.accountId } })).id;
      const m = await fx.member(a.accountId, [workspaceId]);
      await buy(m.browser, a.accountId, "aiCredits", 1).expect(403);
      // Members see the list, read-only.
      await m.browser.get(addOns(a.accountId)).expect(200);

      const none = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const list = (await none.browser.get(addOns(none.accountId)).expect(200)).body.data;
      expect(list.offers.map((o: { unavailable: string }) => o.unavailable)).toEqual(["no_plan", "no_plan"]);
      expect((await buy(none.browser, none.accountId, "aiCredits", 1).expect(409)).body.errorCode).toBe("add_on_unavailable");
      expect(await t.prisma.payment.count({ where: { purpose: "add_on" } })).toBe(0);
    });

    it("a failed payment adds nothing", async () => {
      await setPrices();
      const a = await subscribed();
      egypt.willAnswer("fail");
      expect((await buy(a.browser, a.accountId, "users", 1).expect(402)).body.errorCode).toBe("payment_failed");
      expect(await t.prisma.accountAddOn.count()).toBe(0);
      expect(await t.prisma.payment.findFirst({ where: { purpose: "add_on" } })).toMatchObject({ status: "failed" });
    });

    it("a refund removes the add-on: the limit goes back, nothing is deleted", async () => {
      await setPrices();
      const a = await subscribed();
      const { paymentId } = (await buy(a.browser, a.accountId, "users", 1).expect(201)).body.data;
      const asked = (await a.browser.post(`/v1/accounts/${a.accountId}/payments/${paymentId}/refund-request`, { reason: "Bought by mistake." }).expect(201)).body.data;
      await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: 9_900 }).expect(200);

      expect(await t.prisma.accountAddOn.findFirstOrThrow()).toMatchObject({ removedAt: expect.any(Date) });
      const row = (await usage(a.browser, a.accountId)).features.find((f: { feature: string }) => f.feature === "users");
      expect(row).toMatchObject({ limit: { max: 3 }, used: 1, addOns: 0 });
      // The subscription is untouched by an add-on's refund.
      expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ status: "active" });
    });
  });

  describe("AI credits", () => {
    it("the first payment sets the monthly balance to the plan's allowance, reset on that day each month", async () => {
      const a = await subscribed();
      const start = t.clock.now();
      expect(await balance(a.accountId)).toMatchObject({ allowance: 500, monthly: 500, packs: 0 });
      const { credits: view } = await usage(a.browser, a.accountId);
      expect(view).toEqual({ unlimited: false, allowance: 500, monthly: 500, packs: 0, nextResetAt: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, start.getUTCDate(), start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds())).toISOString() });
      expect(await t.prisma.creditEntry.findFirstOrThrow()).toMatchObject({ kind: "monthly_reset", monthlyDelta: 500, monthlyAfter: 500, detail: { why: "started", plan: "subscription", allowance: 500, carried: 0 } });
    });

    it("a hold takes the monthly balance first, then packs; settling keeps what was used and gives the rest back, packs first; at 0 new work is refused", async () => {
      await setPrices({ creditPackSize: 2 });
      const a = await subscribed({ ...STARTER, aiCredits: limit(1) });
      await buy(a.browser, a.accountId, "aiCredits", 1).expect(201);
      expect(await balance(a.accountId)).toMatchObject({ monthly: 1, packs: 2 });

      const hold = await credits().hold(a.accountId, 3, "test");
      expect(hold).toMatchObject({ amount: 3, fromPacks: 2 });
      expect(await balance(a.accountId)).toMatchObject({ monthly: 0, packs: 0 });
      await expect(credits().hold(a.accountId, 1, "test")).rejects.toMatchObject({ errorCode: "credits_exhausted" });
      await credits().settle(hold, { credits: 2, detail: { costMicroUsd: 1500, inputTokens: 10 } });
      expect(await balance(a.accountId)).toMatchObject({ monthly: 0, packs: 1 });

      const kinds = (await t.prisma.creditEntry.findMany({ orderBy: { at: "asc" } })).map((e) => [e.kind, e.monthlyDelta, e.packsDelta]);
      expect(kinds).toEqual([
        ["monthly_reset", 1, 0],
        ["pack_bought", 0, 2],
        ["held", -1, -2],
        ["settled", 0, 1],
      ]);
      expect((await t.prisma.creditEntry.findFirstOrThrow({ where: { kind: "settled" } })).detail).toEqual({ action: "test", holdId: hold.entryId, held: 3, credits: 2, costMicroUsd: 1500, inputTokens: 10 });
    });

    it("a real cost above the hold is charged, and a failed action gives everything back", async () => {
      const a = await subscribed();
      const hold = await credits().hold(a.accountId, 10, "test");
      await credits().settle(hold, { credits: 50, detail: {} });
      expect(await balance(a.accountId)).toMatchObject({ monthly: 450 });
      const failed = await credits().hold(a.accountId, 10, "test");
      await credits().settle(failed, { credits: 0, detail: { failed: true } });
      expect(await balance(a.accountId)).toMatchObject({ monthly: 450 });
    });

    it("unlimited records the use and takes nothing", async () => {
      const b = await subscribed({ ...STARTER, aiCredits: limit(null) });
      await spendAll(b.accountId, 5);
      expect(await t.prisma.creditEntry.findFirstOrThrow({ where: { kind: "held" } })).toMatchObject({ monthlyDelta: 0, packsDelta: 0 });
      expect(await t.prisma.creditEntry.findFirstOrThrow({ where: { kind: "settled" } })).toMatchObject({ monthlyDelta: 0, packsDelta: 0, detail: { held: 0, credits: 0 } });
      expect((await usage(b.browser, b.accountId)).credits).toMatchObject({ unlimited: true, allowance: null, monthly: 0 });
    });

    it("the monthly reset sets the allowance again, carries what rollover allows, and never touches packs", async () => {
      await setPrices({ creditPackSize: 100 });
      const a = await subscribed(STARTER, { enabled: true, cap: 50 });
      await buy(a.browser, a.accountId, "aiCredits", 1).expect(201);
      await spendAll(a.accountId, 420);
      expect(await balance(a.accountId)).toMatchObject({ monthly: 80, packs: 100 });

      t.clock.advance(31 * DAY);
      expect(await credits().runResets()).toMatchObject({ reset: 1, failed: 0 });
      expect(await balance(a.accountId)).toMatchObject({ monthly: 550, packs: 100 });
      expect(await t.prisma.creditEntry.findFirstOrThrow({ where: { kind: "monthly_reset", detail: { path: ["why"], equals: "monthly" } } })).toMatchObject({ detail: { allowance: 500, carried: 50 } });
      // Run again: nothing is due.
      expect(await credits().runResets()).toMatchObject({ reset: 0 });
    });

    it("with no plan the monthly balance goes to 0 and stops resetting; packs stay and are still spent", async () => {
      await setPrices({ creditPackSize: 100 });
      const a = await subscribed();
      await buy(a.browser, a.accountId, "aiCredits", 1).expect(201);
      const paid = await usage(a.browser, a.accountId);
      await t.prisma.subscription.updateMany({ data: { status: "canceled", canceledAt: t.clock.now(), endReason: "canceled_by_owner" } });
      // People and workspaces keep what the last paid period stated; the plan's credits and storage go.
      const ended = await usage(a.browser, a.accountId);
      const limits = (seen: { features: { feature: string; limit: unknown }[] }) => Object.fromEntries(seen.features.map((f) => [f.feature, f.limit]));
      expect(ended.plan).toBe("none");
      expect(limits(ended)).toEqual({ ...limits(paid), aiCredits: { unlimited: false, max: 0 }, storageMb: { unlimited: false, max: 0 } });
      t.clock.advance(31 * DAY);
      await credits().runResets();
      expect(await balance(a.accountId)).toMatchObject({ monthly: 0, packs: 100, nextResetAt: null });
      expect(await credits().hold(a.accountId, 40, "test")).toMatchObject({ amount: 40, fromPacks: 40 });
      await expect(credits().hold(a.accountId, 61, "test")).rejects.toMatchObject({ errorCode: "plan_required" });
      expect(await balance(a.accountId)).toMatchObject({ monthly: 0, packs: 60, nextResetAt: null });
    });

    it("accounts from before part D get a balance from the job", async () => {
      const a = await subscribed();
      await t.prisma.creditEntry.deleteMany();
      await t.prisma.creditBalance.deleteMany();
      expect(await credits().runResets()).toMatchObject({ adopted: 1 });
      expect(await balance(a.accountId)).toMatchObject({ monthly: 500, allowance: 500 });
    });

    it("a refunded pack takes back what is left of it", async () => {
      await setPrices({ creditPackSize: 100 });
      const a = await subscribed({ ...STARTER, aiCredits: limit(0) });
      const { paymentId } = (await buy(a.browser, a.accountId, "aiCredits", 1).expect(201)).body.data;
      await spendAll(a.accountId, 30);
      const asked = (await a.browser.post(`/v1/accounts/${a.accountId}/payments/${paymentId}/refund-request`, { reason: "Not needed." }).expect(201)).body.data;
      await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: 4_900 }).expect(200);
      expect(await balance(a.accountId)).toMatchObject({ packs: 0 });
      expect(await t.prisma.creditEntry.findFirstOrThrow({ where: { kind: "pack_removed" } })).toMatchObject({ packsDelta: -70, detail: { bought: 100, taken: 70 } });
    });
  });

  describe("staff", () => {
    it("set the add-on prices, audited; a priced pack needs its size; a stale revision conflicts", async () => {
      await t.createStaff({ username: "test-editor-1", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/add-on-prices").expect(403);

      expect((await admin.get("/v1/admin/add-on-prices").expect(200)).body.data.setting).toBeNull();
      expect((await setPrices({ creditPackSize: null }, 400)).body.details).toEqual([{ field: "creditPackSize", rule: "required" }]);
      await setPrices();
      expect((await admin.put("/v1/admin/add-on-prices", { revision: 0, prices: PRICES, creditPackSize: 500 }).expect(409)).body.errorCode).toBe("conflict");
      await setPrices({ prices: { ...PRICES, users: { egypt: 12_000, global: null } } });
      const audit = await t.prisma.auditEvent.findMany({ where: { action: "add_on_prices.updated" }, orderBy: { occurredAt: "asc" } });
      expect(audit).toHaveLength(2);
      expect(audit[1]).toMatchObject({ before: { "prices.users.egypt": 9_900, "prices.users.global": 300 }, after: { "prices.users.egypt": 12_000, "prices.users.global": null } });
    });

    it("set the renewing lines' monthly prices beside them, audited; left out, they stay as they are", async () => {
      await setPrices();
      const unset = (await admin.get("/v1/admin/add-on-prices").expect(200)).body.data.setting;
      expect(unset.linePrices).toEqual({ workspaces: { egypt: null, global: null }, websites: { egypt: null, global: null } });

      const linePrices = { workspaces: { egypt: 19_900, global: 500 }, websites: { egypt: 29_900, global: null } };
      const saved = (await admin.put("/v1/admin/add-on-prices", { revision: unset.revision, prices: PRICES, creditPackSize: 500, linePrices }).expect(200)).body.data.setting;
      expect(saved.linePrices).toEqual(linePrices);
      // The test clock stands still, so the two saves' events share a time: pick this save's by what it changed.
      const audits = await t.prisma.auditEvent.findMany({ where: { action: "add_on_prices.updated" } });
      expect(audits).toHaveLength(2);
      const audit = audits.find((event) => (event.after as Record<string, unknown>)["linePrices.workspaces.egypt"] === 19_900);
      expect(audit).toMatchObject({ before: { "linePrices.workspaces.egypt": null, "linePrices.websites.egypt": null }, after: { "linePrices.workspaces.egypt": 19_900, "linePrices.workspaces.global": 500, "linePrices.websites.egypt": 29_900 } });

      // A save that does not send them (an older page) keeps them.
      const kept = (await admin.put("/v1/admin/add-on-prices", { revision: saved.revision, prices: PRICES, creditPackSize: 600 }).expect(200)).body.data.setting;
      expect(kept.linePrices).toEqual(linePrices);
      expect((await admin.put("/v1/admin/add-on-prices", { revision: kept.revision, prices: PRICES, creditPackSize: 600, linePrices: { ...linePrices, websites: { egypt: 0, global: null } } }).expect(400)).body.errorCode).toBe("validation_failed");
    });

    it("see sales, totals per currency, an account's add-ons, balances and ledger", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId, "users", 2).expect(201);
      const state = (await admin.get("/v1/admin/add-on-prices").expect(200)).body.data;
      expect(state.sales).toEqual([{ feature: "users", region: "egypt", purchases: 1, quantity: 2 }]);
      expect(state.totals).toEqual([{ currency: "EGP", amount: 19_800 }]);

      const limits = (await admin.get(`/v1/admin/customer-accounts/${a.accountId}/limits`).expect(200)).body.data;
      expect(limits.addOns).toEqual([expect.objectContaining({ feature: "users", quantity: 2, removedAt: null })]);
      expect(limits.usage.credits).toMatchObject({ allowance: 500, monthly: 500 });
      const ledger = (await admin.get(`/v1/admin/customer-accounts/${a.accountId}/credit-ledger`).expect(200)).body.data;
      expect(ledger).toMatchObject({ items: [{ kind: "monthly_reset", monthlyAfter: 500 }], nextCursor: null });
      await admin.get(`/v1/admin/customer-accounts/${a.accountId}/credit-ledger?before=x`).expect(400);
    });
  });
});
