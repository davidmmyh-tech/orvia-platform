import { SimulatedPaymentsProvider } from "@/infra/providers/payments/adapters/simulated-payments.adapter";
import { PAYMENT_ADAPTERS, type PaymentAdapters } from "@/infra/providers/payments/payment-provider.port";
import { PaymentEvents, periodEnd, Subscriptions } from "@/modules/core/billing/billing.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const DAY = 24 * 60 * 60 * 1000;
const LIMITS = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const sub = (accountId: string) => `/v1/accounts/${accountId}/subscription`;
const pays = (accountId: string) => `/v1/accounts/${accountId}/payments`;
let keys = 0;
const startKey = () => `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`;

describe("Subscriptions and payments (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let egypt: SimulatedPaymentsProvider;

  beforeAll(async () => {
    t = await createTestApp();
    egypt = t.app.get<PaymentAdapters>(PAYMENT_ADAPTERS).active as SimulatedPaymentsProvider;
  });
  beforeEach(async () => {
    await t.reset();
    await t.setFlag("customer_subscriptions", true);
    egypt.reset();
  });
  afterAll(() => t.app.close());

  /** An active package, straight into the database, with its prices per period. */
  async function activePackage(key: string, prices: { period: string; amount: number }[], limits: object = LIMITS) {
    // With its first version in the same write: the database checks the current version exists.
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
            name: { en: `Test ${key}`, ar: `اختبار ${key}` },
            description: { en: "A test package.", ar: "باقة اختبار." },
            limits,
            createdAt: t.clock.now(),
            prices: { create: prices.map((p) => ({ period: p.period as "month_1", amount: p.amount, currency: "EGP" as const })) },
          },
        },
      },
    });
  }

  /** A new version of a package with other prices or limits, as staff editing an active package make. */
  async function newVersion(packageId: string, prices: { period: string; amount: number }[], limits: object = LIMITS) {
    const pkg = await t.prisma.package.findUniqueOrThrow({ where: { id: packageId } });
    const version = pkg.currentVersion + 1;
    await t.prisma.packageVersion.create({
      data: {
        packageId,
        version,
        name: { en: `Test ${pkg.key}`, ar: `اختبار ${pkg.key}` },
        description: { en: "A test package.", ar: "باقة اختبار." },
        limits,
        createdAt: t.clock.now(),
        prices: { create: prices.map((p) => ({ period: p.period as "month_1", amount: p.amount, currency: "EGP" as const })) },
      },
    });
    await t.prisma.package.update({ where: { id: packageId }, data: { currentVersion: version } });
  }

  const starterPrices = [
    { period: "month_1", amount: 34_900 },
    { period: "month_12", amount: 349_000 },
  ];

  async function staffAdmin(role: "admin" | "editor" = "admin"): Promise<Browser> {
    await t.createStaff({ username: `test-${role}-1`, role });
    const browser = await newBrowser(t);
    await browser.signIn(`test-${role}-1`);
    return browser;
  }

  async function subscribed() {
    const a = await fx.account();
    const pkg = await activePackage("starter", starterPrices);
    const res = await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201);
    return { ...a, pkg, subscription: res.body.data, endsAt: new Date(res.body.data.currentPeriod.endsAt as string) };
  }

  /** Sessions end while the clock jumps months ahead: sign the owner in again. */
  async function again(a: { browser: Browser; owner: { email: string } }) {
    await a.browser.signInCustomer(a.owner.email);
    return a.browser;
  }

  const renewals = () => t.app.get(Subscriptions).runRenewals();
  const templates = async () => (await t.emails()).map((e) => e.template);

  describe("subscribing", () => {
    it("activates at once with the simulator, at the package's price", async () => {
      const a = await subscribed();
      expect(a.subscription).toMatchObject({
        status: "active",
        package: { key: "starter", name: { en: "Test starter" } },
        period: "month_1",
        simulated: true,
        checkoutUrl: null,
        currentPeriod: { number: 1, amount: 34_900, currency: "EGP", limits: LIMITS },
      });
      const [payment] = await t.prisma.payment.findMany();
      // The period starts when the payment is confirmed, and runs one calendar month.
      expect(a.subscription.currentPeriod.startsAt).toBe(payment!.settledAt!.toISOString());
      expect(a.subscription.currentPeriod.endsAt).toBe(periodEnd(payment!.settledAt!, "month_1").toISOString());
      expect(payment).toMatchObject({ kind: "charge", purpose: "subscription_start", provider: "simulated", status: "succeeded", amount: 34_900, currency: "EGP", simulated: true, receiptNumber: "2026-000001" });
      // Nothing about the card is kept: only the provider's ids (plan 13).
      expect(Object.keys(payment!).filter((key) => /card/i.test(key))).toEqual([]);
      expect(egypt.calls.at(-1)).toMatchObject({ operation: "checkout", paymentId: payment!.id });
      expect(await templates()).toContain("subscription_started");

      const me = (await a.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts[0]).toMatchObject({ subscription: { status: "active", packageKey: "starter", simulated: true } });
    });

    it("answers the same start key with the same subscription, and refuses a second live one", async () => {
      const a = await fx.account();
      const pkg = await activePackage("starter", starterPrices);
      const key = startKey();
      const first = (await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: key }).expect(201)).body.data;
      const again = (await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: key }).expect(201)).body.data;
      expect(again.id).toBe(first.id);
      expect(await t.prisma.payment.count()).toBe(1);
      const second = await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(409);
      expect(second.body.errorCode).toBe("subscription_exists");
    });

    it("answers a repeated start key whose payment failed with payment_failed, and a new key pays again", async () => {
      const a = await fx.account();
      const pkg = await activePackage("starter", starterPrices);
      const key = startKey();
      egypt.willAnswer("fail");
      expect((await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: key }).expect(402)).body.errorCode).toBe("payment_failed");
      expect((await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: key }).expect(402)).body.errorCode).toBe("payment_failed");
      expect(await t.prisma.payment.count()).toBe(1);
      const paid = (await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201)).body.data;
      expect(paid.status).toBe("active");
    });

    it("refuses a period not sold, a draft package, and everyone but the owner", async () => {
      const a = await fx.account();
      const pkg = await activePackage("starter", starterPrices);
      const draft = await activePackage("draft", starterPrices);
      await t.prisma.package.update({ where: { id: draft.id }, data: { status: "draft", publishedAt: null } });
      expect((await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_3", startKey: startKey() }).expect(409)).body.errorCode).toBe("package_unavailable");
      expect((await a.browser.post(sub(a.accountId), { packageId: draft.id, period: "month_1", startKey: startKey() }).expect(409)).body.errorCode).toBe("package_unavailable");

      const admin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      const member = await fx.member(a.accountId, [a.workspaces[0]!.id]);
      for (const browser of [admin.browser, member.browser]) {
        expect((await browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(403)).body.errorCode).toBe("forbidden");
        await browser.get(pays(a.accountId)).expect(403);
      }
      // Everyone sees the plan.
      expect((await member.browser.get(sub(a.accountId)).expect(200)).body.data).toMatchObject({ subscription: null, subscriptionsOpen: true, paymentsOpen: true, simulated: true });
    });

    it("refuses new subscriptions while the flag is off, and says so", async () => {
      const a = await fx.account();
      const pkg = await activePackage("starter", starterPrices);
      await t.setFlag("customer_subscriptions", false);
      expect((await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(403)).body.errorCode).toBe("subscriptions_closed");
      expect((await a.browser.get(sub(a.accountId)).expect(200)).body.data.subscriptionsOpen).toBe(false);
    });

    it("ends the subscription when the first payment fails, so the owner can try again", async () => {
      const a = await fx.account();
      const pkg = await activePackage("starter", starterPrices);
      egypt.willAnswer("fail");
      expect((await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(402)).body.errorCode).toBe("payment_failed");
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "canceled", endReason: "payment_failed" });
      expect(await t.prisma.payment.findFirst()).toMatchObject({ status: "failed", failureCode: "card_declined", receiptNumber: null });
      await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201);
    });

    it("keeps billing open while staff suspend the account", async () => {
      const a = await fx.account();
      const pkg = await activePackage("starter", starterPrices);
      await t.prisma.accountSuspension.create({ data: { accountId: a.accountId, reason: "payment_issue", suspendedAt: t.clock.now(), suspendedById: (await t.createStaff({ username: "s1" })).id } });
      await a.browser.get(`/v1/accounts/${a.accountId}/members`).expect(403);
      await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201);
      await a.browser.get(pays(a.accountId)).expect(200);
    });
  });

  describe("pending payments, events and reconciliation", () => {
    async function pending() {
      const a = await fx.account();
      const pkg = await activePackage("starter", starterPrices);
      egypt.willAnswer("pending");
      const res = await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201);
      expect(res.body.data.status).toBe("pending_payment");
      return { ...a, payment: await t.prisma.payment.findFirstOrThrow() };
    }

    const send = (event: { rawBody: Buffer; headers: Record<string, string | undefined> }, provider = "simulated") =>
      t.http().post(`/v1/payments/events/${provider}`).set(event.headers as Record<string, string>).set("content-type", "application/json").send(event.rawBody.toString());

    it("activates only when a signed event confirms, once however often it comes", async () => {
      const a = await pending();
      expect((await a.browser.get("/v1/auth/me")).body.data.accounts[0].subscription).toMatchObject({ status: "pending_payment" });
      egypt.settle(a.payment.providerPaymentId!, "succeeded");
      const event = egypt.event({ type: "payment", providerPaymentId: a.payment.providerPaymentId! }, "evt-1");
      await send(event).expect(204);
      await send(event).expect(204);
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "active" });
      expect(await t.prisma.subscriptionPeriod.count()).toBe(1);
      expect(await t.prisma.paymentEventReceipt.count()).toBe(1);
      expect((await templates()).filter((x) => x === "subscription_started")).toHaveLength(1);
    });

    it("gives the waiting first payment's page again: to a repeated start key and on the plan", async () => {
      const a = await fx.account();
      const pkg = await activePackage("starter", starterPrices);
      const key = startKey();
      egypt.willAnswer("pending");
      await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: key }).expect(201);
      // A real provider answers its page; the simulator has none.
      const page = "https://pay.example.test/c/1";
      await t.prisma.payment.updateMany({ data: { checkoutUrl: page } });
      const again = (await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: key }).expect(201)).body.data;
      expect(again).toMatchObject({ status: "pending_payment", checkoutUrl: page, nextPeriod: null });
      expect((await a.browser.get(sub(a.accountId)).expect(200)).body.data.subscription).toMatchObject({ checkoutUrl: page });
      expect(await t.prisma.payment.count()).toBe(1);
    });

    it("lets the owner give up on a first payment: the page closes, the plan ends, and they can subscribe again", async () => {
      const a = await pending();
      const res = await a.browser.post(`${sub(a.accountId)}/cancel-payment`).expect(200);
      expect(res.body.data).toMatchObject({ status: "canceled", endReason: "payment_failed", checkoutUrl: null });
      expect(egypt.calls.at(-1)).toMatchObject({ operation: "closeCheckout", paymentId: a.payment.providerPaymentId });
      expect(await t.prisma.payment.findFirstOrThrow()).toMatchObject({ status: "failed", failureCode: "checkout_canceled" });
      expect(await templates()).not.toContain("subscription_canceled");
      // Nothing is waiting any more: a second call is refused, and a new plan can be chosen.
      expect((await a.browser.post(`${sub(a.accountId)}/cancel-payment`).expect(409)).body.errorCode).toBe("subscription_state_invalid");
      const pkg = await t.prisma.package.findFirstOrThrow();
      expect((await a.browser.post(sub(a.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201)).body.data.status).toBe("active");
    });

    it("keeps a first payment made just before the owner gave up on it, and starts the plan", async () => {
      const a = await pending();
      egypt.settle(a.payment.providerPaymentId!, "succeeded");
      const res = await a.browser.post(`${sub(a.accountId)}/cancel-payment`).expect(200);
      expect(res.body.data.status).toBe("active");
      expect(await t.prisma.payment.findFirstOrThrow()).toMatchObject({ status: "succeeded" });
      expect(await t.prisma.subscriptionPeriod.count()).toBe(1);
    });

    it("refuses giving up on a payment to members, and when no first payment is waiting", async () => {
      const a = await pending();
      const member = await fx.member(a.accountId, [a.workspaces[0]!.id]);
      expect((await member.browser.post(`${sub(a.accountId)}/cancel-payment`).expect(403)).body.errorCode).toBe("forbidden");
      // A plan already active has no first payment waiting.
      const b = await fx.account("owner-2@example.test", ["Test Business 3"]);
      const pkg = await t.prisma.package.findFirstOrThrow();
      await b.browser.post(sub(b.accountId), { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201);
      expect((await b.browser.post(`${sub(b.accountId)}/cancel-payment`).expect(409)).body.errorCode).toBe("subscription_state_invalid");
    });

    it("refuses an unsigned or tampered event, and a provider no slot runs", async () => {
      const a = await pending();
      const event = egypt.event({ type: "payment", providerPaymentId: a.payment.providerPaymentId! });
      await send({ ...event, headers: { ...event.headers, "x-simulator-signature": "0".repeat(64) } }).expect(401);
      await send(event, "paymob").expect(404);
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "pending_payment" });
    });

    it("finds a payment whose event was lost, after 30 minutes", async () => {
      const a = await pending();
      egypt.settle(a.payment.providerPaymentId!, "succeeded");
      await t.app.get(PaymentEvents).reconcile();
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "pending_payment" });
      t.clock.advance(31 * 60 * 1000);
      expect(await t.app.get(PaymentEvents).reconcile()).toMatchObject({ checked: 1, settled: 1 });
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "active" });
    });

    it("checks a pending payment with its provider when the owner comes back to its page", async () => {
      const a = await pending();
      const first = (await a.browser.get(`${pays(a.accountId)}/${a.payment.id}`).expect(200)).body.data;
      expect(first).toMatchObject({ status: "pending" });
      egypt.settle(a.payment.providerPaymentId!, "succeeded");
      const back = (await a.browser.get(`${pays(a.accountId)}/${a.payment.id}`).expect(200)).body.data;
      expect(back).toMatchObject({ status: "succeeded", checkoutUrl: null, receiptNumber: expect.any(String) });
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "active" });
    });

    it("cancels a first payment never confirmed in 24 hours; a failed one changes nothing else", async () => {
      await pending();
      t.clock.advance(DAY + 1000);
      await renewals();
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "canceled", endReason: "payment_failed" });
      expect(await t.prisma.payment.findFirst()).toMatchObject({ status: "failed", failureCode: "not_confirmed" });
    });

    it("asks the provider before giving up on a payment: one paid at the last minute is kept", async () => {
      const a = await pending();
      t.clock.advance(DAY - 60_000);
      egypt.settle(a.payment.providerPaymentId!, "succeeded");
      t.clock.advance(2 * 60_000);
      await renewals();
      expect(await t.prisma.payment.findFirst()).toMatchObject({ status: "succeeded" });
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "active" });
    });

    it("sends the owner to the provider's page with the way back to the payment's own page", async () => {
      await pending();
      const payment = await t.prisma.payment.findFirstOrThrow();
      expect(egypt.calls.find((call) => call.operation === "checkout")).toMatchObject({ returnUrl: expect.stringMatching(new RegExp(`/accounts/${payment.accountId}/billing/payments/${payment.id}$`)), checkoutMinutes: 23 * 60 });
    });

    it("records a lost chargeback as a refund and ends the subscription", async () => {
      const a = await subscribed();
      const payment = await t.prisma.payment.findFirstOrThrow();
      await send(egypt.event({ type: "chargeback_lost", providerPaymentId: payment.providerPaymentId!, amount: payment.amount })).expect(204);
      expect(await t.prisma.payment.findFirst({ where: { kind: "refund" } })).toMatchObject({ refundOfId: payment.id, amount: 34_900 });
      expect(await t.prisma.subscription.findFirst({ where: { accountId: a.accountId } })).toMatchObject({ status: "canceled", endReason: "chargeback" });
    });
  });

  describe("paying each period", () => {
    const next = (accountId: string) => `${sub(accountId)}/next-period`;

    it("pays the next period ahead at the price in force then; it starts when the current one ends", async () => {
      const a = await subscribed();
      await newVersion(a.pkg.id, [{ period: "month_1", amount: 39_900 }]);
      t.clock.advance(10 * DAY);
      await again(a);
      const paid = (await a.browser.post(next(a.accountId)).expect(200)).body.data;
      expect(paid).toMatchObject({ status: "active", nextPeriod: "paid", currentPeriod: { number: 1, amount: 34_900 } });
      expect(egypt.calls.at(-1)).toMatchObject({ operation: "checkout", amount: 39_900 });
      expect(await t.prisma.payment.findFirst({ where: { purpose: "renewal" } })).toMatchObject({ status: "succeeded", amount: 39_900, receiptNumber: "2026-000002" });
      const receipt = (await t.emails()).find((e) => e.template === "payment_received")!;
      expect(receipt.params).toMatchObject({ startsOn: a.endsAt.toISOString(), endsOn: periodEnd(a.endsAt, "month_1").toISOString(), amount: 39_900 });
      // The receipt says the same dates before the period has its own row.
      const renewal = await t.prisma.payment.findFirstOrThrow({ where: { purpose: "renewal" } });
      expect((await a.browser.get(`${pays(a.accountId)}/${renewal.id}`).expect(200)).body.data).toMatchObject({ periodStartsAt: a.endsAt.toISOString(), periodEndsAt: periodEnd(a.endsAt, "month_1").toISOString() });

      // Its terms are fixed until it starts: no second payment, no change, no cancelling.
      for (const refused of [a.browser.post(next(a.accountId)), a.browser.post(`${sub(a.accountId)}/cancel`), a.browser.put(`${sub(a.accountId)}/scheduled-change`, { packageId: a.pkg.id, period: "month_1" })]) {
        expect((await refused.expect(409)).body.errorCode).toBe("subscription_state_invalid");
      }
      expect(await renewals()).toMatchObject({ renewed: 0, ended: 0 });
      expect(await t.prisma.subscriptionPeriod.count()).toBe(1);

      t.clock.advance(a.endsAt.getTime() - t.clock.now().getTime());
      expect(await renewals()).toMatchObject({ renewed: 1 });
      const periods = await t.prisma.subscriptionPeriod.findMany({ orderBy: { number: "asc" } });
      expect(periods.map((p) => [p.number, p.amount])).toEqual([
        [1, 34_900],
        [2, 39_900],
      ]);
      expect(periods[1]!.startsAt).toEqual(a.endsAt);
      expect((await (await again(a)).get(sub(a.accountId)).expect(200)).body.data.subscription).toMatchObject({ nextPeriod: null, currentPeriod: { number: 2 } });
      expect(await renewals()).toMatchObject({ renewed: 0 });
    });

    it("ends the plan when the next period was not paid by the end, with no grace", async () => {
      const a = await subscribed();
      t.clock.advance(a.endsAt.getTime() - t.clock.now().getTime());
      expect(await renewals()).toMatchObject({ ended: 1, renewed: 0 });
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "canceled", endReason: "renewal_unpaid" });
      expect((await t.emails()).find((e) => e.template === "subscription_canceled")?.params).toMatchObject({ reason: "renewal_unpaid" });
      expect(await t.prisma.payment.count({ where: { purpose: "renewal" } })).toBe(0);
    });

    it("reminds the owner 7 days and 1 day before the end, once each, with the amount; not once it is paid", async () => {
      const a = await subscribed();
      const reminders = async () => (await t.emails()).filter((e) => e.template === "renewal_due");
      t.clock.advance(a.endsAt.getTime() - 8 * DAY - t.clock.now().getTime());
      await renewals();
      expect(await reminders()).toHaveLength(0);
      t.clock.advance(DAY + 60_000);
      await renewals();
      await renewals();
      expect((await reminders()).map((e) => e.params)).toEqual([expect.objectContaining({ last: false, total: 34_900, endsOn: a.endsAt.toISOString() })]);
      t.clock.advance(6 * DAY);
      await renewals();
      await renewals();
      expect((await reminders()).map((e) => (e.params as { last: boolean }).last)).toEqual([false, true]);

      const b = await fx.account("owner-2@example.test");
      await b.browser.post(sub(b.accountId), { packageId: a.pkg.id, period: "month_1", startKey: startKey() }).expect(201);
      await b.browser.post(next(b.accountId)).expect(200);
      const bEnds = new Date((await t.prisma.subscription.findFirstOrThrow({ where: { accountId: b.accountId } })).periodEndsAt!);
      t.clock.advance(bEnds.getTime() - DAY / 2 - t.clock.now().getTime());
      await renewals();
      expect(await reminders()).toHaveLength(2);
    });

    it("changes nothing when a payment for the next period fails: the owner pays again", async () => {
      const a = await subscribed();
      egypt.willAnswer("fail");
      expect((await a.browser.post(next(a.accountId)).expect(402)).body.errorCode).toBe("payment_failed");
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "active" });
      expect((await a.browser.post(next(a.accountId)).expect(200)).body.data.nextPeriod).toBe("paid");
    });

    it("answers a payment still pending again instead of paying twice; confirmed after the end, it starts then", async () => {
      const a = await subscribed();
      t.clock.advance(a.endsAt.getTime() - 60 * 60_000 - t.clock.now().getTime());
      const browser = await again(a);
      egypt.willAnswer("pending");
      expect((await browser.post(next(a.accountId)).expect(200)).body.data.nextPeriod).toBe("pending");
      expect((await browser.post(next(a.accountId)).expect(200)).body.data.nextPeriod).toBe("pending");
      expect(egypt.calls.filter((c) => c.operation === "checkout")).toHaveLength(2);
      const payment = await t.prisma.payment.findFirstOrThrow({ where: { purpose: "renewal" } });

      t.clock.advance(a.endsAt.getTime() + 60_000 - t.clock.now().getTime());
      expect(await renewals()).toMatchObject({ waiting: 1, ended: 0 });
      egypt.settle(payment.providerPaymentId!, "succeeded");
      await t.app.get(Subscriptions).settleAndApply(payment.id, { status: "succeeded", providerPaymentId: payment.providerPaymentId! });
      const periods = await t.prisma.subscriptionPeriod.findMany({ orderBy: { number: "asc" } });
      expect(periods).toHaveLength(2);
      expect(periods[1]!.startsAt).toEqual(a.endsAt);
    });

    it("ends the plan when a pending payment for the next period is never confirmed", async () => {
      const a = await subscribed();
      t.clock.advance(a.endsAt.getTime() - DAY / 2 - t.clock.now().getTime());
      egypt.willAnswer("pending");
      await (await again(a)).post(next(a.accountId)).expect(200);
      t.clock.advance(DAY / 2 + 60 * 60_000);
      expect(await renewals()).toMatchObject({ waiting: 1 });
      t.clock.advance(DAY / 2);
      expect(await renewals()).toMatchObject({ ended: 1 });
      expect(await t.prisma.payment.findFirst({ where: { purpose: "renewal" } })).toMatchObject({ status: "failed", failureCode: "not_confirmed" });
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "canceled", endReason: "renewal_unpaid" });
    });

    it("refunding a period paid ahead only voids it: the current period runs on", async () => {
      const a = await subscribed();
      await a.browser.post(next(a.accountId)).expect(200);
      const payment = await t.prisma.payment.findFirstOrThrow({ where: { purpose: "renewal" } });
      const asked = (await a.browser.post(`${pays(a.accountId)}/${payment.id}/refund-request`, { reason: "Paid too early." }).expect(201)).body.data;
      const admin = await staffAdmin();
      await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: payment.amount }).expect(200);
      expect((await a.browser.get(sub(a.accountId)).expect(200)).body.data.subscription).toMatchObject({ status: "active", nextPeriod: null });
      t.clock.advance(a.endsAt.getTime() - t.clock.now().getTime());
      expect(await renewals()).toMatchObject({ ended: 1 });
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ endReason: "renewal_unpaid" });
    });

    it("applies a scheduled change when the next period is paid, and the new package's limits with it", async () => {
      const a = await subscribed();
      const pro = await activePackage("pro", [{ period: "month_12", amount: 900_000 }], { ...LIMITS, workspaces: { unlimited: true } });
      const changed = (await a.browser.put(`${sub(a.accountId)}/scheduled-change`, { packageId: pro.id, period: "month_12" }).expect(200)).body.data;
      expect(changed.scheduledChange).toMatchObject({ package: { key: "pro" }, period: "month_12" });
      await a.browser.post(next(a.accountId)).expect(200);
      expect(egypt.calls.at(-1)).toMatchObject({ operation: "checkout", amount: 900_000 });
      t.clock.advance(31 * DAY);
      await renewals();
      const after = (await (await again(a)).get(sub(a.accountId)).expect(200)).body.data.subscription;
      expect(after).toMatchObject({ package: { key: "pro" }, period: "month_12", scheduledChange: null, currentPeriod: { number: 2, amount: 900_000, limits: { workspaces: { unlimited: true } } } });
    });

    it("ends at period end when canceled; resuming undoes it before then; an ending plan cannot be paid ahead", async () => {
      const a = await subscribed();
      const pro = await activePackage("pro", [{ period: "month_1", amount: 90_000 }]);
      await a.browser.put(`${sub(a.accountId)}/scheduled-change`, { packageId: pro.id, period: "month_1" }).expect(200);
      const canceled = (await a.browser.post(`${sub(a.accountId)}/cancel`).expect(200)).body.data;
      expect(canceled).toMatchObject({ status: "active", cancelAtPeriodEnd: true, scheduledChange: null });
      expect((await a.browser.put(`${sub(a.accountId)}/scheduled-change`, { packageId: pro.id, period: "month_1" }).expect(409)).body.errorCode).toBe("subscription_state_invalid");
      expect((await a.browser.post(next(a.accountId)).expect(409)).body.errorCode).toBe("subscription_state_invalid");
      expect((await a.browser.post(`${sub(a.accountId)}/resume`).expect(200)).body.data.cancelAtPeriodEnd).toBe(false);
      expect((await a.browser.post(`${sub(a.accountId)}/resume`).expect(409)).body.errorCode).toBe("subscription_state_invalid");
      await a.browser.post(`${sub(a.accountId)}/cancel`).expect(200);
      t.clock.advance(31 * DAY);
      expect(await renewals()).toMatchObject({ ended: 1, renewed: 0 });
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "canceled", endReason: "canceled_by_owner" });
      expect(await templates()).toContain("subscription_canceled");
    });

    it("pays into the replacement of an archived package, and ends when there is none, telling the owner first", async () => {
      const a = await subscribed();
      const replacement = await activePackage("next", [{ period: "month_1", amount: 44_900 }]);
      await t.prisma.package.update({ where: { id: a.pkg.id }, data: { status: "archived", archivedAt: t.clock.now(), replacementId: replacement.id } });
      await a.browser.post(next(a.accountId)).expect(200);
      t.clock.advance(31 * DAY);
      await renewals();
      const browser = await again(a);
      expect((await browser.get(sub(a.accountId))).body.data.subscription).toMatchObject({ status: "active", package: { key: "next" }, currentPeriod: { amount: 44_900 } });

      await t.prisma.package.update({ where: { id: replacement.id }, data: { status: "archived", archivedAt: t.clock.now() } });
      expect((await browser.post(next(a.accountId)).expect(409)).body.errorCode).toBe("package_unavailable");
      t.clock.advance(24 * DAY);
      await renewals();
      expect(await templates()).toContain("subscription_ending");
      t.clock.advance(7 * DAY);
      await renewals();
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "canceled", endReason: "package_ended" });
    });

    it("cancels the subscription at once when the owner deletes the account", async () => {
      const a = await subscribed();
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      expect(await t.prisma.subscription.findFirst()).toMatchObject({ status: "canceled", endReason: "account_deleted" });
      expect((await a.browser.get(sub(a.accountId)).expect(200)).body.data.subscription.status).toBe("canceled");
      await a.browser.get(pays(a.accountId)).expect(200);
      await a.browser.post(sub(a.accountId), { packageId: a.pkg.id, period: "month_1", startKey: startKey() }).expect(403);
    });
  });

  describe("receipts and refunds", () => {
    it("shows the owner a receipt with the VAT note", async () => {
      const a = await subscribed();
      await t.prisma.vatNote.create({ data: { note: { en: "Prices include VAT.", ar: "الأسعار شاملة الضريبة." }, updatedAt: t.clock.now() } });
      const [payment] = (await a.browser.get(pays(a.accountId)).expect(200)).body.data;
      const receipt = (await a.browser.get(`${pays(a.accountId)}/${payment.id}`).expect(200)).body.data;
      expect(receipt).toMatchObject({ receiptNumber: `${t.clock.now().getUTCFullYear()}-000001`, amount: 34_900, simulated: true, packageName: { en: "Test starter" }, period: "month_1", vatNote: { en: "Prices include VAT." } });
      const other = await fx.account("owner-2@example.test");
      await other.browser.get(`${pays(other.accountId)}/${payment.id}`).expect(404);
    });

    it("refunds only on a staff decision, through the slot that took it, and ends the subscription", async () => {
      const a = await subscribed();
      const payment = await t.prisma.payment.findFirstOrThrow();
      const asked = (await a.browser.post(`${pays(a.accountId)}/${payment.id}/refund-request`, { reason: "We stopped using it." }).expect(201)).body.data;
      expect((await a.browser.post(`${pays(a.accountId)}/${payment.id}/refund-request`, { reason: "Again." }).expect(409)).body.errorCode).toBe("refund_request_open");
      expect(await t.prisma.payment.count({ where: { kind: "refund" } })).toBe(0);
      expect(await templates()).toContain("refund_requested");

      const editor = await staffAdmin("editor");
      await editor.get("/v1/admin/refund-requests").expect(403);
      const admin = await staffAdmin();
      const [listed] = (await admin.get("/v1/admin/refund-requests").expect(200)).body.data;
      expect(listed).toMatchObject({ id: asked.id, status: "requested", paid: 34_900, currency: "EGP" });
      const detail = (await admin.get(`/v1/admin/refund-requests/${asked.id}`).expect(200)).body.data;
      expect(detail).toMatchObject({ refundable: 34_900, subscriptionStatus: "active", period: { used: 0 } });

      expect((await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: 34_901 }).expect(409)).body.errorCode).toBe("refund_too_large");
      const done = (await admin.post(`/v1/admin/refund-requests/${asked.id}/approve`, { amount: 20_000 }).expect(200)).body.data;
      expect(done).toMatchObject({ status: "refunded", amount: 20_000, refundable: 14_900, subscriptionStatus: "canceled" });
      expect(egypt.calls.at(-1)).toMatchObject({ operation: "refund", paymentId: payment.providerPaymentId, amount: 20_000 });
      expect(await t.prisma.payment.findFirst({ where: { kind: "refund" } })).toMatchObject({ refundOfId: payment.id, amount: 20_000, receiptNumber: `${t.clock.now().getUTCFullYear()}-000002` });
      expect(await t.prisma.auditEvent.findFirst({ where: { action: "refund_request.approved" } })).toMatchObject({ targetId: asked.id, after: { amount: 20_000, currency: "EGP" } });
      expect(await templates()).toEqual(expect.arrayContaining(["refund_refunded", "subscription_canceled"]));
      expect((await admin.post(`/v1/admin/refund-requests/${asked.id}/refuse`, { reason: "Late." }).expect(409)).body.errorCode).toBe("conflict");
    });

    it("refusing changes nothing but the request, and never tells the owner staff's reason", async () => {
      const a = await subscribed();
      const payment = await t.prisma.payment.findFirstOrThrow();
      const asked = (await a.browser.post(`${pays(a.accountId)}/${payment.id}/refund-request`, { reason: "Please." }).expect(201)).body.data;
      const admin = await staffAdmin();
      const done = (await admin.post(`/v1/admin/refund-requests/${asked.id}/refuse`, { reason: "The period was fully used." }).expect(200)).body.data;
      expect(done).toMatchObject({ status: "refused", staffReason: "The period was fully used.", subscriptionStatus: "active", decidedBy: "Test test-admin-1" });
      const refused = (await t.emails()).find((e) => e.template === "refund_refused")!;
      expect(JSON.stringify(refused)).not.toContain("fully used");
      expect((await a.browser.get(pays(a.accountId))).body.data[0].refundRequest).toMatchObject({ status: "refused" });
    });
  });

  describe("records and numbers", () => {
    it("keeps payments append-only in the database", async () => {
      await subscribed();
      const payment = await t.prisma.payment.findFirstOrThrow();
      await expect(t.prisma.payment.delete({ where: { id: payment.id } })).rejects.toThrow();
      await expect(t.prisma.payment.update({ where: { id: payment.id }, data: { amount: 1 } })).rejects.toThrow();
      await expect(t.prisma.payment.update({ where: { id: payment.id }, data: { status: "failed" } })).rejects.toThrow();
    });

    it("lists payments for staff, and totals revenue per currency", async () => {
      await subscribed();
      const other = await fx.account("owner-2@example.test");
      const pkg = await t.prisma.package.findFirstOrThrow();
      await other.browser.post(sub(other.accountId), { packageId: pkg.id, period: "month_12", startKey: startKey() }).expect(201);
      const admin = await staffAdmin();
      const page = (await admin.get("/v1/admin/payments?provider=simulated").expect(200)).body.data;
      expect(page).toMatchObject({ total: 2, items: [{ currency: "EGP", amount: 349_000, simulated: true, accountId: other.accountId }, { amount: 34_900 }] });
      expect(page.items[0]).not.toHaveProperty("slot");
      const overview = (await admin.get("/v1/admin/billing/overview").expect(200)).body.data;
      expect(overview).toMatchObject({ active: 2, pastDue: 0, stuckPayments: 0, openRefundRequests: 0 });
      expect(overview.revenue.map((r: { currency: string; values: number[] }) => [r.currency, r.values.reduce((s, v) => s + v, 0)])).toEqual([
        ["EGP", 383_900],
      ]);
      expect(overview.series.find((s: { name: string }) => s.name === "payments_succeeded").values.at(-1)).toBe(2);
      const billing = (await admin.get(`/v1/admin/customer-accounts/${other.accountId}/billing`).expect(200)).body.data;
      expect(billing).toMatchObject({ subscription: { status: "active" } });
      expect(billing).not.toHaveProperty("billingCountry");
      expect(billing).not.toHaveProperty("savedCards");
    });
  });
});
