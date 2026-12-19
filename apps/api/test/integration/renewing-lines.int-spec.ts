import { SimulatedPaymentsProvider } from "@/infra/providers/payments/adapters/simulated-payments.adapter";
import { PAYMENT_SLOTS, type PaymentSlots } from "@/infra/providers/payments/payment-provider.port";
import { Subscriptions } from "@/modules/core/billing/billing.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
type Account = { browser: Browser; accountId: string; owner: { email: string } };
const DAY = 24 * 60 * 60 * 1000;
const limit = (max: number | null) => (max === null ? { unlimited: true } : { unlimited: false, max });
const STARTER = { users: limit(3), workspaces: limit(1), aiCredits: limit(500), storageMb: limit(1024) };
const ADD_ON_PRICES = { users: { egypt: 9_900, global: 300 }, aiCredits: { egypt: 4_900, global: 200 } };
const LINE_PRICES = { workspaces: { egypt: 19_900, global: 500 }, websites: { egypt: null, global: null } };
const lines = (accountId: string) => `/v1/accounts/${accountId}/lines`;
let keys = 0;
const key = () => `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`;

/** docs/features/billing/renewing-lines.md */
describe("Renewing lines (integration)", () => {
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
    await t.setFlag("sites", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  async function setPrices(linePrices: object = LINE_PRICES) {
    const state = (await admin.get("/v1/admin/add-on-prices").expect(200)).body.data;
    await admin.put("/v1/admin/add-on-prices", { revision: state.setting?.revision ?? 0, prices: ADD_ON_PRICES, creditPackSize: 500, linePrices }).expect(200);
  }

  /** An active package straight into the database, with its first version in the same write. */
  async function activePackage(limits: object = STARTER, key = "starter", amount = 34_900) {
    return t.prisma.package.create({
      data: {
        key,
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
            createdAt: t.clock.now(),
            prices: { create: [{ region: "egypt", period: "month_1", amount, currency: "EGP" }] },
          },
        },
      },
    });
  }

  /** An account with one workspace, subscribed for a month to a package that covers one. */
  async function subscribed(limits: object = STARTER, workspaceNames = ["Test Business 1"]): Promise<Account> {
    const a = await fx.account("owner-1@example.test", workspaceNames);
    const pkg = await activePackage(limits);
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: key() }).expect(201);
    return a;
  }

  /** Moves the clock, then signs the owner in again: a session does not outlive the jump. */
  async function later(a: Account, days: number) {
    t.clock.advance(days * DAY);
    await a.browser.signInCustomer(a.owner.email);
  }

  /** The days left of the paid period and the share of it they cost, worked out from the stored period. */
  async function expectedCharge(monthlyPrice: number) {
    const period = await t.prisma.subscriptionPeriod.findFirstOrThrow({ orderBy: { number: "desc" } });
    const ofDays = Math.round((period.endsAt.getTime() - period.startsAt.getTime()) / DAY);
    const days = Math.ceil((period.endsAt.getTime() - t.clock.now().getTime()) / DAY);
    return { amount: Math.ceil((monthlyPrice * days) / ofDays), days, ofDays, endsAt: period.endsAt };
  }

  const buy = (browser: Browser, accountId: string, feature = "workspaces", purchaseKey = key()) => browser.post(lines(accountId), { feature, purchaseKey });
  const list = async (browser: Browser, accountId: string) => (await browser.get(lines(accountId)).expect(200)).body.data;
  const usage = async (browser: Browser, accountId: string) => (await browser.get(`/v1/accounts/${accountId}/usage`).expect(200)).body.data;
  const workspacesRow = async (a: Account) => (await usage(a.browser, a.accountId)).features.find((f: { feature: string }) => f.feature === "workspaces");
  /** A second later than the last one: the test clock stands still, and "the oldest stay" needs an order. */
  const addWorkspace = (a: Account, name: string) => {
    t.clock.advance(1000);
    return a.browser.post(`/v1/accounts/${a.accountId}/workspaces`, { name });
  };
  const templates = async () => (await t.emails()).map((e) => e.template);
  const renewals = () => t.app.get(Subscriptions).runRenewals();
  /** Moves past the period's end, runs the renewal job, and signs the owner in again. */
  async function renew(a: Account) {
    const sub = await t.prisma.subscription.findFirstOrThrow({ where: { accountId: a.accountId } });
    t.clock.advance(sub.periodEndsAt!.getTime() - t.clock.now().getTime() + 60 * 1000);
    const summary = await renewals();
    await a.browser.signInCustomer(a.owner.email);
    return summary;
  }
  const workspaceNamed = (name: string) => t.prisma.workspace.findFirstOrThrow({ where: { name } });
  const setList = (a: Account, body: object) => a.browser.put(`/v1/accounts/${a.accountId}/renewal-list`, body);
  const website = (browser: Browser, accountId: string, workspaceId: string, on: boolean) => browser.put(`/v1/accounts/${accountId}/workspaces/${workspaceId}/website`, { on });
  const unlock = (a: Account, workspaceId: string) => a.browser.post(`/v1/accounts/${a.accountId}/workspaces/${workspaceId}/unlock`);
  const lastRenewal = () => t.prisma.payment.findFirstOrThrow({ where: { purpose: "renewal" }, orderBy: { createdAt: "desc" }, include: { lines: true } });

  describe("buying a slot", () => {
    it("the owner buys room for one more workspace, charged for the days left; a workspace then uses it by name", async () => {
      await setPrices();
      const a = await subscribed();
      await later(a, 10);
      const charge = await expectedCharge(19_900);
      expect(charge.days).toBeLessThan(charge.ofDays);

      const before = await list(a.browser, a.accountId);
      expect(before).toMatchObject({ region: "egypt", open: true, simulated: true, covered: { workspaces: 1, websites: 0 }, slots: [] });
      expect(before.offers).toEqual([
        { feature: "workspaces", monthlyPrice: 19_900, currency: "EGP", charge: { amount: charge.amount, days: charge.days, ofDays: charge.ofDays }, paidUntil: charge.endsAt.toISOString(), unavailable: null },
        { feature: "websites", monthlyPrice: null, currency: "EGP", charge: null, paidUntil: null, unavailable: "not_sold" },
      ]);

      const purchaseKey = key();
      const bought = (await buy(a.browser, a.accountId, "workspaces", purchaseKey).expect(201)).body.data;
      expect(bought).toMatchObject({ status: "succeeded", checkoutUrl: null, slot: { feature: "workspaces", monthlyPrice: 19_900, currency: "EGP", paidUntil: charge.endsAt.toISOString(), renews: true, usedBy: null } });
      expect(egypt.calls.at(-1)).toMatchObject({ operation: "checkout", amount: charge.amount });
      // The same key again answers the same purchase, and charges nothing more.
      expect((await buy(a.browser, a.accountId, "workspaces", purchaseKey).expect(201)).body.data.paymentId).toBe(bought.paymentId);
      expect(await t.prisma.payment.count({ where: { purpose: "line" } })).toBe(1);
      expect(await t.prisma.subscriptionLine.count()).toBe(1);

      // The slot is free until a workspace uses it; the next one created does, at no charge.
      expect(await workspacesRow(a)).toMatchObject({ limit: { unlimited: false, max: 2 }, used: 1, addOns: 1 });
      expect((await list(a.browser, a.accountId)).slots).toEqual([expect.objectContaining({ id: bought.slot.id, usedBy: null })]);
      await addWorkspace(a, "Second shop").expect(201);
      const after = await list(a.browser, a.accountId);
      expect(after.covered).toEqual({ workspaces: 1, websites: 0 });
      expect(after.slots).toEqual([expect.objectContaining({ id: bought.slot.id, usedBy: "Second shop" })]);
      expect((await addWorkspace(a, "Third shop").expect(403)).body.errorCode).toBe("limit_reached");
      expect(await t.prisma.payment.count({ where: { purpose: "line" } })).toBe(1);

      // The payment says what it charged, line by line; the plan's own payment has no lines.
      const payments = (await a.browser.get(`/v1/accounts/${a.accountId}/payments`).expect(200)).body.data;
      const payment = payments.find((p: { id: string }) => p.id === bought.paymentId);
      expect(payment).toMatchObject({ amount: charge.amount, packageName: null, addOn: null, period: null, lines: [{ feature: "workspaces", amount: charge.amount, monthlyPrice: 19_900, days: charge.days, workspaceName: null }] });
      expect(payments.find((p: { id: string }) => p.id !== bought.paymentId)).toMatchObject({ amount: 34_900, lines: [] });
      // The subscription and its period are as they were: a line never starts a period.
      expect(await t.prisma.subscriptionPeriod.count()).toBe(1);
      expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ status: "active", periodEndsAt: charge.endsAt });

      const mail = (await t.emails()).find((e) => e.template === "line_bought");
      expect(mail?.params).toMatchObject({ feature: "workspaces", days: charge.days, endsOn: charge.endsAt.toISOString(), amount: charge.amount, currency: "EGP", test: true });
    });

    it("charges the whole period on its first day, and one day on its last", async () => {
      await setPrices();
      const a = await subscribed();
      const first = (await list(a.browser, a.accountId)).offers[0].charge;
      expect(first).toEqual({ amount: 19_900, days: first.ofDays, ofDays: first.ofDays });

      const period = await t.prisma.subscriptionPeriod.findFirstOrThrow();
      t.clock.advance(period.endsAt.getTime() - t.clock.now().getTime() - 60 * 60 * 1000);
      await a.browser.signInCustomer(a.owner.email);
      const last = (await list(a.browser, a.accountId)).offers[0].charge;
      expect(last).toEqual({ amount: Math.ceil(19_900 / first.ofDays), days: 1, ofDays: first.ofDays });
    });

    it("sells a website slot the same way once it has a price", async () => {
      await setPrices({ ...LINE_PRICES, websites: { egypt: 29_900, global: null } });
      const a = await subscribed();
      const bought = (await buy(a.browser, a.accountId, "websites").expect(201)).body.data;
      expect(bought.slot).toMatchObject({ feature: "websites", monthlyPrice: 29_900, usedBy: null });
      // It adds no room for workspaces.
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 1 }, addOns: 0 });
      expect((await list(a.browser, a.accountId)).slots).toEqual([expect.objectContaining({ feature: "websites", usedBy: null })]);
    });

    it("a failed payment adds nothing", async () => {
      await setPrices();
      const a = await subscribed();
      egypt.willAnswer("fail");
      expect((await buy(a.browser, a.accountId).expect(402)).body.errorCode).toBe("payment_failed");
      expect(await t.prisma.subscriptionLine.count()).toBe(0);
      expect(await t.prisma.payment.findFirst({ where: { purpose: "line" } })).toMatchObject({ status: "failed" });
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 1 }, addOns: 0 });
      expect(await templates()).not.toContain("line_bought");
    });
  });

  describe("who may buy, and when", () => {
    it("is refused while the flag is off, without a price, for members, and for a feature that is not a line", async () => {
      const a = await subscribed();
      await t.setFlag("add_ons", false);
      expect((await buy(a.browser, a.accountId).expect(403)).body.errorCode).toBe("add_ons_closed");
      expect((await list(a.browser, a.accountId)).open).toBe(false);
      await t.setFlag("add_ons", true);
      expect((await buy(a.browser, a.accountId).expect(409)).body.errorCode).toBe("line_unavailable");
      await setPrices();
      await buy(a.browser, a.accountId, "users").expect(400);
      await a.browser.post(lines(a.accountId), { feature: "workspaces", purchaseKey: "not-a-key" }).expect(400);

      const workspaceId = (await t.prisma.workspace.findFirstOrThrow({ where: { accountId: a.accountId } })).id;
      const m = await fx.member(a.accountId, [workspaceId]);
      await buy(m.browser, a.accountId).expect(403);
      // Members see the list, read-only.
      await m.browser.get(lines(a.accountId)).expect(200);
      expect(await t.prisma.payment.count({ where: { purpose: "line" } })).toBe(0);
    });

    it("is sold only on a healthy subscription: not without one, not while it is set to end, not while a renewal is failing", async () => {
      await setPrices();
      const none = await fx.account("owner-2@example.test", ["Test Business 9"]);
      expect((await list(none.browser, none.accountId)).offers[0]).toMatchObject({ unavailable: "no_subscription", charge: null });
      expect((await buy(none.browser, none.accountId).expect(409)).body.errorCode).toBe("line_unavailable");

      const a = await subscribed();
      await a.browser.post(`/v1/accounts/${a.accountId}/subscription/cancel`).expect(200);
      expect((await list(a.browser, a.accountId)).offers[0]).toMatchObject({ unavailable: "ending", charge: null });
      expect((await buy(a.browser, a.accountId).expect(409)).body.errorCode).toBe("line_unavailable");
      await a.browser.post(`/v1/accounts/${a.accountId}/subscription/resume`).expect(200);
      expect((await list(a.browser, a.accountId)).offers[0]).toMatchObject({ unavailable: null });

      egypt.willAnswer("fail");
      await later(a, 31);
      await t.app.get(Subscriptions).runRenewals();
      expect(await t.prisma.subscription.findFirstOrThrow({ where: { accountId: a.accountId } })).toMatchObject({ status: "past_due" });
      expect((await list(a.browser, a.accountId)).offers[0]).toMatchObject({ unavailable: "past_due", charge: null });
      expect((await buy(a.browser, a.accountId).expect(409)).body.errorCode).toBe("line_unavailable");
      expect(await t.prisma.payment.count({ where: { purpose: "line" } })).toBe(0);
    });

    it("has nothing to sell a plan with no bound on workspaces", async () => {
      await setPrices();
      const a = await subscribed({ ...STARTER, workspaces: limit(null) });
      const state = await list(a.browser, a.accountId);
      expect(state.covered.workspaces).toBeNull();
      expect(state.offers[0]).toMatchObject({ unavailable: "unlimited", charge: null });
      expect((await buy(a.browser, a.accountId).expect(409)).body.errorCode).toBe("line_unavailable");
    });
  });

  describe("ending a slot", () => {
    it("a refund of the line's payment ends its slot and leaves the plan; nothing is deleted", async () => {
      await setPrices();
      const a = await subscribed();
      const { paymentId } = (await buy(a.browser, a.accountId).expect(201)).body.data;
      await addWorkspace(a, "Second shop").expect(201);
      const asked = (await a.browser.post(`/v1/accounts/${a.accountId}/payments/${paymentId}/refund-request`, { reason: "Bought by mistake." }).expect(201)).body.data;
      await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: 19_900 }).expect(200);

      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: expect.any(Date), renews: false });
      expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ status: "active" });
      // The workspace the slot made room for is locked, not deleted, and holds no place.
      expect(await t.prisma.workspace.count({ where: { accountId: a.accountId } })).toBe(2);
      expect(await workspaceNamed("Second shop")).toMatchObject({ lockedAt: expect.any(Date) });
      expect(await workspaceNamed("Test Business 1")).toMatchObject({ lockedAt: null });
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 1 }, used: 1, addOns: 0 });
      const after = await list(a.browser, a.accountId);
      expect(after.slots).toEqual([]);
      expect(after.locked).toEqual([expect.objectContaining({ name: "Second shop" })]);
      expect((await addWorkspace(a, "Third shop").expect(403)).body.errorCode).toBe("limit_reached");
    });

    it("a slot ends with its subscription", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      const first = await t.prisma.payment.findFirstOrThrow({ where: { purpose: "subscription_start" } });
      const asked = (await a.browser.post(`/v1/accounts/${a.accountId}/payments/${first.id}/refund-request`, { reason: "We stopped using it." }).expect(201)).body.data;
      await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: 34_900 }).expect(200);

      expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ status: "canceled" });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: expect.any(Date) });
      expect((await list(a.browser, a.accountId)).slots).toEqual([]);
    });
  });

  describe("the renewal", () => {
    it("charges the plan and every kept slot in one payment, each slot by its workspace's name", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      await addWorkspace(a, "Second shop").expect(201);

      const { renewal } = await list(a.browser, a.accountId);
      expect(renewal).toMatchObject({
        period: "month_1",
        planAmount: 34_900,
        currency: "EGP",
        total: 54_800,
        lines: [{ feature: "workspaces", amount: 19_900, monthlyPrice: 19_900, days: null, workspaceName: "Second shop" }],
        slots: { workspaces: { now: 1, free: 0, renewing: 1, freeRenewing: 0 }, websites: { now: 0, free: 0, renewing: 0, freeRenewing: 0 } },
      });
      expect(renewal.workspaces).toEqual([expect.objectContaining({ name: "Test Business 1", keep: true, stays: true }), expect.objectContaining({ name: "Second shop", keep: true, stays: true })]);
      const sub = await t.prisma.subscription.findFirstOrThrow();
      expect(renewal.renewsAt).toBe(sub.periodEndsAt!.toISOString());

      expect(await renew(a)).toMatchObject({ renewed: 1, failed: 0 });
      const payment = await lastRenewal();
      expect(payment).toMatchObject({ status: "succeeded", amount: 54_800 });
      expect(egypt.calls.at(-1)).toMatchObject({ amount: 54_800 });
      expect(await t.prisma.payment.count({ where: { purpose: "renewal" } })).toBe(1);
      const shown = (await a.browser.get(`/v1/accounts/${a.accountId}/payments/${payment.id}`).expect(200)).body.data;
      expect(shown.lines).toEqual([
        { feature: null, amount: 34_900, monthlyPrice: null, days: null, workspaceName: null },
        { feature: "workspaces", amount: 19_900, monthlyPrice: 19_900, days: null, workspaceName: "Second shop" },
      ]);

      // The slot goes on to the new period's end; the period keeps the plan's own price.
      const renewed = await t.prisma.subscription.findFirstOrThrow();
      expect(renewed.periodEndsAt!.getTime()).toBeGreaterThan(sub.periodEndsAt!.getTime());
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: null, renews: true, paidUntil: renewed.periodEndsAt });
      expect(await t.prisma.subscriptionPeriod.findFirstOrThrow({ where: { number: 2 } })).toMatchObject({ amount: 34_900 });
      expect(await t.prisma.workspace.count({ where: { accountId: a.accountId, lockedAt: null } })).toBe(2);
      expect(await templates()).toContain("payment_received");
    });

    it("a workspace the owner lets go is not charged and is locked; unlocking it needs a free place", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      await addWorkspace(a, "Second shop").expect(201);
      const second = await workspaceNamed("Second shop");

      const listed = (await setList(a, { workspaces: [{ workspaceId: second.id, keep: false, keepWebsite: true }] }).expect(200)).body.data;
      expect(listed.renewal).toMatchObject({ total: 34_900, lines: [], slots: { workspaces: { now: 1, renewing: 0 } } });
      expect(listed.renewal.workspaces).toEqual([expect.objectContaining({ name: "Test Business 1", stays: true }), expect.objectContaining({ name: "Second shop", keep: false, stays: false })]);
      // Nothing changes until the renewal.
      expect(await workspaceNamed("Second shop")).toMatchObject({ lockedAt: null });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ renews: false, endedAt: null });
      // Staff watch the numbers: a slot paid for and set to stop, nothing locked yet.
      const numbers = async () => (await admin.get("/v1/admin/add-on-prices").expect(200)).body.data.lines;
      expect(await numbers()).toEqual({ workspaces: { paid: 1, stopping: 1 }, websites: { paid: 0, stopping: 0 }, lockedWorkspaces: 0 });

      await renew(a);
      // The month that passed ended the staff session.
      await admin.signIn("test-admin-1");
      expect(await numbers()).toEqual({ workspaces: { paid: 0, stopping: 0 }, websites: { paid: 0, stopping: 0 }, lockedWorkspaces: 1 });
      const payment = await lastRenewal();
      expect(payment).toMatchObject({ status: "succeeded", amount: 34_900, lines: [] });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: expect.any(Date) });
      expect(await workspaceNamed("Second shop")).toMatchObject({ lockedAt: expect.any(Date), keepAtRenewal: true });
      expect(await workspaceNamed("Test Business 1")).toMatchObject({ lockedAt: null });
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 1 }, used: 1, addOns: 0 });
      const after = await list(a.browser, a.accountId);
      expect(after.locked).toEqual([{ id: second.id, name: "Second shop", lockedAt: expect.any(String) }]);
      expect(after.renewal.workspaces.map((w: { name: string }) => w.name)).toEqual(["Test Business 1"]);

      // No free place: unlocking is refused. A slot bought makes one.
      expect((await unlock(a, second.id).expect(403)).body.errorCode).toBe("limit_reached");
      await buy(a.browser, a.accountId).expect(201);
      const unlocked = (await unlock(a, second.id).expect(200)).body.data;
      expect(unlocked.locked).toEqual([]);
      expect(unlocked.slots).toEqual([expect.objectContaining({ feature: "workspaces", usedBy: "Second shop" })]);
      // Unlocking one that is not locked changes nothing.
      await unlock(a, second.id).expect(200);
    });

    it("keeps the workspace the owner ticked, not the oldest, when only one place is left", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      await addWorkspace(a, "Second shop").expect(201);
      const first = await workspaceNamed("Test Business 1");
      const listed = (await setList(a, { workspaces: [{ workspaceId: first.id, keep: false, keepWebsite: true }] }).expect(200)).body.data;
      expect(listed.renewal).toMatchObject({ total: 34_900, lines: [] });

      await renew(a);
      expect((await lastRenewal()).amount).toBe(34_900);
      expect(await workspaceNamed("Test Business 1")).toMatchObject({ lockedAt: expect.any(Date) });
      expect(await workspaceNamed("Second shop")).toMatchObject({ lockedAt: null });
    });

    it("renews a free slot at the price in force then, until the owner stops it", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      expect((await list(a.browser, a.accountId)).renewal).toMatchObject({ total: 54_800, lines: [{ feature: "workspaces", workspaceName: null }], slots: { workspaces: { now: 1, free: 1, renewing: 1, freeRenewing: 1 } } });

      // Staff change the price: a running slot keeps its own until the renewal takes the new one.
      await setPrices({ ...LINE_PRICES, workspaces: { egypt: 25_000, global: 500 } });
      const state = await list(a.browser, a.accountId);
      expect(state.slots[0]).toMatchObject({ monthlyPrice: 19_900 });
      expect(state.renewal).toMatchObject({ total: 59_900, lines: [{ monthlyPrice: 25_000, amount: 25_000 }] });
      await renew(a);
      expect(await lastRenewal()).toMatchObject({ amount: 59_900 });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ monthlyPrice: 25_000, endedAt: null });

      const stopped = (await setList(a, { workspaces: [], freeSlots: { workspaces: 0, websites: 0 } }).expect(200)).body.data;
      expect(stopped.renewal).toMatchObject({ total: 34_900, lines: [], slots: { workspaces: { now: 1, free: 1, renewing: 0, freeRenewing: 0 } } });
      await renew(a);
      expect(await lastRenewal()).toMatchObject({ amount: 34_900, lines: [] });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: expect.any(Date) });
    });

    it("a slot with no price left in the region does not renew, and what it made room for is locked", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      await addWorkspace(a, "Second shop").expect(201);
      await setPrices({ ...LINE_PRICES, workspaces: { egypt: null, global: 500 } });
      expect((await list(a.browser, a.accountId)).renewal).toMatchObject({ total: 34_900, lines: [] });
      await renew(a);
      expect(await lastRenewal()).toMatchObject({ amount: 34_900 });
      expect(await workspaceNamed("Second shop")).toMatchObject({ lockedAt: expect.any(Date) });
    });

    it("a bigger package at renewal drops the slot it makes unnecessary", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      await addWorkspace(a, "Second shop").expect(201);
      const team = await activePackage({ ...STARTER, workspaces: limit(2) }, "team", 69_900);
      await a.browser.put(`/v1/accounts/${a.accountId}/subscription/scheduled-change`, { packageId: team.id, period: "month_1" }).expect(200);
      expect((await list(a.browser, a.accountId)).renewal).toMatchObject({ planAmount: 69_900, total: 69_900, lines: [], slots: { workspaces: { now: 1, renewing: 0 } } });

      await renew(a);
      expect(await lastRenewal()).toMatchObject({ amount: 69_900, lines: [] });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: expect.any(Date) });
      expect(await t.prisma.workspace.count({ where: { accountId: a.accountId, lockedAt: null } })).toBe(2);
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 2 }, used: 2, addOns: 0 });
    });

    it("a smaller package at renewal keeps the oldest workspaces and locks the rest, charging for nothing that was not ticked", async () => {
      await setPrices();
      const a = await subscribed({ ...STARTER, workspaces: limit(2) }, ["Test Business 1", "Test Business 2"]);
      const small = await activePackage(STARTER, "small", 19_900);
      await a.browser.put(`/v1/accounts/${a.accountId}/subscription/scheduled-change`, { packageId: small.id, period: "month_1" }).expect(200);
      const { renewal } = await list(a.browser, a.accountId);
      expect(renewal).toMatchObject({ planAmount: 19_900, total: 19_900, lines: [] });
      expect(renewal.workspaces).toEqual([expect.objectContaining({ name: "Test Business 1", stays: true }), expect.objectContaining({ name: "Test Business 2", keep: true, stays: false })]);

      await renew(a);
      expect(await lastRenewal()).toMatchObject({ amount: 19_900, lines: [] });
      expect(await workspaceNamed("Test Business 1")).toMatchObject({ lockedAt: null });
      expect(await workspaceNamed("Test Business 2")).toMatchObject({ lockedAt: expect.any(Date) });
    });

    it("a failed renewal keeps the slot and the workspace through the retries; they end with the subscription", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      await addWorkspace(a, "Second shop").expect(201);
      const sub = await t.prisma.subscription.findFirstOrThrow();
      const after = (days: number) => new Date(sub.periodEndsAt!.getTime() + days * DAY);
      egypt.willAnswer("fail", "fail", "fail", "fail");
      await renew(a);
      expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ status: "past_due" });
      expect(await lastRenewal()).toMatchObject({ status: "failed", amount: 54_800 });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: null });
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 2 }, used: 2 });

      for (const day of [1, 3, 7]) {
        t.clock.advance(after(day).getTime() - t.clock.now().getTime());
        await renewals();
      }
      expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ status: "canceled", endReason: "renewal_failed" });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: expect.any(Date) });
      // With no plan one workspace stays in use, the oldest; the other waits, locked, for a plan.
      expect((await t.prisma.workspace.findMany({ where: { accountId: a.accountId, lockedAt: null } })).map((w) => w.name)).toEqual(["Test Business 1"]);
    });

    it("emails the owner the list 7 days before a renewal that charges a slot, once", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      await addWorkspace(a, "Second shop").expect(201);
      const sub = await t.prisma.subscription.findFirstOrThrow();
      t.clock.advance(sub.periodEndsAt!.getTime() - t.clock.now().getTime() - 6 * DAY);
      await renewals();
      await renewals();
      const notices = (await t.emails()).filter((e) => e.template === "renewal_lines");
      expect(notices).toHaveLength(1);
      expect(notices[0]!.params).toMatchObject({
        packageName: "Test Starter",
        period: "month_1",
        renewsOn: sub.periodEndsAt!.toISOString(),
        planAmount: 34_900,
        lines: [{ feature: "workspaces", workspaceName: "Second shop", amount: 19_900 }],
        locking: 0,
        total: 54_800,
        currency: "EGP",
      });
      // A renewal with no slot in it sends no list.
      expect(await templates()).not.toContain("renewal_changing");
    });

    it("the renewal list is the owner's: members cannot set it, and it names only workspaces in use", async () => {
      await setPrices();
      const a = await subscribed();
      const first = await workspaceNamed("Test Business 1");
      const m = await fx.member(a.accountId, [first.id]);
      await m.browser.put(`/v1/accounts/${a.accountId}/renewal-list`, { workspaces: [] }).expect(403);
      await setList(a, { workspaces: [{ workspaceId: first.id, keep: "no", keepWebsite: true }] }).expect(400);
      await setList(a, { workspaces: [{ workspaceId: "00000000-0000-4000-8000-000000000000", keep: false, keepWebsite: true }] }).expect(404);
      const other = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const theirs = await workspaceNamed("Test Business 9");
      await setList(a, { workspaces: [{ workspaceId: theirs.id, keep: false, keepWebsite: true }] }).expect(404);
      expect(await workspaceNamed("Test Business 9")).toMatchObject({ keepAtRenewal: true });
      // An account with no subscription has no renewal to choose for.
      await setList(other, { workspaces: [] }).expect(404);
      expect((await list(other.browser, other.accountId)).renewal).toBeNull();
    });
  });

  describe("a first purchase", () => {
    const start = (a: Account, body: object) => a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { period: "month_1", startKey: key(), ...body });
    const quote = (browser: Browser, accountId: string, body: object) => browser.post(`/v1/accounts/${accountId}/subscription/quote`, { period: "month_1", ...body });
    /** An account with three workspaces and no plan, each made a second after the last. */
    async function three() {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      for (const name of ["Second shop", "Third shop"]) {
        t.clock.advance(1000);
        await t.prisma.workspace.create({ data: { accountId: a.accountId, name, createdAt: t.clock.now() } });
      }
      return a;
    }

    it("says beforehand what the plan and the slots come to, and who keeps their place", async () => {
      await setPrices({ ...LINE_PRICES, websites: { egypt: 29_900, global: null } });
      const a = await three();
      const pkg = await activePackage();
      const third = await workspaceNamed("Third shop");

      const plain = (await quote(a.browser, a.accountId, { packageId: pkg.id }).expect(200)).body.data;
      expect(plain).toMatchObject({ period: "month_1", planAmount: 34_900, currency: "EGP", total: 34_900, lines: [], linesOpen: true, covered: { workspaces: 1, websites: 0 }, slotsToKeepAll: 2 });
      expect(plain.offers).toEqual([
        { feature: "workspaces", monthlyPrice: 19_900, amount: 19_900, unavailable: null },
        { feature: "websites", monthlyPrice: 29_900, amount: 29_900, unavailable: null },
      ]);
      expect(plain.workspaces).toEqual([
        { id: expect.any(String), name: "Test Business 1", stays: true },
        { id: expect.any(String), name: "Second shop", stays: false },
        { id: third.id, name: "Third shop", stays: false },
      ]);

      // One slot, and the owner would rather keep the third shop than the first.
      const chosen = (await quote(a.browser, a.accountId, { packageId: pkg.id, lines: { workspaces: 1, websites: 1 }, keepWorkspaceIds: [third.id] }).expect(200)).body.data;
      expect(chosen.total).toBe(34_900 + 19_900 + 29_900);
      expect(chosen.lines).toEqual([
        { feature: "workspaces", amount: 19_900, monthlyPrice: 19_900, days: null, workspaceName: "Third shop" },
        { feature: "websites", amount: 29_900, monthlyPrice: 29_900, days: null, workspaceName: null },
      ]);
      expect(chosen.workspaces.map((w: { name: string; stays: boolean }) => [w.name, w.stays])).toEqual([["Test Business 1", true], ["Second shop", false], ["Third shop", true]]);

      // Nothing was charged or changed, and a member may ask too.
      expect(await t.prisma.payment.count()).toBe(0);
      expect(await t.prisma.workspace.count({ where: { accountId: a.accountId, keepAtRenewal: false } })).toBe(0);
      const m = await fx.member(a.accountId, [third.id]);
      await quote(m.browser, a.accountId, { packageId: pkg.id }).expect(200);
      await quote(a.browser, a.accountId, { packageId: pkg.id, lines: { workspaces: -1, websites: 0 } }).expect(400);
      await quote(a.browser, a.accountId, { packageId: pkg.id, keepWorkspaceIds: ["00000000-0000-4000-8000-000000000000"] }).expect(404);
    });

    it("charges the plan and the slots in one payment, starts the slots with the period and locks what does not fit", async () => {
      await setPrices();
      const a = await three();
      const pkg = await activePackage();
      const third = await workspaceNamed("Third shop");

      const sub = (await start(a, { packageId: pkg.id, lines: { workspaces: 1, websites: 0 }, keepWorkspaceIds: [third.id] }).expect(201)).body.data;
      expect(sub).toMatchObject({ status: "active", currentPeriod: { number: 1, amount: 34_900 } });
      const payment = await t.prisma.payment.findFirstOrThrow({ include: { lines: true } });
      expect(payment).toMatchObject({ purpose: "subscription_start", status: "succeeded", amount: 54_800 });
      expect(egypt.calls.at(-1)).toMatchObject({ amount: 54_800 });
      const shown = (await a.browser.get(`/v1/accounts/${a.accountId}/payments/${payment.id}`).expect(200)).body.data;
      expect(shown.lines).toEqual([
        { feature: null, amount: 34_900, monthlyPrice: null, days: null, workspaceName: null },
        { feature: "workspaces", amount: 19_900, monthlyPrice: 19_900, days: null, workspaceName: "Third shop" },
      ]);

      const period = await t.prisma.subscriptionPeriod.findFirstOrThrow();
      expect(await t.prisma.subscriptionLine.findMany()).toEqual([expect.objectContaining({ feature: "workspaces", monthlyPrice: 19_900, paidUntil: period.endsAt, endedAt: null, renews: true, paymentId: payment.id })]);
      // The one the owner chose and the oldest stay; the other is locked, and the choice is not kept past the purchase.
      expect(await workspaceNamed("Test Business 1")).toMatchObject({ lockedAt: null });
      expect(await workspaceNamed("Second shop")).toMatchObject({ lockedAt: expect.any(Date), keepAtRenewal: true });
      expect(await workspaceNamed("Third shop")).toMatchObject({ lockedAt: null, keepAtRenewal: true });
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 2 }, used: 2, addOns: 1 });
      const state = await list(a.browser, a.accountId);
      expect(state.slots).toEqual([expect.objectContaining({ feature: "workspaces", usedBy: "Third shop" })]);
      expect(state.locked).toEqual([expect.objectContaining({ name: "Second shop" })]);
      // The slot renews with the plan like any other.
      expect(state.renewal).toMatchObject({ total: 54_800, lines: [{ feature: "workspaces", workspaceName: "Third shop" }] });
    });

    it("with no slots, keeps the oldest workspaces the package covers and locks the rest", async () => {
      await setPrices();
      const a = await three();
      const pkg = await activePackage();
      await start(a, { packageId: pkg.id }).expect(201);
      expect(await t.prisma.payment.findFirstOrThrow({ include: { lines: true } })).toMatchObject({ amount: 34_900, lines: [] });
      expect(await t.prisma.subscriptionLine.count()).toBe(0);
      expect((await t.prisma.workspace.findMany({ where: { accountId: a.accountId, lockedAt: null } })).map((w) => w.name)).toEqual(["Test Business 1"]);
    });

    it("a failed first payment starts no slot and locks nothing while the trial runs", async () => {
      await setPrices();
      const a = await three();
      const now = t.clock.now();
      await t.prisma.accountTrial.create({ data: { accountId: a.accountId, startsAt: now, endsAt: new Date(now.getTime() + 14 * DAY), days: 14, limits: { users: { unlimited: false, max: 5 }, workspaces: { unlimited: false, max: 5 }, aiCredits: { unlimited: false, max: 100 }, storageMb: { unlimited: false, max: 100 } } } });
      const pkg = await activePackage();
      egypt.willAnswer("fail");
      expect((await start(a, { packageId: pkg.id, lines: { workspaces: 1, websites: 0 } }).expect(402)).body.errorCode).toBe("payment_failed");
      expect(await t.prisma.subscriptionLine.count()).toBe(0);
      expect(await t.prisma.workspace.count({ where: { accountId: a.accountId, lockedAt: null } })).toBe(3);
    });

    it("refuses slots that cannot be bought, before anything is charged", async () => {
      await setPrices();
      const a = await three();
      const pkg = await activePackage();
      const open = await activePackage({ ...STARTER, workspaces: limit(null) }, "open", 99_900);
      const refusedWith = async (body: object, status: number, errorCode: string) => expect((await start(a, body).expect(status)).body.errorCode).toBe(errorCode);

      // No website price in the region; a package with no bound on workspaces; more than a purchase takes; a workspace of nobody's.
      await refusedWith({ packageId: pkg.id, lines: { workspaces: 0, websites: 1 } }, 409, "line_unavailable");
      await refusedWith({ packageId: open.id, lines: { workspaces: 1, websites: 0 } }, 409, "line_unavailable");
      await refusedWith({ packageId: pkg.id, lines: { workspaces: 51, websites: 0 } }, 400, "validation_failed");
      await refusedWith({ packageId: pkg.id, keepWorkspaceIds: ["00000000-0000-4000-8000-000000000000"] }, 404, "not_found");
      expect((await quote(a.browser, a.accountId, { packageId: open.id }).expect(200)).body.data).toMatchObject({ covered: { workspaces: null }, slotsToKeepAll: 0, offers: [{ feature: "workspaces", unavailable: "unlimited" }, { feature: "websites", unavailable: "not_sold" }] });

      // Lines off: the quote is the plan alone, and asking for a slot is refused.
      await t.setFlag("add_ons", false);
      expect((await quote(a.browser, a.accountId, { packageId: pkg.id, lines: { workspaces: 1, websites: 0 } }).expect(200)).body.data).toMatchObject({ linesOpen: false, total: 34_900, lines: [] });
      await refusedWith({ packageId: pkg.id, lines: { workspaces: 1, websites: 0 } }, 403, "add_ons_closed");
      expect(await t.prisma.payment.count()).toBe(0);
      expect(await t.prisma.subscription.count()).toBe(0);
      // The plan alone is still sold.
      await start(a, { packageId: pkg.id }).expect(201);
    });

    it("a refund of the first payment ends the slots with the subscription", async () => {
      await setPrices();
      const a = await three();
      const pkg = await activePackage();
      await start(a, { packageId: pkg.id, lines: { workspaces: 2, websites: 0 } }).expect(201);
      expect(await t.prisma.workspace.count({ where: { accountId: a.accountId, lockedAt: null } })).toBe(3);
      const payment = await t.prisma.payment.findFirstOrThrow();
      expect(payment.amount).toBe(74_700);
      const asked = (await a.browser.post(`/v1/accounts/${a.accountId}/payments/${payment.id}/refund-request`, { reason: "We stopped using it." }).expect(201)).body.data;
      await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: 74_700 }).expect(200);
      expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ status: "canceled" });
      expect(await t.prisma.subscriptionLine.count({ where: { endedAt: null } })).toBe(0);
    });
  });

  describe("a workspace's website", () => {
    const SITE_PRICES = { ...LINE_PRICES, websites: { egypt: 29_900, global: null } };

    it("while websites are off no slot is sold and none is switched on; one already on can be switched off, and staff see the account's slots", async () => {
      await setPrices(SITE_PRICES);
      const a = await subscribed();
      const first = await workspaceNamed("Test Business 1");
      await buy(a.browser, a.accountId, "websites").expect(201);
      await website(a.browser, a.accountId, first.id, true).expect(200);

      await t.setFlag("sites", false);
      expect((await buy(a.browser, a.accountId, "websites").expect(403)).body.errorCode).toBe("sites_closed");
      await website(a.browser, a.accountId, first.id, false).expect(200);
      expect((await website(a.browser, a.accountId, first.id, true).expect(403)).body.errorCode).toBe("sites_closed");
      // A workspace slot is still sold, and the paid website slot keeps counting.
      await buy(a.browser, a.accountId).expect(201);
      const seen = (await admin.get(`/v1/admin/customer-accounts/${a.accountId}/lines`).expect(200)).body.data;
      expect(seen.slots.map((slot: { feature: string }) => slot.feature)).toEqual(["workspaces", "websites"]);
      expect(seen.renewal.total).toBe(34_900 + 19_900 + 29_900);
      await admin.get("/v1/admin/customer-accounts/00000000-0000-4000-8000-000000000000/lines").expect(404);
      await a.browser.get(`/v1/admin/customer-accounts/${a.accountId}/lines`).expect(401);
    });

    it("is switched on into a paid place, charged at renewal by the workspace's name, and off when the owner stops it", async () => {
      await setPrices(SITE_PRICES);
      const a = await subscribed();
      const first = await workspaceNamed("Test Business 1");
      // The package covers no website and no slot is paid: the switch is refused.
      expect((await website(a.browser, a.accountId, first.id, true).expect(403)).body.errorCode).toBe("website_not_paid");
      await buy(a.browser, a.accountId, "websites").expect(201);
      const on = (await website(a.browser, a.accountId, first.id, true).expect(200)).body.data;
      expect(on.slots).toEqual([expect.objectContaining({ feature: "websites", usedBy: "Test Business 1" })]);
      expect(on.renewal).toMatchObject({ total: 64_800, lines: [{ feature: "websites", amount: 29_900, workspaceName: "Test Business 1" }] });
      expect(on.renewal.workspaces[0]).toMatchObject({ websiteOn: true, keepWebsite: true, websiteStays: true });
      // Switching it on again changes nothing.
      await website(a.browser, a.accountId, first.id, true).expect(200);

      await renew(a);
      const payment = await lastRenewal();
      expect(payment.amount).toBe(64_800);
      expect(payment.lines.find((line) => line.feature === "websites")).toMatchObject({ amount: 29_900, workspaceName: "Test Business 1" });
      expect(await workspaceNamed("Test Business 1")).toMatchObject({ websiteOnAt: expect.any(Date) });

      const stopped = (await setList(a, { workspaces: [{ workspaceId: first.id, keep: true, keepWebsite: false }] }).expect(200)).body.data;
      expect(stopped.renewal).toMatchObject({ total: 34_900, lines: [] });
      expect(stopped.renewal.workspaces[0]).toMatchObject({ stays: true, websiteOn: true, websiteStays: false });
      await renew(a);
      expect((await lastRenewal()).amount).toBe(34_900);
      expect(await workspaceNamed("Test Business 1")).toMatchObject({ lockedAt: null, websiteOnAt: null, websiteKeepAtRenewal: true });
      expect(await t.prisma.subscriptionLine.findFirstOrThrow()).toMatchObject({ endedAt: expect.any(Date) });
    });

    it("off frees the place at once; a package that covers a website needs no slot", async () => {
      await setPrices(SITE_PRICES);
      const a = await subscribed({ ...STARTER, workspaces: limit(2) }, ["Test Business 1", "Test Business 2"]);
      await t.prisma.subscriptionPeriod.updateMany({ data: { websitesCovered: 1 } });
      const [first, second] = [await workspaceNamed("Test Business 1"), await workspaceNamed("Test Business 2")];
      expect((await list(a.browser, a.accountId)).covered).toEqual({ workspaces: 2, websites: 1 });
      await website(a.browser, a.accountId, first.id, true).expect(200);
      expect((await website(a.browser, a.accountId, second.id, true).expect(403)).body.errorCode).toBe("website_not_paid");
      await website(a.browser, a.accountId, first.id, false).expect(200);
      await website(a.browser, a.accountId, second.id, true).expect(200);
      expect(await workspaceNamed("Test Business 1")).toMatchObject({ websiteOnAt: null });
      expect(await t.prisma.payment.count({ where: { purpose: "line" } })).toBe(0);
    });

    it("is the owner's switch, needs a paying plan, and is refused for a workspace that is not theirs", async () => {
      await setPrices(SITE_PRICES);
      const a = await subscribed();
      const first = await workspaceNamed("Test Business 1");
      const m = await fx.member(a.accountId, [first.id]);
      await website(m.browser, a.accountId, first.id, true).expect(403);
      await a.browser.put(`/v1/accounts/${a.accountId}/workspaces/${first.id}/website`, { on: "yes" }).expect(400);

      const none = await fx.account("owner-2@example.test", ["Test Business 9"]);
      const theirs = await workspaceNamed("Test Business 9");
      expect((await website(none.browser, none.accountId, theirs.id, true).expect(403)).body.errorCode).toBe("plan_required");
      await website(a.browser, a.accountId, theirs.id, true).expect(404);
      await unlock(a, theirs.id).expect(404);
    });
  });

  describe("with no plan", () => {
    const inUse = async (accountId: string) => (await t.prisma.workspace.findMany({ where: { accountId, lockedAt: null }, orderBy: { createdAt: "asc" } })).map((w) => w.name);
    /** An account on a running trial with three workspaces, each made a second after the last. */
    async function onTrial() {
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const now = t.clock.now();
      const limits = { users: { unlimited: false, max: 5 }, workspaces: { unlimited: false, max: 5 }, aiCredits: { unlimited: false, max: 100 }, storageMb: { unlimited: false, max: 100 } };
      await t.prisma.accountTrial.upsert({ where: { accountId: a.accountId }, create: { accountId: a.accountId, startsAt: now, endsAt: new Date(now.getTime() + 14 * DAY), days: 14, limits }, update: { startsAt: now, endsAt: new Date(now.getTime() + 14 * DAY), days: 14, limits, replacedAt: null } });
      for (const name of ["Second shop", "Third shop"]) {
        t.clock.advance(1000);
        await t.prisma.workspace.create({ data: { accountId: a.accountId, name, createdAt: t.clock.now() } });
      }
      return a;
    }

    it("a trial that ends keeps one workspace in use, the oldest, and locks the rest; a plan brings back what it has room for", async () => {
      await setPrices();
      const a = await onTrial();
      // While the trial runs nothing is locked, whatever the job finds.
      await renewals();
      expect(await inUse(a.accountId)).toEqual(["Test Business 1", "Second shop", "Third shop"]);

      await later(a, 15);
      expect(await renewals()).toMatchObject({ errors: 0 });
      expect(await inUse(a.accountId)).toEqual(["Test Business 1"]);
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 1 }, used: 1 });
      // Nothing is deleted, and a locked one waits for a plan.
      expect(await t.prisma.workspace.count({ where: { accountId: a.accountId } })).toBe(3);
      const third = await workspaceNamed("Third shop");
      expect((await unlock(a, third.id).expect(403)).body.errorCode).toBe("plan_required");
      // Running the job again changes nothing.
      await renewals();
      expect(await inUse(a.accountId)).toEqual(["Test Business 1"]);

      // The quote names every workspace, the locked ones too; the owner keeps the third with one slot.
      const pkg = await activePackage();
      const body = { packageId: pkg.id, period: "month_1", lines: { workspaces: 1, websites: 0 }, keepWorkspaceIds: [third.id] };
      const quoted = (await a.browser.post(`/v1/accounts/${a.accountId}/subscription/quote`, body).expect(200)).body.data;
      expect(quoted.workspaces).toEqual([expect.objectContaining({ name: "Test Business 1", stays: true }), expect.objectContaining({ name: "Second shop", stays: false }), expect.objectContaining({ name: "Third shop", stays: true })]);
      await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { ...body, startKey: key() }).expect(201);
      expect(await inUse(a.accountId)).toEqual(["Test Business 1", "Third shop"]);
      expect(await workspacesRow(a)).toMatchObject({ limit: { max: 2 }, used: 2 });
    });

    it("a subscription that ends keeps one workspace in use and locks the rest at once", async () => {
      await setPrices();
      const a = await subscribed();
      await buy(a.browser, a.accountId).expect(201);
      await addWorkspace(a, "Second shop").expect(201);
      await a.browser.post(`/v1/accounts/${a.accountId}/subscription/cancel`).expect(200);
      await renew(a);
      expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ status: "canceled" });
      expect(await inUse(a.accountId)).toEqual(["Test Business 1"]);
      expect(await workspaceNamed("Second shop")).toMatchObject({ lockedAt: expect.any(Date) });
      expect((await addWorkspace(a, "Third shop").expect(403)).body.errorCode).toBe("plan_required");
    });
  });

  it("a workspace bought once and for good, before lines, stays as history and no longer counts", async () => {
    await setPrices();
    const a = await subscribed();
    const now = t.clock.now();
    const old = await t.prisma.payment.create({
      data: { accountId: a.accountId, kind: "charge", purpose: "add_on", slot: "egypt", provider: "simulated", amount: 19_900, currency: "EGP", status: "succeeded", addOnFeature: "workspaces", addOnQuantity: 1, purchaseKey: key(), simulated: true, createdAt: now, settledAt: now },
    });
    await t.prisma.accountAddOn.create({ data: { accountId: a.accountId, feature: "workspaces", quantity: 1, paymentId: old.id, boughtAt: now } });

    expect(await workspacesRow(a)).toMatchObject({ limit: { max: 1 }, used: 1, addOns: 0 });
    expect((await addWorkspace(a, "Second shop").expect(403)).body.errorCode).toBe("limit_reached");
    const addOns = (await a.browser.get(`/v1/accounts/${a.accountId}/add-ons`).expect(200)).body.data;
    expect(addOns.bought).toEqual([expect.objectContaining({ feature: "workspaces", quantity: 1, removedAt: null })]);
    const payments = (await a.browser.get(`/v1/accounts/${a.accountId}/payments`).expect(200)).body.data;
    expect(payments.find((p: { id: string }) => p.id === old.id)).toMatchObject({ addOn: { feature: "workspaces", quantity: 1 } });
  });
});
