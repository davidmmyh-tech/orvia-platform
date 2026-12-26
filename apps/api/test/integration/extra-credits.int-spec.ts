import { SimulatedPaymentsProvider } from "@/infra/providers/payments/adapters/simulated-payments.adapter";
import { PAYMENT_ADAPTERS, type PaymentAdapters } from "@/infra/providers/payments/payment-provider.port";
import { Subscriptions } from "@/modules/core/billing/billing.module";
import { Credits } from "@/modules/core/entitlements/entitlements.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
type Account = { browser: Browser; accountId: string; owner: { email: string } };
const DAY = 24 * 60 * 60 * 1000;
const PLAN = 34_900;
const WORKSPACE = 19_900;
const BLOCK = 9_900;
const LINE_PRICES = { workspaces: WORKSPACE, websites: null, aiCredits: BLOCK };
const limit = (max: number | null) => (max === null ? { unlimited: true } : { unlimited: false, max });
const STARTER = { users: limit(3), workspaces: limit(1), aiCredits: limit(500), storageMb: limit(1024) };
let keys = 0;
const key = () => `00000000-0000-4000-9000-${String(++keys).padStart(12, "0")}`;

/** docs/features/billing/renewing-lines.md, Extra credits */
describe("Extra monthly credits (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let payments: SimulatedPaymentsProvider;
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
    payments = t.app.get<PaymentAdapters>(PAYMENT_ADAPTERS).active as SimulatedPaymentsProvider;
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    payments.reset();
    await t.setFlag("customer_subscriptions", true);
    await t.setFlag("add_ons", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  async function savePrices(linePrices: object = LINE_PRICES, creditBlockSize: number | null = 500, status = 200) {
    const state = (await admin.get("/v1/admin/add-on-prices").expect(200)).body.data;
    return (await admin.put("/v1/admin/add-on-prices", { revision: state.setting?.revision ?? 0, prices: { users: null, aiCredits: null }, creditPackSize: null, linePrices, creditBlockSize }).expect(status)).body;
  }

  async function activePackage({ limits = STARTER as object, key = "starter", prices = [{ period: "month_1" as const, amount: PLAN }] as { period: "month_1" | "month_12"; amount: number }[], rolloverCap = null as number | null } = {}) {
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
            name: { en: `Test ${key}`, ar: "باقة الاختبار" },
            description: { en: "A test package.", ar: "باقة اختبار." },
            limits,
            rolloverEnabled: rolloverCap !== null,
            rolloverCap,
            createdAt: t.clock.now(),
            prices: { create: prices.map((price) => ({ ...price, currency: "EGP" as const })) },
          },
        },
      },
    });
  }

  const base = (a: Account) => `/v1/accounts/${a.accountId}`;
  const list = async (a: Account) => (await a.browser.get(`${base(a)}/lines`).expect(200)).body.data;
  const balance = async (a: Account) => (await a.browser.get(`${base(a)}/usage`).expect(200)).body.data.credits;
  const choose = (a: Account, blocks: unknown) => a.browser.put(`${base(a)}/next-credits`, { blocks });
  const payNext = (a: Account) => a.browser.post(`${base(a)}/subscription/next-period`);
  const renewals = () => t.app.get(Subscriptions).runRenewals();
  const resets = () => t.app.get(Credits).runResets();
  const lastRenewal = () => t.prisma.payment.findFirstOrThrow({ where: { purpose: "renewal" }, orderBy: { createdAt: "desc" }, include: { lines: true } });

  async function subscribed(lines: object = { workspaces: 1, websites: 0, aiCredits: 2 }, pkg?: Awaited<ReturnType<typeof activePackage>>, period = "month_1"): Promise<Account> {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const { id: packageId } = pkg ?? (await activePackage());
    await a.browser.post(`${base(a)}/subscription`, { packageId, period, lines, startKey: key() }).expect(201);
    return a;
  }

  /** Moves the clock a minute past the paid period's end. The owner signs in again after `settle`. */
  async function toPeriodEnd() {
    const sub = await t.prisma.subscription.findFirstOrThrow();
    t.clock.advance(sub.periodEndsAt!.getTime() - t.clock.now().getTime() + 60_000);
  }
  async function spend(a: Account, credits: number) {
    const hold = await t.app.get(Credits).hold(a.accountId, credits, "test");
    await t.app.get(Credits).settle(hold, { credits, detail: {} });
  }

  it("a first purchase with both extras: the quote, the charge, the receipt and the bill agree, and the credits are granted at once", async () => {
    await savePrices();
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const pkg = await activePackage();
    const body = { packageId: pkg.id, period: "month_1", lines: { workspaces: 1, websites: 0, aiCredits: 2 } };
    const total = PLAN + WORKSPACE + 2 * BLOCK;

    const quote = (await a.browser.post(`${base(a)}/subscription/quote`, body).expect(200)).body.data;
    expect(quote).toMatchObject({ planAmount: PLAN, total });
    expect(quote.offers).toContainEqual({ feature: "aiCredits", monthlyPrice: BLOCK, amount: BLOCK, credits: 500, max: 50, unavailable: null });
    expect(quote.lines.reduce((sum: number, line: { amount: number }) => sum + line.amount, quote.planAmount)).toBe(total);
    // The public quote on the landing says the same sum, with its parts apart.
    expect((await t.http().get("/v1/packages/starter/quote?period=month_1&workspaces=1&creditBlocks=2").expect(200)).body.data).toEqual({
      packageId: pkg.id,
      packageKey: "starter",
      name: { en: "Test starter", ar: "باقة الاختبار" },
      period: "month_1",
      currency: "EGP",
      planAmount: PLAN,
      workspaces: { count: 1, amount: WORKSPACE },
      websites: { count: 0, amount: 0 },
      aiCredits: { blocks: 2, credits: 1_000, amount: 2 * BLOCK },
      total,
      betterDeal: null,
    });

    await a.browser.post(`${base(a)}/subscription`, { ...body, startKey: key() }).expect(201);
    expect(payments.calls.at(-1)).toMatchObject({ operation: "checkout", amount: total });
    const payment = (await a.browser.get(`${base(a)}/payments`).expect(200)).body.data[0];
    expect(payment.amount).toBe(total);
    const block = { feature: "aiCredits", amount: BLOCK, monthlyPrice: BLOCK, credits: 500, days: null, workspaceName: null };
    expect(payment.lines).toEqual([
      { feature: null, amount: PLAN, monthlyPrice: null, credits: null, days: null, workspaceName: null },
      { feature: "workspaces", amount: WORKSPACE, monthlyPrice: WORKSPACE, credits: null, days: null, workspaceName: null },
      block,
      block,
    ]);
    // The period keeps the plan's own price.
    expect(await t.prisma.subscriptionPeriod.findFirstOrThrow()).toMatchObject({ amount: PLAN });

    expect(await balance(a)).toMatchObject({ allowance: 1_500, monthly: 1_500, packs: 0 });
    const state = await list(a);
    expect(state.credits).toEqual({ now: { blocks: 2, credits: 1_000 }, next: 2, offer: { monthlyPrice: BLOCK, amount: BLOCK, credits: 500 }, max: 50, unavailable: null });
    // Slots are places: the credit blocks are not among them, nor bought inside a period.
    expect(state.slots).toEqual([expect.objectContaining({ feature: "workspaces", usedBy: null })]);
    await a.browser.post(`${base(a)}/lines`, { aiCredits: 1, purchaseKey: key() }).expect(400);
    expect(state.renewal.total).toBe(total);
    // The extra workspace is usable at once.
    await a.browser.post(`${base(a)}/workspaces`, { name: "Second shop" }).expect(201);
  });

  it("the renewal charges the same every period, at the price and size in force then", async () => {
    await savePrices();
    const a = await subscribed();
    const total = PLAN + WORKSPACE + 2 * BLOCK;
    for (const number of [2, 3]) {
      await payNext(a).expect(200);
      expect((await lastRenewal()).amount).toBe(total);
      await toPeriodEnd();
      expect(await renewals()).toMatchObject({ renewed: 1, errors: 0 });
      await a.browser.signInCustomer(a.owner.email);
      expect(await t.prisma.subscriptionPeriod.count()).toBe(number);
      expect(await t.prisma.subscriptionLine.count({ where: { feature: "aiCredits", endedAt: null } })).toBe(2);
    }
    // Staff change the block: what is paid keeps its size until the renewal takes the new one.
    await admin.signIn("test-admin-1");
    await savePrices({ ...LINE_PRICES, aiCredits: 15_000 }, 800);
    expect((await list(a)).credits).toMatchObject({ now: { blocks: 2, credits: 1_000 }, offer: { monthlyPrice: 15_000, credits: 800 } });
    await payNext(a).expect(200);
    expect((await lastRenewal()).amount).toBe(PLAN + WORKSPACE + 30_000);
    await toPeriodEnd();
    await renewals();
    await resets();
    await a.browser.signInCustomer(a.owner.email);
    expect((await list(a)).credits.now).toEqual({ blocks: 2, credits: 1_600 });
    expect(await balance(a)).toMatchObject({ allowance: 2_100, monthly: 2_100 });
  });

  it("the owner changes the number for the next period: nothing now, charged with it, granted when it starts, and kept after", async () => {
    await savePrices();
    const a = await subscribed({ workspaces: 0, websites: 0, aiCredits: 1 });
    const more = (await choose(a, 3).expect(200)).body.data;
    expect(more.credits).toMatchObject({ now: { blocks: 1, credits: 500 }, next: 3 });
    expect(more.renewal).toMatchObject({ planAmount: PLAN, total: PLAN + 3 * BLOCK });
    expect(more.renewal.lines).toHaveLength(3);
    expect(await balance(a)).toMatchObject({ allowance: 1_000, monthly: 1_000 });
    expect(await t.prisma.payment.count()).toBe(1);

    await payNext(a).expect(200);
    expect(await lastRenewal()).toMatchObject({ status: "succeeded", amount: PLAN + 3 * BLOCK });
    // Paid ahead is not granted ahead.
    expect(await balance(a)).toMatchObject({ allowance: 1_000 });

    await toPeriodEnd();
    await renewals();
    await resets();
    await a.browser.signInCustomer(a.owner.email);
    expect((await list(a)).credits).toMatchObject({ now: { blocks: 3, credits: 1_500 }, next: 3, unavailable: null });
    expect(await balance(a)).toMatchObject({ allowance: 2_000, monthly: 2_000 });

    // Fewer: the blocks left out read as stopping until the period ends, then end.
    await choose(a, 1).expect(200);
    await admin.signIn("test-admin-1");
    expect((await admin.get("/v1/admin/add-on-prices").expect(200)).body.data.lines.aiCredits).toEqual({ paid: 3, stopping: 2 });
    // The renewal list is about slots: saving it leaves the choice of credits alone.
    await a.browser.put(`${base(a)}/renewal-list`, { workspaces: [] }).expect(200);
    expect((await list(a)).credits).toMatchObject({ next: 1 });
    await payNext(a).expect(200);
    expect((await lastRenewal()).amount).toBe(PLAN + BLOCK);
    await toPeriodEnd();
    await renewals();
    expect(await t.prisma.subscriptionLine.count({ where: { feature: "aiCredits", endedAt: null } })).toBe(1);
    expect(await t.prisma.subscription.findFirstOrThrow()).toMatchObject({ nextCreditBlocks: null });
  });

  it("once the next period is paid its credits are fixed; a refund voids it and they can be changed again", async () => {
    await savePrices();
    const a = await subscribed({ workspaces: 0, websites: 0, aiCredits: 1 });
    await choose(a, 2).expect(200);
    await payNext(a).expect(200);
    expect((await choose(a, 5).expect(409)).body.errorCode).toBe("line_unavailable");
    // It shows what was paid, whatever staff do to the price since.
    await savePrices({ ...LINE_PRICES, aiCredits: null }, null);
    expect((await list(a)).credits).toMatchObject({ next: 2, unavailable: "next_period_paid" });
    await savePrices();

    const { id } = await lastRenewal();
    const asked = (await a.browser.post(`${base(a)}/payments/${id}/refund-request`, { reason: "Paid too early." }).expect(201)).body.data;
    await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: PLAN + 2 * BLOCK }).expect(200);
    // The current period and its credits go on; the choice stays until changed.
    expect((await list(a)).credits).toMatchObject({ now: { blocks: 1 }, next: 2, unavailable: null });
    expect(await balance(a)).toMatchObject({ allowance: 1_000 });
    await choose(a, 0).expect(200);
    // A second later: the test clock stands still, and the last renewal is found by its time.
    t.clock.advance(1_000);
    await payNext(a).expect(200);
    expect(await lastRenewal()).toMatchObject({ amount: PLAN, lines: [] });
  });

  it("while the next period's payment waits for its provider its credits are fixed too", async () => {
    await savePrices();
    const a = await subscribed({ workspaces: 0, websites: 0, aiCredits: 1 });
    payments.willAnswer("pending");
    await payNext(a).expect(200);
    expect(await lastRenewal()).toMatchObject({ status: "pending", amount: PLAN + BLOCK });
    expect((await list(a)).credits).toMatchObject({ next: 1, unavailable: "next_period_pending" });
    expect((await choose(a, 2).expect(409)).body.errorCode).toBe("line_unavailable");
  });

  it("the credits come with the package's own each month: one allowance, one rollover, one cap", async () => {
    await savePrices();
    const pkg = await activePackage({ rolloverCap: 300 });
    const a = await subscribed({ workspaces: 0, websites: 0, aiCredits: 2 }, pkg);
    await spend(a, 800);
    expect(await balance(a)).toMatchObject({ monthly: 700 });
    // The next period is paid, so the plan goes on: 700 left, 300 of them carried.
    await payNext(a).expect(200);
    await toPeriodEnd();
    await renewals();
    await resets();
    await a.browser.signInCustomer(a.owner.email);
    expect(await balance(a)).toMatchObject({ allowance: 1_500, monthly: 1_800 });
  });

  it("a year grants its credits every month, charged twelve months of each block", async () => {
    await savePrices();
    const pkg = await activePackage({ prices: [{ period: "month_12", amount: 349_000 }] });
    const a = await subscribed({ workspaces: 0, websites: 0, aiCredits: 2 }, pkg, "month_12");
    expect((await t.prisma.payment.findFirstOrThrow()).amount).toBe(349_000 + 24 * BLOCK);
    for (let month = 0; month < 3; month += 1) {
      await spend(a, 1_000);
      t.clock.advance(31 * DAY);
      expect(await resets()).toMatchObject({ reset: 1, failed: 0 });
      expect(await t.prisma.creditBalance.findFirstOrThrow()).toMatchObject({ allowance: 1_500, monthly: 1_500 });
    }
  });

  it("the first month of a new period has its own credits, whichever job runs first", async () => {
    await savePrices();
    const a = await subscribed({ workspaces: 0, websites: 0, aiCredits: 0 });
    await choose(a, 2).expect(200);
    await payNext(a).expect(200);
    await toPeriodEnd();
    // The hourly reset comes before the daily renewal: the month starts under the old period.
    await resets();
    expect(await t.prisma.creditBalance.findFirstOrThrow()).toMatchObject({ allowance: 500, monthly: 500 });
    await spend(a, 100);
    await renewals();
    expect(await t.prisma.creditBalance.findFirstOrThrow()).toMatchObject({ allowance: 1_500, monthly: 1_400 });
    expect(await t.prisma.creditEntry.findFirstOrThrow({ where: { detail: { path: ["why"], equals: "renewed" } } })).toMatchObject({ kind: "monthly_reset", monthlyDelta: 1_000 });
    // Not again at the next run.
    await resets();
    expect(await t.prisma.creditBalance.findFirstOrThrow()).toMatchObject({ monthly: 1_400 });
  });

  it("is for paid plans, for the owner, within the bound, and only what is sold", async () => {
    await savePrices();
    const free = await fx.account("owner-2@example.test", ["Test Business 9"]);
    expect((await list(free)).credits).toBeNull();
    expect((await choose(free, 1).expect(409)).body.errorCode).toBe("line_unavailable");

    const a = await subscribed({ workspaces: 0, websites: 0, aiCredits: 1 });
    for (const blocks of [51, -1, 1.5, "2", null]) await choose(a, blocks).expect(400);
    await choose(a, 50).expect(200);
    const workspaceId = (await t.prisma.workspace.findFirstOrThrow({ where: { accountId: a.accountId } })).id;
    const m = await fx.member(a.accountId, [workspaceId]);
    await m.browser.put(`${base(a)}/next-credits`, { blocks: 0 }).expect(403);

    // Lines closed: fewer still, more not.
    await t.setFlag("add_ons", false);
    await choose(a, 2).expect(200);
    expect((await choose(a, 3).expect(403)).body.errorCode).toBe("add_ons_closed");
    await t.setFlag("add_ons", true);

    // Set to end: there is no next period to choose for.
    await a.browser.post(`${base(a)}/subscription/cancel`).expect(200);
    expect((await list(a)).credits).toMatchObject({ next: 0, offer: null, unavailable: "ending" });
    await choose(a, 1).expect(409);
  });

  it("a first purchase refuses blocks that are not sold, that add to nothing, or past the bound, before anything is charged", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const pkg = await activePackage();
    const open = await activePackage({ key: "open", limits: { ...STARTER, aiCredits: limit(null) } });
    const ask = (packageId: string, aiCredits: number) => a.browser.post(`${base(a)}/subscription`, { packageId, period: "month_1", lines: { workspaces: 0, websites: 0, aiCredits }, startKey: key() });
    // No price: neither the card nor the API offers it.
    expect((await ask(pkg.id, 1).expect(409)).body.errorCode).toBe("line_unavailable");
    const publicList = async () => (await t.http().get("/v1/packages").expect(200)).body.data.packages as { key: string; extras: unknown }[];
    expect((await publicList()).map((p) => p.extras)).toEqual([{ workspaces: null, websites: null, aiCredits: null }, { workspaces: null, websites: null, aiCredits: null }]);

    // Saving the prices shows them on the cards at once, with no wait for the cache.
    await savePrices();
    const workspaces = { monthlyPrice: WORKSPACE, max: 50 };
    const cards = Object.fromEntries((await publicList()).map((p) => [p.key, p.extras]));
    expect(cards).toEqual({ starter: { workspaces, websites: null, aiCredits: { monthlyPrice: BLOCK, credits: 500, max: 50 } }, open: { workspaces, websites: null, aiCredits: null } });
    await ask(open.id, 1).expect(409);
    await ask(pkg.id, 51).expect(400);
    const quote = (path: string) => t.http().get(`/v1/packages/${path}`);
    await quote("starter/quote?period=month_1&creditBlocks=51").expect(400);
    await quote("starter/quote?period=month_1&workspaces=-1").expect(400);
    await quote("starter/quote?period=month_1&total=1").expect(400);
    expect((await quote("starter/quote?period=month_12").expect(409)).body.errorCode).toBe("package_unavailable");
    expect((await quote("nothing/quote?period=month_1").expect(409)).body.errorCode).toBe("package_unavailable");
    expect((await quote("open/quote?period=month_1&creditBlocks=1").expect(409)).body.errorCode).toBe("line_unavailable");

    await t.setFlag("add_ons", false);
    expect((await publicList()).map((p) => p.extras)).toEqual([{ workspaces: null, websites: null, aiCredits: null }, { workspaces: null, websites: null, aiCredits: null }]);
    expect((await ask(pkg.id, 1).expect(403)).body.errorCode).toBe("add_ons_closed");
    expect(await t.prisma.payment.count()).toBe(0);
  });

  it("staff set the block's size and price, audited; a price needs its size; a cheap block is warned about, never refused", async () => {
    await activePackage();
    await activePackage({ key: "team", limits: { ...STARTER, aiCredits: limit(1_500) }, prices: [{ period: "month_1", amount: 69_900 }] });
    expect((await savePrices(LINE_PRICES, null, 400)).details).toEqual([{ field: "creditBlockSize", rule: "required" }]);
    await savePrices(LINE_PRICES, 0, 400);

    const { data } = await savePrices();
    expect(data.setting).toMatchObject({ linePrices: LINE_PRICES, creditBlockSize: 500 });
    expect(data.undercuts).toEqual([{ package: { en: "Test starter", ar: "باقة الاختبار" }, next: { en: "Test team", ar: "باقة الاختبار" }, period: "month_1", blocks: 2, amount: PLAN + 2 * BLOCK, nextAmount: 69_900 }]);
    expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "add_on_prices.updated" } })).toMatchObject({ before: { "linePrices.aiCredits": null, creditBlockSize: null }, after: { "linePrices.aiCredits": BLOCK, creditBlockSize: 500 } });
    expect((await savePrices({ ...LINE_PRICES, aiCredits: 20_000 })).data.undercuts).toEqual([]);
  });
});
