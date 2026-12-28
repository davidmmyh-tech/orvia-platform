import { AI_ACCOUNT } from "@/infra/providers/ai-account/ai-account.port";
import { SIMULATED_BALANCE_MICRO_USD, type SimulatedAiAccount } from "@/infra/providers/ai-account/adapters/simulated-ai-account.adapter";
import { EMAIL_PROVIDER } from "@/infra/providers/email/email-provider.port";
import type { SimulatedEmailProvider } from "@/infra/providers/email/adapters/simulated-email.adapter";
import { ProviderErrorCode, ProviderRejected } from "@/infra/providers/provider-error";
import { StaffAlerts } from "@/infra/alerts/alerts.module";
import { AiBalance } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startChat } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY_MS = 24 * 60 * 60 * 1000;
const ALERT_EMAIL = "alerts@example.test";
/** The simulated model costs a micro-dollar a token both ways; one credit covers $0.0001. */
const PRICES = { textModel: null, creditMicroUsd: 100 };
/** A cap one short reply goes past: the first reply runs, the next is refused. */
const TINY_CAP = 10;

/** docs/features/ai-and-chat.md, The gate; docs/features/staff-alerts.md */
describe("The AI gate and staff alerts (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });
  let admin: Browser;
  const savedAlertEmail = process.env.ALERT_EMAIL;

  beforeAll(async () => {
    process.env.ALERT_EMAIL = ALERT_EMAIL;
    t = await createTestApp();
  });

  const simulatedAccount = () => t.app.get<SimulatedAiAccount>(AI_ACCOUNT);
  const outbox = () => t.app.get<SimulatedEmailProvider>(EMAIL_PROVIDER).outbox;
  const alertEmails = () => outbox().filter((email) => email.to === ALERT_EMAIL);

  beforeEach(async () => {
    await t.reset();
    await t.setFlag("ai_chat", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    simulatedAccount().balanceMicroUsd = SIMULATED_BALANCE_MICRO_USD;
    simulatedAccount().failWith = null;
    outbox().length = 0;
  });

  afterAll(async () => {
    await t.app.close();
    if (savedAlertEmail === undefined) delete process.env.ALERT_EMAIL;
    else process.env.ALERT_EMAIL = savedAlertEmail;
  });

  const state = async () => (await admin.get("/v1/admin/ai-settings").expect(200)).body.data;
  async function save(body: { dailyCapMicroUsd: number | null; balanceAlertMicroUsd?: number | null }, status = 200) {
    const revision = (await state()).setting?.revision ?? 0;
    return admin.put("/v1/admin/ai-settings", { revision, ...PRICES, balanceAlertMicroUsd: null, ...body }).expect(status);
  }
  const openAlerts = async () => (await admin.get("/v1/admin/alerts").expect(200)).body.data.alerts as Array<{ id: string; kind: string; detail: Record<string, unknown>; emailed: boolean }>;

  /** An account with 100 credits and a conversation waiting for its reply. */
  async function conversation(content = "Ideas for spring?") {
    const a = await fx.account();
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 100 } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: 100, packs: 0, allowance: 100, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * DAY_MS), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const chat = `/v1/workspaces/${workspaceId}/chat/conversations`;
    const started = await startChat(a.browser, workspaceId, { content });
    return { ...a, workspaceId, chat, campaigns: `/v1/workspaces/${workspaceId}/campaigns`, replyPath: `${chat}/${started.id}/reply` };
  }
  const replies = async (c: { browser: Browser; campaigns: string }) => (await c.browser.get(c.campaigns).expect(200)).body.data.replies as string;

  describe("the daily cap", () => {
    it("refuses every AI action until staff set it", async () => {
      await save({ dailyCapMicroUsd: null });
      const c = await conversation();
      expect((await state()).today).toMatchObject({ capMicroUsd: null, spentMicroUsd: 0, closed: "cap_unset" });
      expect(await replies(c)).toBe("unavailable");
      expect((await c.browser.post(c.replyPath).expect(503)).body.errorCode).toBe("ai_unavailable");
      expect(await t.prisma.creditEntry.count({ where: { kind: "held" } })).toBe(0);
      expect(await openAlerts()).toEqual([]);
    });

    it("counts what each reply cost, and when the day's total reaches it refuses new actions and alerts staff once", async () => {
      await save({ dailyCapMicroUsd: TINY_CAP });
      const c = await conversation();
      expect(await replies(c)).toBe("open");
      await c.browser.post(c.replyPath).buffer(true).expect(200);

      const reply = await t.prisma.chatMessage.findFirstOrThrow({ where: { role: "assistant" } });
      const today = (await state()).today;
      expect(today).toMatchObject({ spentMicroUsd: reply.costMicroUsd, capMicroUsd: TINY_CAP, closed: "cap_reached" });
      expect(today.spentMicroUsd).toBeGreaterThanOrEqual(TINY_CAP);

      expect(await replies(c)).toBe("unavailable");

      const next = await startChat(c.browser, c.workspaceId, { content: "Another one" });
      const nextReply = `${c.chat}/${next.id}/reply`;
      expect((await c.browser.post(nextReply).expect(503)).body.errorCode).toBe("ai_unavailable");
      expect((await c.browser.post(nextReply).expect(503)).body.errorCode).toBe("ai_unavailable");
      expect(await t.prisma.chatMessage.count({ where: { role: "assistant" } })).toBe(1);

      const alerts = await openAlerts();
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toMatchObject({ kind: "ai_daily_cap_reached", emailed: true, detail: { spentMicroUsd: reply.costMicroUsd, capMicroUsd: TINY_CAP } });
      expect(alertEmails()).toHaveLength(1);
      expect(alertEmails()[0]).toMatchObject({ template: "staff_alert", subject: "Orvistra: the daily AI cap was reached" });
      // Counts and amounts only: nothing of what was asked or written.
      expect(JSON.stringify([alerts, alertEmails()])).not.toContain("spring");
    });

    it("opens again the next UTC day, and when staff raise the cap", async () => {
      await save({ dailyCapMicroUsd: TINY_CAP });
      const c = await conversation();
      await c.browser.post(c.replyPath).buffer(true).expect(200);
      expect((await state()).today.closed).toBe("cap_reached");

      await save({ dailyCapMicroUsd: 50_000_000 });
      expect((await state()).today.closed).toBeNull();
      expect(await replies(c)).toBe("open");

      await save({ dailyCapMicroUsd: TINY_CAP });
      expect((await state()).today.closed).toBe("cap_reached");
      t.clock.advance(DAY_MS);
      expect((await state()).today).toMatchObject({ spentMicroUsd: 0, closed: null });
      expect(await t.prisma.aiDailySpend.count()).toBe(1);
    });

    it("is audited with the amounts, and refuses a cap of zero", async () => {
      await save({ dailyCapMicroUsd: 20_000_000, balanceAlertMicroUsd: 5_000_000 });
      const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "ai_settings.updated" } });
      expect(event.after).toMatchObject({ dailyCapMicroUsd: 20_000_000, balanceAlertMicroUsd: 5_000_000 });
      expect((await state()).setting).toMatchObject({ dailyCapMicroUsd: 20_000_000, balanceAlertMicroUsd: 5_000_000 });
      expect((await save({ dailyCapMicroUsd: 0 }, 400)).body.errorCode).toBe("validation_failed");
    });
  });

  describe("the provider balance", () => {
    const check = () => t.app.get(AiBalance, { strict: false }).check();

    it("is read and kept; a healthy balance alerts nobody", async () => {
      await save({ dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: 5_000_000 });
      expect((await state()).balance).toEqual({ provider: "simulated", balanceMicroUsd: null, checkedAt: null });
      expect(await check()).toEqual({ status: "read", balanceMicroUsd: SIMULATED_BALANCE_MICRO_USD });
      expect((await state()).balance).toEqual({ provider: "simulated", balanceMicroUsd: SIMULATED_BALANCE_MICRO_USD, checkedAt: t.clock.now().toISOString() });
      expect(await openAlerts()).toEqual([]);
    });

    it("below the alert level alerts staff once a day, and AI keeps working", async () => {
      await save({ dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: 5_000_000 });
      simulatedAccount().balanceMicroUsd = 4_000_000;
      await check();
      await check();
      const alerts = await openAlerts();
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toMatchObject({ kind: "ai_balance_low", detail: { provider: "simulated", balanceMicroUsd: 4_000_000, thresholdMicroUsd: 5_000_000 } });
      expect(alertEmails().map((email) => email.subject)).toEqual(["Orvistra: the AI provider balance is low"]);
      expect((await state()).today.closed).toBeNull();

      t.clock.advance(DAY_MS);
      await check();
      expect(await openAlerts()).toHaveLength(2);
    });

    it("empty refuses AI actions until funds are added and it is read again from the admin", async () => {
      await save({ dailyCapMicroUsd: 50_000_000 });
      const c = await conversation();
      simulatedAccount().balanceMicroUsd = 0;
      await check();
      expect((await state()).today.closed).toBe("balance_empty");
      expect((await c.browser.post(c.replyPath).expect(503)).body.errorCode).toBe("ai_unavailable");
      expect((await openAlerts()).map((alert) => alert.kind)).toEqual(["ai_balance_empty"]);

      simulatedAccount().balanceMicroUsd = 25_000_000;
      const checked = (await admin.post("/v1/admin/ai-settings/balance-check").expect(200)).body.data;
      expect(checked).toMatchObject({ status: "read", errorCode: null, state: { today: { closed: null }, balance: { balanceMicroUsd: 25_000_000 } } });
      await c.browser.post(c.replyPath).buffer(true).expect(200);
    });

    it("that cannot be read alerts staff with a code, keeps the last reading, and AI keeps working", async () => {
      await save({ dailyCapMicroUsd: 50_000_000 });
      await check();
      simulatedAccount().failWith = new ProviderRejected(ProviderErrorCode.authFailed);
      const checked = (await admin.post("/v1/admin/ai-settings/balance-check").expect(200)).body.data;
      expect(checked).toMatchObject({ status: "failed", errorCode: "provider_auth_failed", state: { today: { closed: null }, balance: { balanceMicroUsd: SIMULATED_BALANCE_MICRO_USD } } });
      expect(await openAlerts()).toMatchObject([{ kind: "ai_balance_check_failed", detail: { provider: "simulated", errorCode: "provider_auth_failed" } }]);
    });
  });

  describe("staff alerts", () => {
    const raise = (key = "ai_balance_empty:test-1") => t.app.get(StaffAlerts).raise({ kind: "ai_balance_empty", key, detail: { provider: "simulated", balanceMicroUsd: 0 } });

    it("the same key is raised once", async () => {
      expect(await raise()).toBe(true);
      expect(await raise()).toBe(false);
      expect(await openAlerts()).toHaveLength(1);
      expect(alertEmails()).toHaveLength(1);
    });

    it("a gap with the provider's bill is for the banner alone: not emailed when raised, nor by the next try", async () => {
      expect(await t.app.get(StaffAlerts).raise({ kind: "ai_spend_mismatch", key: "ai_spend_mismatch:2026-01-05:simulated-chat" })).toBe(true);
      expect(await t.app.get(StaffAlerts).sendPending()).toBe(0);
      expect(alertEmails()).toEqual([]);
      expect(await openAlerts()).toMatchObject([{ kind: "ai_spend_mismatch", emailed: false }]);
    });

    it("an email that did not go out is sent by the next try, once", async () => {
      const email = t.app.get<SimulatedEmailProvider>(EMAIL_PROVIDER);
      const send = jest.spyOn(email, "send").mockRejectedValueOnce(new ProviderRejected(ProviderErrorCode.authFailed));
      await raise();
      expect(await openAlerts()).toMatchObject([{ emailed: false }]);
      expect(await t.app.get(StaffAlerts).sendPending()).toBe(1);
      expect(await t.app.get(StaffAlerts).sendPending()).toBe(0);
      expect(await openAlerts()).toMatchObject([{ emailed: true }]);
      send.mockRestore();
    });

    it("an admin dismisses one: it leaves the list for everyone, is audited, and dismissing again changes nothing", async () => {
      await raise();
      const [alert] = await openAlerts();
      await admin.post(`/v1/admin/alerts/${alert!.id}/dismiss`).expect(204);
      await admin.post(`/v1/admin/alerts/${alert!.id}/dismiss`).expect(204);
      expect(await openAlerts()).toEqual([]);
      const events = await t.prisma.auditEvent.findMany({ where: { action: "alert.dismissed" } });
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ actorType: "staff", targetType: "staff_alert", targetId: alert!.id, after: { kind: "ai_balance_empty" } });
      expect((await admin.post("/v1/admin/alerts/00000000-0000-4000-8000-000000000001/dismiss").expect(404)).body.errorCode).toBe("not_found");
    });

    it("editors and signed-out callers cannot read or dismiss alerts, or read the balance", async () => {
      await raise();
      const [alert] = await openAlerts();
      await t.createStaff({ username: "test-editor-1", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      expect((await editor.get("/v1/admin/alerts").expect(403)).body.errorCode).toBe("forbidden");
      expect((await editor.post(`/v1/admin/alerts/${alert!.id}/dismiss`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await editor.post("/v1/admin/ai-settings/balance-check").expect(403)).body.errorCode).toBe("forbidden");
      const nobody = await newBrowser(t);
      expect((await nobody.get("/v1/admin/alerts").expect(401)).body.errorCode).toBe("unauthorized");
      expect(await openAlerts()).toHaveLength(1);
    });
  });
});
