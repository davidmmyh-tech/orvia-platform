import { Subscriptions } from "@/modules/core/billing/billing.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
type Account = { browser: Browser; accountId: string; owner: { email: string } };
const DAY = 24 * 60 * 60 * 1000;
const PLAN = 34_900;
const WORKSPACE = 19_900;
const WEBSITE = 29_900;
const BLOCK = 9_900;
const limit = (max: number) => ({ unlimited: false, max });
let keys = 0;
const key = () => `00000000-0000-4000-b000-${String(++keys).padStart(12, "0")}`;

/** docs/features/billing/given-plans.md */
describe("Plans staff give (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  let packageId: string;
  const fx = accountsFixtures(() => t);

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    // `customer_subscriptions` stays off: it is about owners buying, never about staff giving.
    for (const flag of ["add_ons", "sites", "customer_signup"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/add-on-prices", { revision: 0, prices: { users: null, aiCredits: null }, creditPackSize: null, linePrices: { workspaces: WORKSPACE, websites: WEBSITE, aiCredits: BLOCK }, creditBlockSize: 500 }).expect(200);
    const pkg = await t.prisma.package.create({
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
            name: { en: "Test starter", ar: "باقة الاختبار" },
            description: { en: "A test package.", ar: "باقة اختبار." },
            limits: { users: limit(3), workspaces: limit(1), aiCredits: limit(500), storageMb: limit(1024) },
            createdAt: t.clock.now(),
            prices: { create: [{ period: "month_1", amount: PLAN, currency: "EGP" }] },
          },
        },
      },
    });
    packageId = pkg.id;
  });
  afterAll(() => t.app.close());

  const url = (accountId: string, path = "") => `/v1/admin/customer-accounts/${accountId}/given-plan${path}`;
  const plan = (extra: object = {}) => ({ packageId, period: "month_1", startKey: key(), reason: "Pilot customer", ...extra });
  const give = async (accountId: string, extra: object = {}, status = 200, by = admin) => (await by.post(url(accountId), plan(extra)).expect(status)).body;
  const get = async (a: Account, path: string) => (await a.browser.get(`/v1/accounts/${a.accountId}${path}`).expect(200)).body.data;
  const templates = async () => (await t.emails()).map((email) => email.template);

  it("quotes the normal price, then gives the plan and what is added to it at once, free", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const lines = { workspaces: 1, websites: 1, aiCredits: 2 };
    const total = PLAN + WORKSPACE + WEBSITE + 2 * BLOCK;
    const quote = (await admin.post(url(a.accountId, "/quote"), { packageId, period: "month_1", lines }).expect(200)).body.data;
    expect(quote).toMatchObject({ planAmount: PLAN, total });
    expect(await t.prisma.subscription.count()).toBe(0);

    const billing = (await give(a.accountId, { lines, message: "Enjoy." })).data;
    expect(billing).toMatchObject({
      subscription: { status: "active", simulated: false, currentPeriod: { number: 1, amount: 0, given: true } },
      givenPlan: { reason: "Pilot customer", canEnd: true },
      payments: [],
    });

    const usage = await get(a, "/usage");
    expect(usage.credits.monthly).toBe(500 + 2 * 500);
    const { slots, credits, renewal } = await get(a, "/lines");
    expect(slots.map((slot: { feature: string }) => slot.feature).sort()).toEqual(["websites", "workspaces"]);
    expect(credits.now).toEqual({ blocks: 2, credits: 1_000 });
    // What the owner will be asked for next is the normal price.
    expect(renewal.planAmount).toBe(PLAN);

    // No payment for anyone to see, no receipt, nothing in the numbers.
    expect(await get(a, "/payments")).toEqual([]);
    const row = await t.prisma.payment.findFirstOrThrow();
    expect(row).toMatchObject({ amount: 0, receiptNumber: null, status: "succeeded" });
    await a.browser.get(`/v1/accounts/${a.accountId}/payments/${row.id}`).expect(404);
    await a.browser.post(`/v1/accounts/${a.accountId}/payments/${row.id}/refund-request`, { reason: "test reason" }).expect(404);
    expect((await admin.get("/v1/admin/payments").expect(200)).body.data.total).toBe(0);
    const overview = (await admin.get("/v1/admin/billing/overview").expect(200)).body.data;
    expect(overview).toMatchObject({ active: 1, revenue: [] });

    const mail = (await t.emails()).filter((email) => email.template === "plan_given");
    expect(mail.map((email) => email.params)).toEqual([expect.objectContaining({ packageName: "Test starter", message: "Enjoy." })]);
    expect(await templates()).not.toContain("subscription_started");
    const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account.plan_given" } });
    expect(event).toMatchObject({ targetId: a.accountId, after: { packageId, period: "month_1", ...lines, worth: total, reason: "Pilot customer", withMessage: true } });
    expect(JSON.stringify(event.after)).not.toContain("Enjoy.");
  });

  it("gives once for one key, and nothing to an account that has a plan", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const startKey = key();
    await give(a.accountId, { startKey });
    await give(a.accountId, { startKey });
    expect(await t.prisma.subscription.count()).toBe(1);
    expect(await t.prisma.auditEvent.count({ where: { action: "account.plan_given" } })).toBe(1);
    expect((await give(a.accountId, {}, 409)).errorCode).toBe("subscription_exists");
  });

  it("locks what there is no room for, keeping the workspaces staff chose", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1", "Test Business 2"]);
    const second = await t.prisma.workspace.findFirstOrThrow({ where: { accountId: a.accountId, name: "Test Business 2" } });
    await give(a.accountId, { keepWorkspaceIds: [second.id] });
    const { renewal } = await get(a, "/lines");
    expect(renewal.workspaces.filter((w: { stays: boolean }) => w.stays).map((w: { name: string }) => w.name)).toEqual(["Test Business 2"]);
  });

  it("asks the owner for the normal price at its end, goes on when paid and ends when not", async () => {
    await t.setFlag("customer_subscriptions", true);
    const paying = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const leaving = await fx.account("owner-2@example.test", ["Test Business 2"]);
    await give(paying.accountId, { lines: { workspaces: 0, websites: 0, aiCredits: 1 } });
    await give(leaving.accountId);
    const period = await t.prisma.subscriptionPeriod.findFirstOrThrow();
    t.clock.advance(period.endsAt.getTime() - t.clock.now().getTime() - 6 * DAY);
    await t.app.get(Subscriptions).runRenewals();
    expect((await t.emails()).filter((email) => email.template === "renewal_due").map((email) => (email.params as { total: number }).total).sort()).toEqual([PLAN, PLAN + BLOCK].sort());

    await paying.browser.signInCustomer(paying.owner.email);
    await paying.browser.post(`/v1/accounts/${paying.accountId}/subscription/next-period`).expect(200);
    await admin.signIn("test-admin-1");
    // Paid for the next period: ending it is a refund's to do.
    expect((await admin.post(url(paying.accountId, "/end"), { reason: "test reason" }).expect(409)).body.errorCode).toBe("subscription_state_invalid");
    t.clock.advance(7 * DAY);
    await t.app.get(Subscriptions).runRenewals();

    await paying.browser.signInCustomer(paying.owner.email);
    expect((await get(paying, "/subscription")).subscription).toMatchObject({ status: "active", currentPeriod: { number: 2, amount: PLAN, given: false } });
    expect((await get(paying, "/payments")).map((payment: { amount: number }) => payment.amount)).toEqual([PLAN + BLOCK]);
    await leaving.browser.signInCustomer(leaving.owner.email);
    expect((await get(leaving, "/subscription")).subscription).toMatchObject({ status: "canceled", endReason: "renewal_unpaid" });
  });

  it("is ended early by staff: the owner is told, and the reason is only in the audit record", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    await give(a.accountId);
    const ended = (await admin.post(url(a.accountId, "/end"), { reason: "Pilot is over" }).expect(200)).body.data;
    expect(ended).toMatchObject({ subscription: { status: "canceled", endReason: "ended_by_staff" }, givenPlan: { canEnd: false } });
    const mail = (await t.emails()).find((email) => email.template === "subscription_canceled")!;
    expect(mail.params).toMatchObject({ reason: "ended_by_staff" });
    expect(JSON.stringify(mail.params)).not.toContain("Pilot is over");
    expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account.plan_ended" } })).toMatchObject({ after: { reason: "Pilot is over" } });
    expect((await admin.post(url(a.accountId, "/end"), { reason: "Pilot is over" }).expect(409)).body.errorCode).toBe("subscription_state_invalid");
    // The account can be given another.
    await give(a.accountId);
  });

  it("does not end a plan the owner paid for", async () => {
    await t.setFlag("customer_subscriptions", true);
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId, period: "month_1", startKey: key() }).expect(201);
    expect((await admin.post(url(a.accountId, "/end"), { reason: "test reason" }).expect(409)).body.errorCode).toBe("subscription_state_invalid");
    expect((await admin.get(`/v1/admin/customer-accounts/${a.accountId}/billing`).expect(200)).body.data.givenPlan).toBeNull();
  });

  it("is refused without a reason, for an unknown account, for one being deleted, and to anyone but a staff admin", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    expect((await give(a.accountId, { reason: "" }, 400)).errorCode).toBe("validation_failed");
    expect((await give(key(), {}, 404)).errorCode).toBe("not_found");
    expect((await give(a.accountId, { period: "month_12" }, 409)).errorCode).toBe("package_unavailable");
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    const editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    await give(a.accountId, {}, 403, editor);
    await editor.post(url(a.accountId, "/quote"), { packageId, period: "month_1" }).expect(403);
    await editor.post(url(a.accountId, "/end"), { reason: "test reason" }).expect(403);
    await a.browser.post(url(a.accountId), plan()).expect(401);

    await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
    expect((await give(a.accountId, {}, 403)).errorCode).toBe("account_pending_deletion");
    expect(await t.prisma.subscription.count()).toBe(0);
  });
});
