import { SimulatedPaymentsProvider } from "@/infra/providers/payments/adapters/simulated-payments.adapter";
import { PAYMENT_ADAPTERS, type PaymentAdapters } from "@/infra/providers/payments/payment-provider.port";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { billingRules, ChosenPlans, Subscriptions } from "@/modules/core/billing/billing.module";
import { Credits } from "@/modules/core/entitlements/entitlements.module";
import { accountsFixtures, PASSWORD } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
type Account = { browser: Browser; accountId: string; owner: { email: string } };
const DAY = 24 * 60 * 60 * 1000;
const PLAN = 34_900;
const WORKSPACE = 19_900;
const WEBSITE = 29_900;
const BLOCK = 9_900;
const limit = (max: number | null) => (max === null ? { unlimited: true } : { unlimited: false, max });
const STARTER = { users: limit(3), workspaces: limit(1), aiCredits: limit(500), storageMb: limit(1024) };
const GROWTH = { users: limit(5), workspaces: limit(3), aiCredits: limit(1_500), storageMb: limit(5_120) };
let keys = 0;
const key = () => `00000000-0000-4000-a000-${String(++keys).padStart(12, "0")}`;

/** docs/features/billing/customize-a-plan.md */
describe("Customising a plan (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let payments: SimulatedPaymentsProvider;

  beforeAll(async () => {
    t = await createTestApp();
    payments = t.app.get<PaymentAdapters>(PAYMENT_ADAPTERS).active as SimulatedPaymentsProvider;
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    payments.reset();
    for (const flag of ["customer_subscriptions", "add_ons", "sites", "customer_signup"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    const admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/add-on-prices", { revision: 0, prices: { users: null, aiCredits: null }, creditPackSize: null, linePrices: { workspaces: WORKSPACE, websites: WEBSITE, aiCredits: BLOCK }, creditBlockSize: 500 }).expect(200);
  });
  afterAll(() => t.app.close());

  let order = 0;
  async function activePackage(name: string, limits: object, amount: number, version: object = {}, period: "month_1" | "month_12" = "month_1") {
    return t.prisma.package.create({
      data: {
        key: name,
        status: "active",
        sortOrder: ++order,
        card: {},
        createdAt: t.clock.now(),
        publishedAt: t.clock.now(),
        versions: { create: { version: 1, name: { en: `Test ${name}`, ar: "باقة الاختبار" }, description: { en: "A test package.", ar: "باقة اختبار." }, limits, createdAt: t.clock.now(), ...version, prices: { create: [{ period, amount, currency: "EGP" }] } } },
      },
    });
  }

  const base = (a: Account) => `/v1/accounts/${a.accountId}`;
  const get = async (a: Account, path: string) => (await a.browser.get(`${base(a)}${path}`).expect(200)).body.data;
  const quoteFirst = (a: Account, body: object, status = 200) => a.browser.post(`${base(a)}/subscription/quote`, { period: "month_1", ...body }).expect(status);
  const quoteChange = (a: Account, body: object, status = 200, browser = a.browser) => browser.post(`${base(a)}/subscription/change-quote`, body).expect(status);
  const publicQuote = async (path: string, status = 200) => (await t.http().get(`/v1/packages/${path}`).expect(status)).body;

  async function subscribed(packageId: string, lines = { workspaces: 0, websites: 0, aiCredits: 0 }): Promise<Account> {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    await a.browser.post(`${base(a)}/subscription`, { packageId, period: "month_1", lines, startKey: key() }).expect(201);
    return a;
  }
  async function later(a: Account, days: number) {
    t.clock.advance(days * DAY);
    await a.browser.signInCustomer(a.owner.email);
  }

  describe("the better-deal hint", () => {
    it("says which package gives at least the same for less, to an account and on the landing alike", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const growth = await activePackage("growth", GROWTH, 69_900);
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      // 349 + 2 × 199 + 2 × 99 = 945: the bigger package is 246 less, with more people and storage.
      const lines = { workspaces: 2, websites: 0, aiCredits: 2 };
      const { total, betterDeal } = (await quoteFirst(a, { packageId: starter.id, lines })).body.data;
      expect(total).toBe(PLAN + 2 * WORKSPACE + 2 * BLOCK);
      expect(betterDeal).toEqual({
        packageId: growth.id,
        packageKey: "growth",
        name: { en: "Test growth", ar: "باقة الاختبار" },
        amount: 69_900,
        saving: total - 69_900,
        more: [
          { feature: "users", has: 3, gives: 5 },
          { feature: "storageMb", has: 1024, gives: 5120 },
        ],
      });
      expect((await publicQuote("starter/quote?period=month_1&workspaces=2&creditBlocks=2")).data.betterDeal).toEqual(betterDeal);
      // Taking it leaves nothing better.
      expect((await quoteFirst(a, { packageId: growth.id })).body.data.betterDeal).toBeNull();
    });

    it("stays quiet when anything is less, when it costs the same or more, and for a package not sold for that period", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const lines = { workspaces: 2, websites: 1, aiCredits: 2 };
      const total = PLAN + 2 * WORKSPACE + WEBSITE + 2 * BLOCK;
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const deal = async () => (await quoteFirst(a, { packageId: starter.id, lines })).body.data.betterDeal;
      await activePackage("no-website", GROWTH, 50_000);
      await activePackage("one-credit-less", { ...GROWTH, aiCredits: limit(1_499) }, 50_000, { websitesCovered: 1 });
      await activePackage("same-price", GROWTH, total, { websitesCovered: 1 });
      await activePackage("by-the-year", GROWTH, 50_000, { websitesCovered: 1 }, "month_12");
      // The starter includes marketing, so a store package without it is another thing.
      await activePackage("store-only", GROWTH, 50_000, { websitesCovered: 5, includesMarketing: false });
      const archived = await activePackage("archived", GROWTH, 50_000, { websitesCovered: 1 });
      await t.prisma.package.update({ where: { id: archived.id }, data: { status: "archived" } });
      expect(await deal()).toBeNull();
      await activePackage("all-of-it", GROWTH, total - 1, { websitesCovered: 1 });
      expect(await deal()).toMatchObject({ packageKey: "all-of-it", saving: 1 });
    });

    it("counts what staff set for the account in every package compared", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      await activePackage("growth", GROWTH, 40_000);
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      const lines = { workspaces: 1, websites: 0, aiCredits: 0 };
      expect((await quoteFirst(a, { packageId: starter.id, lines })).body.data.betterDeal).toMatchObject({ packageKey: "growth" });
      // Two workspaces under any package: with one bought that is three, which growth no longer reaches.
      const staff = await t.prisma.staffUser.findFirstOrThrow();
      await t.prisma.accountLimitOverride.create({ data: { accountId: a.accountId, feature: "workspaces", limit: limit(2), reason: "test", setById: staff.id, setAt: t.clock.now() } });
      expect((await quoteFirst(a, { packageId: starter.id, lines })).body.data.betterDeal).toBeNull();
    });
  });

  describe("changing a live plan", () => {
    it("quotes what is paid today apart from the next payment, and both are what is then charged, received and billed", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const growth = await activePackage("growth", { ...GROWTH, workspaces: limit(2) }, 89_900);
      const a = await subscribed(starter.id);
      await later(a, 10);
      const period = await t.prisma.subscriptionPeriod.findFirstOrThrow();
      const ofDays = Math.round((period.endsAt.getTime() - period.startsAt.getTime()) / DAY);
      const days = Math.ceil((period.endsAt.getTime() - t.clock.now().getTime()) / DAY);
      const each = (monthly: number) => Math.ceil((monthly * days) / ofDays);

      // Nothing asked: nothing today, the plan as it is next.
      expect((await quoteChange(a, {})).body.data).toMatchObject({ packageId: starter.id, today: { total: 0, days: null, lines: [] }, next: { total: PLAN, lines: [] } });

      const change = { packageId: growth.id, period: "month_1", workspaces: 2, websites: 1, aiCredits: 1 };
      const quote = (await quoteChange(a, change)).body.data;
      expect(quote.today).toEqual({
        total: 2 * each(WORKSPACE) + each(WEBSITE),
        days,
        lines: [
          { feature: "workspaces", count: 2, amount: 2 * each(WORKSPACE) },
          { feature: "websites", count: 1, amount: each(WEBSITE) },
        ],
      });
      // One workspace in use and two free places: growth covers two, so one of the two places is still paid for.
      expect(quote).toMatchObject({ packageId: growth.id, covered: { workspaces: 2, websites: 0 }, credits: { blocks: 1, unavailable: null }, betterDeal: null });
      expect(quote.next.total).toBe(89_900 + WORKSPACE + WEBSITE + BLOCK);
      // A quote changes nothing.
      expect(await get(a, "/lines")).toMatchObject({ slots: [], credits: { next: 0 }, renewal: { total: PLAN } });
      expect(await t.prisma.payment.count()).toBe(1);

      await a.browser.put(`${base(a)}/subscription/scheduled-change`, { packageId: growth.id, period: "month_1" }).expect(200);
      await a.browser.put(`${base(a)}/next-credits`, { blocks: 1 }).expect(200);
      const bought = (await a.browser.post(`${base(a)}/lines`, { workspaces: 2, websites: 1, purchaseKey: key() }).expect(201)).body.data;
      expect(bought.slots).toHaveLength(3);
      // One payment, of the amount shown, with a line each on its receipt.
      expect(payments.calls.at(-1)).toMatchObject({ operation: "checkout", amount: quote.today.total });
      const receipt = await get(a, `/payments/${bought.paymentId}`);
      expect(receipt.amount).toBe(quote.today.total);
      expect(receipt.lines.map((line: { feature: string; amount: number }) => [line.feature, line.amount])).toEqual([
        ["workspaces", each(WORKSPACE)],
        ["workspaces", each(WORKSPACE)],
        ["websites", each(WEBSITE)],
      ]);
      expect((await t.emails()).filter((email) => email.template === "line_bought").map((email) => email.params)).toEqual([expect.objectContaining({ workspaces: 2, websites: 1, amount: quote.today.total, days })]);

      const { renewal } = await get(a, "/lines");
      expect(renewal).toEqual(quote.next);

      // Paid ahead: the payment, its receipt and the bill all say the quoted amount, whatever the prices do after.
      await a.browser.post(`${base(a)}/subscription/next-period`).expect(200);
      expect(payments.calls.at(-1)).toMatchObject({ amount: quote.next.total });
      await t.prisma.addOnSetting.updateMany({ data: { linePrices: { workspaces: 99_900, websites: 99_900, aiCredits: 99_900 } } });
      expect((await get(a, "/lines")).renewal).toMatchObject({ total: quote.next.total, planAmount: 89_900, lines: quote.next.lines });

      t.clock.advance(period.endsAt.getTime() - t.clock.now().getTime() + 60_000);
      await t.app.get(Subscriptions).runRenewals();
      await a.browser.signInCustomer(a.owner.email);
      const now = await get(a, "/lines");
      expect(now.slots.map((slot: { feature: string }) => slot.feature)).toEqual(["workspaces", "websites"]);
      expect(now.credits.now).toEqual({ blocks: 1, credits: 500 });
    });

    it("is refused once the next period is paid or its payment waits, while the plan is ending, and with no plan", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const a = await subscribed(starter.id);
      const invalid = async () => expect((await quoteChange(a, {}, 409)).body.errorCode).toBe("subscription_state_invalid");
      await a.browser.post(`${base(a)}/subscription/cancel`).expect(200);
      await invalid();
      await a.browser.post(`${base(a)}/subscription/resume`).expect(200);
      await quoteChange(a, {});

      payments.willAnswer("pending");
      await a.browser.post(`${base(a)}/subscription/next-period`).expect(200);
      await invalid();
      expect((await get(a, "/lines")).renewal.total).toBe(PLAN);

      const free = await fx.account("owner-2@example.test", ["Test Business 2"]);
      expect((await quoteChange(free, {}, 409)).body.errorCode).toBe("subscription_state_invalid");
    });

    it("refuses what cannot be bought, and what is not a choice", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const a = await subscribed(starter.id);
      expect((await quoteChange(a, { packageId: key(), period: "month_1" }, 409)).body.errorCode).toBe("package_unavailable");
      for (const bad of [{ workspaces: 51 }, { websites: -1 }, { aiCredits: 1.5 }, { total: 1 }, { packageId: "starter" }]) await quoteChange(a, bad, 400);
      await t.setFlag("sites", false);
      expect((await quoteChange(a, { websites: 1 }, 403)).body.errorCode).toBe("sites_closed");
      await t.setFlag("add_ons", false);
      expect((await quoteChange(a, { workspaces: 1 }, 403)).body.errorCode).toBe("add_ons_closed");
      expect((await quoteChange(a, { aiCredits: 1 }, 403)).body.errorCode).toBe("add_ons_closed");
      // The plan alone can still be looked at.
      expect((await quoteChange(a, {})).body.data.credits).toEqual({ blocks: 0, offer: null, unavailable: "not_sold" });
    });

    it("a member may look at the numbers and change nothing; a stranger sees neither", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const a = await subscribed(starter.id);
      const member = await fx.member(a.accountId, [], "member-1@example.test", "admin");
      await quoteChange(a, { workspaces: 1 }, 200, member.browser);
      await member.browser.post(`${base(a)}/lines`, { workspaces: 1, purchaseKey: key() }).expect(403);
      const stranger = await fx.account("owner-3@example.test", ["Test Business 3"]);
      expect((await quoteChange(a, {}, 404, stranger.browser)).body.errorCode).toBe("not_found");
    });
  });

  it("the last seven days are said, from the day the first reminder goes out, until the next period is paid", async () => {
    const starter = await activePackage("starter", STARTER, PLAN);
    const a = await subscribed(starter.id);
    const soon = async () => (await get(a, "/subscription")).endsSoon;
    const { periodEndsAt } = await t.prisma.subscription.findFirstOrThrow();
    expect(await soon()).toBe(false);
    t.clock.advance(periodEndsAt!.getTime() - 7 * DAY - 60_000 - t.clock.now().getTime());
    await a.browser.signInCustomer(a.owner.email);
    expect(await soon()).toBe(false);
    t.clock.advance(60_000);
    expect(await soon()).toBe(true);
    await a.browser.post(`${base(a)}/subscription/next-period`).expect(200);
    expect(await soon()).toBe(false);
  });

  it("credits are low at a fifth of the month's allowance, lasting ones counted; with no plan only at none", async () => {
    const starter = await activePackage("starter", STARTER, PLAN);
    const a = await subscribed(starter.id);
    const spend = async (credits: number) => {
      const hold = await t.app.get(Credits).hold(a.accountId, credits, "test");
      await t.app.get(Credits).settle(hold, { credits, detail: {} });
      return (await get(a, "/usage")).credits;
    };
    expect(await spend(399)).toMatchObject({ monthly: 101, low: false });
    expect(await spend(1)).toMatchObject({ monthly: 100, low: true });
    await t.prisma.creditBalance.updateMany({ data: { packs: 1 } });
    expect((await get(a, "/usage")).credits.low).toBe(false);

    const free = await fx.account("owner-2@example.test", ["Test Business 2"]);
    expect((await get(free, "/usage")).credits).toMatchObject({ allowance: 0, low: true });
    await t.prisma.creditBalance.upsert({ where: { accountId: free.accountId }, create: { accountId: free.accountId, monthly: 0, packs: 5, updatedAt: t.clock.now() }, update: { packs: 5 } });
    expect((await get(free, "/usage")).credits.low).toBe(false);
  });

  describe("a plan chosen and not paid for", () => {
    const CHOICE = { packageKey: "starter", period: "month_1", workspaces: 1, websites: 1, creditBlocks: 2 };
    const TOTAL = PLAN + WORKSPACE + WEBSITE + 2 * BLOCK;
    const chosen = async (a: Account) => (await get(a, "/chosen-plan")).chosen;

    it("is kept once per account, priced again each time, and cleared by dismissing it", async () => {
      await activePackage("starter", STARTER, PLAN);
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      expect(await chosen(a)).toBeNull();
      const kept = (await a.browser.put(`${base(a)}/chosen-plan`, CHOICE).expect(200)).body.data.chosen;
      expect(kept).toMatchObject({ ...CHOICE, total: TOTAL, currency: "EGP", name: { en: "Test starter" } });
      expect(await chosen(a)).toEqual(kept);
      await t.prisma.packagePrice.updateMany({ data: { amount: PLAN + 100 } });
      expect(await chosen(a)).toMatchObject({ total: TOTAL + 100 });
      // Another choice takes its place.
      await a.browser.put(`${base(a)}/chosen-plan`, { packageKey: "starter", period: "month_1" }).expect(200);
      expect(await t.prisma.chosenPlan.count()).toBe(1);
      expect(await chosen(a)).toMatchObject({ workspaces: 0, creditBlocks: 0, total: PLAN + 100 });
      await a.browser.delete(`${base(a)}/chosen-plan`).expect(204);
      await a.browser.delete(`${base(a)}/chosen-plan`).expect(204);
      expect(await chosen(a)).toBeNull();
      expect(await t.prisma.chosenPlan.count()).toBe(0);
    });

    it("comes from the sign-up, through the email's link, and is over once paid", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const visitor = await newBrowser(t);
      await visitor.post("/v1/auth/register", { name: "Test Owner", email: "owner-9@example.test", password: PASSWORD, businessName: "Test Business 9", locale: "en", plan: CHOICE }).expect(204);
      const link = ((await t.emails()).find((email) => email.template === "verify_email")!.params as { link: string }).link;
      // Another device: a browser that never saw the landing.
      const browser = await newBrowser(t);
      const { accountId, plan } = (await browser.post("/v1/auth/email-verification", { token: link.split("#token=")[1]! }).expect(200)).body.data;
      expect(plan).toEqual(CHOICE);
      await browser.signInCustomer("owner-9@example.test");
      const a = { browser, accountId, owner: { email: "owner-9@example.test" } };
      expect(await chosen(a)).toMatchObject({ ...CHOICE, total: TOTAL });

      const lines = { workspaces: 1, websites: 1, aiCredits: 2 };
      await browser.post(`${base(a)}/subscription`, { packageId: starter.id, period: "month_1", lines, startKey: key() }).expect(201);
      expect((await get(a, "/payments"))[0].amount).toBe(TOTAL);
      expect(await t.prisma.chosenPlan.count()).toBe(0);
      expect(await chosen(a)).toBeNull();
      expect((await a.browser.put(`${base(a)}/chosen-plan`, CHOICE).expect(409)).body.errorCode).toBe("subscription_exists");
    });

    it("a sign-up with a plan nobody sells still opens the account, and nothing is offered to finish", async () => {
      const visitor = await newBrowser(t);
      await visitor.post("/v1/auth/register", { name: "Test Owner", email: "owner-9@example.test", password: PASSWORD, businessName: "Test Business 9", locale: "en", plan: { packageKey: "no-such-plan", period: "month_1" } }).expect(204);
      const link = ((await t.emails()).find((email) => email.template === "verify_email")!.params as { link: string }).link;
      const { accountId } = (await visitor.post("/v1/auth/email-verification", { token: link.split("#token=")[1]! }).expect(200)).body.data;
      await visitor.signInCustomer("owner-9@example.test");
      expect(await chosen({ browser: visitor, accountId, owner: { email: "" } })).toBeNull();
    });

    it("is not answered while it cannot be bought, and refused when tampered with", async () => {
      await activePackage("starter", STARTER, PLAN);
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      await a.browser.put(`${base(a)}/chosen-plan`, CHOICE).expect(200);
      for (const flag of ["customer_subscriptions", "add_ons", "sites"]) {
        await t.setFlag(flag, false);
        expect(await chosen(a)).toBeNull();
        await t.setFlag(flag, true);
      }
      expect(await chosen(a)).toMatchObject({ total: TOTAL });
      for (const bad of [{ ...CHOICE, workspaces: 51 }, { ...CHOICE, total: 1 }, { ...CHOICE, packageKey: "Not A Key" }, { packageKey: "starter" }]) await a.browser.put(`${base(a)}/chosen-plan`, bad).expect(400);
      expect((await a.browser.put(`${base(a)}/chosen-plan`, { ...CHOICE, packageKey: "nothing" }).expect(409)).body.errorCode).toBe("package_unavailable");
      expect(await chosen(a)).toMatchObject({ total: TOTAL });
    });

    it("is reminded of once, a day later, at today's price; never again after another choice", async () => {
      await activePackage("starter", STARTER, PLAN);
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      await a.browser.put(`${base(a)}/chosen-plan`, CHOICE).expect(200);
      const remind = () => t.app.get(ChosenPlans).sendReminders();
      const mails = async () => (await t.emails()).filter((email) => email.template === "plan_unfinished");
      expect(await remind()).toBe(0);
      await later(a, 1);
      // Not while it cannot be bought; the next run sends it.
      await t.setFlag("customer_subscriptions", false);
      expect(await remind()).toBe(0);
      await t.setFlag("customer_subscriptions", true);
      expect(await remind()).toBe(1);
      expect(await remind()).toBe(0);
      await a.browser.put(`${base(a)}/chosen-plan`, { packageKey: "starter", period: "month_1" }).expect(200);
      await later(a, 2);
      expect(await remind()).toBe(0);
      expect((await mails()).map((email) => email.params)).toEqual([expect.objectContaining({ packageName: "Test starter", extras: true, total: TOTAL, link: expect.stringContaining(`/accounts/${a.accountId}/billing`) })]);
    });

    it("is not reminded of once paid or dismissed, nor while the account is suspended", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const paid = await subscribed(starter.id);
      await t.prisma.chosenPlan.create({ data: { accountId: paid.accountId, ...CHOICE, period: "month_1", chosenAt: t.clock.now() } });
      const dismissed = await fx.account("owner-2@example.test", ["Test Business 2"]);
      await dismissed.browser.put(`${base(dismissed)}/chosen-plan`, CHOICE).expect(200);
      await dismissed.browser.delete(`${base(dismissed)}/chosen-plan`).expect(204);
      const stopped = await fx.account("owner-3@example.test", ["Test Business 3"]);
      await stopped.browser.put(`${base(stopped)}/chosen-plan`, CHOICE).expect(200);
      const staff = await t.prisma.staffUser.findFirstOrThrow();
      await t.prisma.accountSuspension.create({ data: { accountId: stopped.accountId, reason: "payment_issue", suspendedAt: t.clock.now(), suspendedById: staff.id } });
      t.clock.advance(2 * DAY);
      expect(await t.app.get(ChosenPlans).sendReminders()).toBe(0);
    });

    it("is the owner's alone, survives a cancelled first payment, and is deleted after 30 days", async () => {
      const starter = await activePackage("starter", STARTER, PLAN);
      const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
      await a.browser.put(`${base(a)}/chosen-plan`, CHOICE).expect(200);
      const member = await fx.member(a.accountId, [], "member-1@example.test", "admin");
      await member.browser.get(`${base(a)}/chosen-plan`).expect(403);
      await member.browser.put(`${base(a)}/chosen-plan`, CHOICE).expect(403);
      await member.browser.delete(`${base(a)}/chosen-plan`).expect(403);

      // While a first payment waits there is nothing to finish but that payment.
      const sub = await t.prisma.subscription.create({ data: { accountId: a.accountId, status: "pending_payment", packageId: starter.id, period: "month_1", startKey: key(), createdAt: t.clock.now() } });
      expect(await chosen(a)).toBeNull();
      await t.prisma.subscription.update({ where: { id: sub.id }, data: { status: "canceled", endReason: "payment_failed" } });
      expect(await chosen(a)).toMatchObject({ total: TOTAL });

      t.clock.advance(31 * DAY);
      const rule = { ...billingRules.find((each) => each.id === "billing.chosen_plans")!, module: "billing" };
      expect(await t.app.get(RetentionRunner, { strict: false }).run(rule, { mode: "live" })).toMatchObject({ status: "ok", rowsDeleted: 1 });
      expect(await t.prisma.chosenPlan.count()).toBe(0);
    });
  });
});
