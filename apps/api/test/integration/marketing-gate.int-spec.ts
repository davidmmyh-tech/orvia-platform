import { PostPublisher } from "@/modules/core/social/social.module";
import { TaskRunner } from "@/modules/core/team/team.module";
import { SimulatedPaymentsProvider } from "@/infra/providers/payments/adapters/simulated-payments.adapter";
import { PAYMENT_ADAPTERS, type PaymentAdapters } from "@/infra/providers/payments/payment-provider.port";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const LIMITS = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
/** The simulated model costs a micro-dollar a token both ways; one credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const TASKS = [{ role: "copywriter", what: "A landing page for the gift sets", products: [], waitsFor: null }];
const MINUTE = 60_000;
let keys = 0;
const startKey = () => `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`;

/**
 * billing/free-account.md: going live is what a plan unlocks. Connecting a social account and
 * posting need a plan that includes marketing; the AI team and saving posts are open to everyone.
 */
describe("The marketing gate (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let egypt: SimulatedPaymentsProvider;

  beforeAll(async () => {
    t = await createTestApp();
    egypt = t.app.get<PaymentAdapters>(PAYMENT_ADAPTERS).active as SimulatedPaymentsProvider;
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "workspace_brief", "agents", "ai_chat", "social_publishing"]) await t.setFlag(flag, true);
    egypt.reset();
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    const admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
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
            prices: { create: [{ period: "month_1", amount: 34_900, currency: "EGP" }] },
          },
        },
      },
    });

  /** An account that pays for the package. */
  async function subscribed(kind: { includesMarketing: boolean; websitesCovered: number }) {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const pkg = await activePackage("test-package", kind);
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: startKey() }).expect(201);
    return { ...a, workspaceId: a.workspaces[0]!.id };
  }

  /** The free account (no plan) with credits in the balance that never expires, as the free credits are given. */
  async function free() {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: 0, packs: 5_000, updatedAt: t.clock.now() } });
    return { ...a, workspaceId: a.workspaces[0]!.id };
  }

  /** A post in the workspace's campaign, due `minutes` from now (negative: already due). */
  async function post(workspaceId: string, campaignId: string, minutes: number) {
    const now = t.clock.now();
    return (
      await t.prisma.post.create({
        data: { workspaceId, campaignId, position: 0, channel: "facebook", caption: "Gift sets are back", callToAction: "Shop now", hashtags: [], scheduledAt: new Date(now.getTime() + minutes * MINUTE), createdAt: now, updatedAt: now },
      })
    ).id;
  }

  const refusal = (res: { body: { errorCode?: string; details?: unknown } }) => ({ errorCode: res.body.errorCode, details: res.body.details });
  const connect = (browser: Awaited<ReturnType<typeof newBrowser>>, workspaceId: string) => browser.post(`/v1/workspaces/${workspaceId}/social/accounts/instagram/connect`);

  describe("connecting a social account", () => {
    it("asks an account with no plan to choose one", async () => {
      const a = await free();
      expect(refusal(await connect(a.browser, a.workspaceId).expect(403)).errorCode).toBe("plan_required");
      expect(await t.prisma.socialAccount.count()).toBe(0);
    });

    it("refuses a website package, naming marketing, and lets a plan with marketing through", async () => {
      const site = await subscribed({ includesMarketing: false, websitesCovered: 1 });
      expect(refusal(await connect(site.browser, site.workspaceId).expect(403))).toEqual({ errorCode: "feature_not_in_plan", details: [{ field: "feature", rule: "marketing" }] });

      // The period the account pays now includes marketing (a change of plan).
      await t.prisma.subscriptionPeriod.updateMany({ where: { subscription: { accountId: site.accountId } }, data: { includesMarketing: true } });
      await connect(site.browser, site.workspaceId).expect(200);
    });
  });

  describe("the AI team is open with no plan", () => {
    it("campaigns, chat replies, a new chat with the Team lead, a plan and its tasks, all from the free credits", async () => {
      const a = await free();
      await prepareWorkspace(t, a.browser, a.workspaceId);
      const started = await startCampaign(a.browser, a.workspaceId, "Sell the winter gift sets");

      const chat = `/v1/workspaces/${a.workspaceId}/chat/conversations/${started.id}`;
      await a.browser.post(`${chat}/messages`, { content: "More" }).expect(201);
      await a.browser.post(`${chat}/reply`).buffer(true).expect(200);

      // A chat about nothing in particular, with the Team lead (plan 15: roles are no longer talked to alone).
      const own = (await a.browser.post(`/v1/workspaces/${a.workspaceId}/chat/conversations`, { content: "What would you post first?" }).expect(201)).body.data.conversation;
      await a.browser.post(`/v1/workspaces/${a.workspaceId}/chat/conversations/${own.id}/reply`).buffer(true).expect(200);

      const campaign = `/v1/workspaces/${a.workspaceId}/campaigns/${started.campaignId}`;
      // The simulated model repeats the request, so a summary that is a plan in JSON comes back as the Team lead's answer.
      await a.browser.put(`${campaign}/summary`, { summary: JSON.stringify({ tasks: TASKS }) }).expect(200);
      await a.browser.post(`${campaign}/plan`).expect(200);
      await a.browser.post(`${campaign}/plan/approve`).expect(200);
      expect(await t.app.get(TaskRunner, { strict: false }).runWorkspace(a.workspaceId)).toBe(1);
      expect((await a.browser.get(`${campaign}/plan`).expect(200)).body.data.tasks).toEqual([expect.objectContaining({ status: "in_review" })]);

      // Every reply was paid from the balance that never expires.
      const balance = await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } });
      expect(balance).toMatchObject({ monthly: 0 });
      expect(balance.packs).toBeLessThan(5_000);
    });

    it("a paid plan without marketing still uses the team", async () => {
      const site = await subscribed({ includesMarketing: false, websitesCovered: 1 });
      await prepareWorkspace(t, site.browser, site.workspaceId);
      const started = await startCampaign(site.browser, site.workspaceId, "Sell the winter gift sets");
      const chat = `/v1/workspaces/${site.workspaceId}/chat/conversations/${started.id}`;
      await site.browser.post(`${chat}/messages`, { content: "More" }).expect(201);
      await site.browser.post(`${chat}/reply`).buffer(true).expect(200);
    });
  });

  describe("posts", () => {
    it("with no plan a post is saved, the calendar says a plan stands in its way, and at its time it fails with that reason", async () => {
      const a = await free();
      await prepareWorkspace(t, a.browser, a.workspaceId);
      const { campaignId } = await startCampaign(a.browser, a.workspaceId, "Sell the winter gift sets");
      const posts = `/v1/workspaces/${a.workspaceId}/posts`;
      const id = await post(a.workspaceId, campaignId, 60);

      const edit = { channel: "facebook", caption: "Gift sets are back, in time for winter", callToAction: null, hashtags: [], scheduledAt: new Date(t.clock.now().getTime() + 10 * MINUTE).toISOString() };
      const saved = (await a.browser.put(`${posts}/${id}`, edit).expect(200)).body.data;
      expect(saved).toMatchObject({ caption: "Gift sets are back, in time for winter", publish: { state: "scheduled", reason: "plan_required" } });

      t.clock.advance(11 * MINUTE);
      await t.app.get(PostPublisher, { strict: false }).sweep();
      expect(await t.prisma.post.findUniqueOrThrow({ where: { id } })).toMatchObject({ publishState: "failed", publishReason: "plan_required" });
    });

    it("a plan without marketing shows and fails the same way", async () => {
      const site = await subscribed({ includesMarketing: false, websitesCovered: 1 });
      const now = t.clock.now();
      const campaign = await t.prisma.campaign.create({ data: { workspaceId: site.workspaceId, goal: "Sell the winter gift sets", title: "Sell the winter gift sets", createdAt: now, updatedAt: now } });
      const id = await post(site.workspaceId, campaign.id, -1);
      await t.app.get(PostPublisher, { strict: false }).sweep();
      expect(await t.prisma.post.findUniqueOrThrow({ where: { id } })).toMatchObject({ publishState: "failed", publishReason: "plan_required" });
    });
  });
});
