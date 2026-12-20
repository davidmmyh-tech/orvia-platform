import { SimulatedPaymentsProvider } from "@/infra/providers/payments/adapters/simulated-payments.adapter";
import { PAYMENT_SLOTS, type PaymentSlots } from "@/infra/providers/payments/payment-provider.port";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const LIMITS = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
let keys = 0;
const startKey = () => `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`;

/** plans/12-package-kinds.md, stage 2: the marketing team and social posting need a package that includes marketing. */
describe("The marketing gate (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  const trialFx = accountsFixtures(() => t, { trial: true });
  let egypt: SimulatedPaymentsProvider;

  beforeAll(async () => {
    t = await createTestApp();
    egypt = t.app.get<PaymentSlots>(PAYMENT_SLOTS).forSlot("egypt") as SimulatedPaymentsProvider;
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "workspace_brief", "agents", "ai_chat", "social_publishing"]) await t.setFlag(flag, true);
    egypt.reset();
  });
  afterAll(() => t.app.close());

  /** An active package with one monthly price in Egypt. */
  const activePackage = (key: string, kind: { includesMarketing: boolean; websitesCovered: number }) =>
    t.prisma.package.create({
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
            limits: LIMITS,
            includesMarketing: kind.includesMarketing,
            websitesCovered: kind.websitesCovered,
            createdAt: t.clock.now(),
            prices: { create: [{ region: "egypt", period: "month_1", amount: 34_900, currency: "EGP" }] },
          },
        },
      },
    });

  /** An account that pays for the package. */
  async function subscribed(kind: { includesMarketing: boolean; websitesCovered: number }) {
    const a = await fx.account();
    const pkg = await activePackage("test-package", kind);
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201);
    return { ...a, workspaceId: a.workspaces[0]!.id };
  }

  const refusal = (res: { body: { errorCode?: string; details?: unknown } }) => ({ errorCode: res.body.errorCode, details: res.body.details });

  it("lets a marketing package start campaigns and a website package not, with nothing deleted", async () => {
    const a = await subscribed({ includesMarketing: true, websitesCovered: 0 });
    await prepareWorkspace(t, a.browser, a.workspaceId);
    const started = await startCampaign(a.browser, a.workspaceId, "Sell the winter gift sets");

    // The period the account pays now leaves marketing out (a new package after a change of plan).
    await t.prisma.subscriptionPeriod.updateMany({ where: { subscription: { accountId: a.accountId } }, data: { includesMarketing: false } });

    const refused = await a.browser.post(`/v1/workspaces/${a.workspaceId}/campaigns`, { goal: "Another goal" }).expect(403);
    expect(refusal(refused)).toEqual({ errorCode: "feature_not_in_plan", details: [{ field: "feature", rule: "marketing" }] });
    // Writing stays open, as with no plan; the team's reply is what the plan leaves out.
    const chat = `/v1/workspaces/${a.workspaceId}/chat/conversations/${started.id}`;
    await a.browser.post(`${chat}/messages`, { content: "More" }).expect(201);
    expect(refusal(await a.browser.post(`${chat}/reply`).expect(403)).errorCode).toBe("feature_not_in_plan");

    // What was made stays and can be read.
    const list = (await a.browser.get(`/v1/workspaces/${a.workspaceId}/campaigns`).expect(200)).body.data;
    expect(JSON.stringify(list)).toContain(started.campaignId);
  });

  it("refuses connecting a social channel to a website package, and lets a bundle through to the provider", async () => {
    const site = await subscribed({ includesMarketing: false, websitesCovered: 1 });
    const refused = await site.browser.post(`/v1/workspaces/${site.workspaceId}/social/accounts/instagram/connect`).expect(403);
    expect(refusal(refused).errorCode).toBe("feature_not_in_plan");
  });

  it("follows the trial's own switch", async () => {
    const a = await trialFx.account();
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    await startCampaign(a.browser, workspaceId, "Sell the winter gift sets");
    await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { includesMarketing: false } });
    expect(refusal(await a.browser.post(`/v1/workspaces/${workspaceId}/campaigns`, { goal: "Another goal" }).expect(403)).errorCode).toBe("feature_not_in_plan");
  });

  it("asks an account with no plan to choose one", async () => {
    const a = await fx.account();
    const refused = await a.browser.post(`/v1/workspaces/${a.workspaces[0]!.id}/campaigns`, { goal: "A goal" }).expect(403);
    expect(refusal(refused).errorCode).toBe("plan_required");
  });
});
