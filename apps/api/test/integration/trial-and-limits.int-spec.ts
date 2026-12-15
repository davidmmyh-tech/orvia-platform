import { Entitlements, Trials } from "@/modules/core/entitlements/entitlements.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const DAY = 24 * 60 * 60 * 1000;
const PASSWORD = "test-password-123";
const limit = (max: number | null) => (max === null ? { unlimited: true, max: null } : { unlimited: false, max });
const TRIAL_LIMITS = { users: limit(2), workspaces: limit(2), aiCredits: limit(100), storageMb: limit(500) };
const tokenOf = (link: string) => link.split("#token=")[1]!;
const text = (en: string, ar: string) => ({ en, ar });
const CARD = {
  name: text("Free trial", "تجربة مجانية"),
  description: text("Try Orvia with your team.", "جرّب أورفيا مع فريقك."),
  headline: text("{days} days free", "{days} يومًا مجانًا"),
  features: [text("No card needed", "لا حاجة إلى بطاقة")],
  cta: text("Start free", "ابدأ مجانًا"),
};
const EMPTY_CARD = { name: text("", ""), description: text("", ""), headline: text("", ""), features: [], cta: text("", "") };

/** docs/features/billing/trial-and-limits.md */
describe("Trial and limits (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    await t.setFlag("customer_signup", true);
    await t.setFlag("customer_invites", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  async function saveTrial(overrides: Record<string, unknown> = {}, status = 200) {
    const state = (await admin.get("/v1/admin/trial-settings").expect(200)).body.data;
    const body = { revision: state.setting?.revision ?? 0, enabled: true, days: 14, limits: TRIAL_LIMITS, card: CARD, showOnLanding: true, ...overrides };
    return admin.put("/v1/admin/trial-settings", body).expect(status);
  }

  /** Signs up and opens the link: the first sign-in, which activates the account. */
  async function signUp(email = "owner-1@example.test") {
    const browser = await newBrowser(t);
    await browser.post("/v1/auth/register", { name: "Test Owner", email, password: PASSWORD, businessName: "Test Business 1", country: "EG", locale: "en" }).expect(204);
    const verify = (await t.emails()).filter((e) => e.template === "verify_email" && e.to === email).at(-1)!;
    const res = await browser.post("/v1/auth/email-verification", { token: tokenOf((verify.params as { link: string }).link) }).expect(200);
    browser.keepCustomerSession(res);
    const me = (await browser.get("/v1/auth/me").expect(200)).body.data;
    return { browser, accountId: me.accounts[0].id as string, me };
  }

  const usage = async (browser: Browser, accountId: string) => (await browser.get(`/v1/accounts/${accountId}/usage`).expect(200)).body.data;
  const addWorkspace = (browser: Browser, accountId: string, name = "Another business") => browser.post(`/v1/accounts/${accountId}/workspaces`, { name });
  const invite = (browser: Browser, accountId: string, workspaceId: string, email: string) => browser.post(`/v1/accounts/${accountId}/invites`, { email, workspaceIds: [workspaceId] });
  const templates = async () => (await t.emails()).map((e) => e.template);

  describe("the trial", () => {
    it("is copied onto the account at its first sign-in, announced, and shown in auth_me", async () => {
      await saveTrial();
      const a = await signUp();
      const trial = await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: a.accountId } });
      expect(trial.days).toBe(14);
      expect(trial.endsAt.getTime() - trial.startsAt.getTime()).toBe(14 * DAY);
      expect(trial.limits).toEqual({ users: { unlimited: false, max: 2 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 100 }, storageMb: { unlimited: false, max: 500 } });
      expect(a.me.accounts[0]).toMatchObject({ plan: "trial", trialEndsAt: trial.endsAt.toISOString() });
      expect(await templates()).toContain("trial_started");
      // The trial's monthly AI credits (add-ons-and-credits.md), reset on its start day.
      expect(await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).toMatchObject({ allowance: 100, monthly: 100, packs: 0, anchorAt: trial.startsAt });
    });

    it("running trials follow a change: new limits, the end moved by the change in days, credits by the change in allowance", async () => {
      await saveTrial();
      const a = await signUp();
      const before = await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: a.accountId } });
      // 30 of the 100 monthly credits used.
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 70 } });

      await saveTrial({ days: 21, limits: { ...TRIAL_LIMITS, workspaces: limit(9), aiCredits: limit(150) } });
      const after = await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: a.accountId } });
      expect(after.days).toBe(21);
      expect(after.endsAt.getTime() - before.endsAt.getTime()).toBe(7 * DAY);
      expect(after.limits).toMatchObject({ workspaces: { unlimited: false, max: 9 } });
      expect(await usage(a.browser, a.accountId)).toMatchObject({ plan: "trial" });
      // 50 more allowed this month: 70 + 50, never a fresh 150.
      expect(await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).toMatchObject({ allowance: 150, monthly: 120 });
      expect(await t.prisma.creditEntry.findFirstOrThrow({ where: { accountId: a.accountId, kind: "allowance_changed" } })).toMatchObject({ monthlyDelta: 50, detail: { before: 100, after: 150 } });

      // Lower: never below 0.
      await saveTrial({ days: 21, limits: { ...TRIAL_LIMITS, aiCredits: limit(10) } });
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(0);
      // Turning the trial off leaves running trials running.
      await saveTrial({ enabled: false, days: 21, limits: { ...TRIAL_LIMITS, aiCredits: limit(10) } });
      expect(await usage(a.browser, a.accountId)).toMatchObject({ plan: "trial" });
    });

    it("a shorter trial whose end has passed ends now; an end staff moved keeps its move; replaced and ended trials stay as they were", async () => {
      await saveTrial();
      const a = await signUp("owner-1@example.test");
      const b = await signUp("owner-2@example.test");
      const c = await signUp("owner-3@example.test");
      const moved = new Date(t.clock.now().getTime() + 40 * DAY);
      await t.prisma.accountTrial.update({ where: { accountId: b.accountId }, data: { endsAt: moved } });
      await t.prisma.accountTrial.update({ where: { accountId: c.accountId }, data: { replacedAt: t.clock.now() } });
      const replaced = await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: c.accountId } });
      t.clock.advance(5 * DAY);

      await saveTrial({ days: 3 });
      expect((await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: a.accountId } })).endsAt).toEqual(t.clock.now());
      expect(await usage(a.browser, a.accountId)).toMatchObject({ plan: "none" });
      expect((await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: b.accountId } })).endsAt.getTime()).toBe(moved.getTime() - 11 * DAY);
      expect(await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: c.accountId } })).toEqual(replaced);
    });

    it("off at first sign-in: no plan yet, and the account gets the trial when it is turned on", async () => {
      await saveTrial({ enabled: false });
      const a = await signUp();
      expect(await t.prisma.accountTrial.count()).toBe(0);
      expect(a.me.accounts[0]).toMatchObject({ plan: "none", trialEndsAt: null });
      expect((await addWorkspace(a.browser, a.accountId).expect(403)).body.errorCode).toBe("plan_required");
      await saveTrial();
      expect(await t.prisma.accountTrial.count({ where: { accountId: a.accountId } })).toBe(1);
      expect(await usage(a.browser, a.accountId)).toMatchObject({ plan: "trial" });
      await addWorkspace(a.browser, a.accountId).expect(201);
    });

    it("never saved means no trial", async () => {
      await signUp();
      expect(await t.prisma.accountTrial.count()).toBe(0);
    });

    it("one per owner email: a second account of the same owner, or the same email after deletion, gets none", async () => {
      await saveTrial();
      const a = await signUp();
      // The user and their account are deleted; only the email's hash stays.
      await t.prisma.account.delete({ where: { id: a.accountId } });
      await t.prisma.user.deleteMany();
      const again = await signUp();
      expect(await t.prisma.accountTrial.count({ where: { accountId: again.accountId } })).toBe(0);
      expect(await t.prisma.trialClaim.count()).toBe(1);
    });

    it("staff verifying by hand starts nothing; the owner's first sign-in starts the trial", async () => {
      await saveTrial();
      const browser = await newBrowser(t);
      await browser.post("/v1/auth/register", { name: "Test Owner", email: "owner-1@example.test", password: PASSWORD, businessName: "Test Business 1", country: "EG", locale: "en" }).expect(204);
      const pending = await t.prisma.pendingSignup.findFirstOrThrow();
      await admin.post(`/v1/admin/pending-signups/${pending.id}/verify`).expect(201);
      expect(await t.prisma.accountTrial.count()).toBe(0);
      expect((await browser.signInCustomer("owner-1@example.test")).status).toBe(204);
      expect(await t.prisma.accountTrial.count()).toBe(1);
    });

    it("accounts activated before part B get a trial when the setting is next saved on", async () => {
      const old = await fx.account();
      expect((await t.prisma.account.findUniqueOrThrow({ where: { id: old.accountId } })).trialDecidedAt).toBeNull();
      await saveTrial({ enabled: false });
      expect(await t.prisma.accountTrial.count()).toBe(0);
      await saveTrial();
      const trial = await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: old.accountId } });
      expect(trial.startsAt).toEqual(t.clock.now());
    });

    it("emails 3 days before the end and at the end, once each", async () => {
      await saveTrial();
      const a = await signUp();
      const run = () => t.app.get(Trials).runEmails();
      await run();
      expect(await templates()).not.toContain("trial_ending");
      t.clock.advance(11 * DAY + 1000);
      await run();
      await run();
      expect((await templates()).filter((x) => x === "trial_ending")).toHaveLength(1);
      t.clock.advance(3 * DAY);
      await run();
      await run();
      expect((await templates()).filter((x) => x === "trial_ended")).toHaveLength(1);
      await a.browser.signInCustomer("owner-1@example.test");
      expect(await usage(a.browser, a.accountId)).toMatchObject({ plan: "none", trialEndsAt: null });
    });
  });

  describe("with no plan", () => {
    it("people and workspaces keep the trial's limits, monthly credits and storage go, and me says what ended", async () => {
      await saveTrial({ days: 14 });
      const a = await signUp();
      expect(a.me.accounts[0]).toMatchObject({ plan: "trial", planEnded: null });

      t.clock.advance(15 * DAY);
      // The session ran out with the clock: sign in again.
      expect((await a.browser.signInCustomer("owner-1@example.test")).status).toBe(204);
      const me = (await a.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts[0]).toMatchObject({ plan: "none", planEnded: "trial" });
      const seen = await usage(a.browser, a.accountId);
      const limitOf = (feature: string) => seen.features.find((f: { feature: string }) => f.feature === feature).limit;
      expect([limitOf("users"), limitOf("workspaces"), limitOf("aiCredits"), limitOf("storageMb")]).toEqual([limit(2), limit(2), limit(0), limit(0)]);
      expect(seen.credits).toMatchObject({ monthly: 0, allowance: 0, nextResetAt: null });
      expect(seen.storage).toMatchObject({ limitBytes: 0, unlimited: false, baseBytes: 0 });
      expect(await t.app.get(Entitlements).limitFor(a.accountId, "workspaces")).toEqual({ unlimited: false, max: 2 });
    });

    it("never had a plan: planEnded is null", async () => {
      const a = await fx.account();
      const me = (await a.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts[0]).toMatchObject({ plan: "none", planEnded: null });
    });

    it("someone who is not the owner asks the owner by email, once a day; the owner cannot, nor anyone once there is a plan", async () => {
      const a = await fx.account();
      const m = await fx.member(a.accountId, [a.workspaces[0]!.id]);
      await m.browser.post(`/v1/accounts/${a.accountId}/plan-request`).expect(204);
      const sent = (await t.emails()).filter((e) => e.template === "plan_requested");
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ to: a.owner.email, params: { requester: "Test Member" } });
      expect((await m.browser.post(`/v1/accounts/${a.accountId}/plan-request`).expect(429)).body.errorCode).toBe("rate_limited");
      expect((await a.browser.post(`/v1/accounts/${a.accountId}/plan-request`).expect(403)).body.errorCode).toBe("forbidden");

      const admin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      const now = t.clock.now();
      await t.prisma.accountTrial.create({ data: { accountId: a.accountId, startsAt: now, endsAt: new Date(now.getTime() + DAY), days: 1, limits: TRIAL_LIMITS } });
      expect((await admin.browser.post(`/v1/accounts/${a.accountId}/plan-request`).expect(409)).body.errorCode).toBe("conflict");
    });
  });

  describe("limits", () => {
    beforeEach(async () => {
      await saveTrial();
    });

    it("refuses a workspace at the limit with limit_reached, and allows below it", async () => {
      const a = await signUp();
      await addWorkspace(a.browser, a.accountId).expect(201);
      const res = await addWorkspace(a.browser, a.accountId, "Third").expect(403);
      expect(res.body).toMatchObject({ errorCode: "limit_reached", details: [{ field: "workspaces", rule: "limit" }, { field: "max", rule: "2" }] });
      expect(await t.prisma.workspace.count()).toBe(2);
    });

    it("counts members plus waiting invites against users", async () => {
      const a = await signUp();
      const workspaceId = a.me.workspaces[0].id as string;
      await invite(a.browser, a.accountId, workspaceId, "person-1@example.test").expect(201);
      const res = await invite(a.browser, a.accountId, workspaceId, "person-2@example.test").expect(403);
      expect(res.body).toMatchObject({ errorCode: "limit_reached", details: [{ field: "users", rule: "limit" }, { field: "max", rule: "2" }] });
      // Sending the same invite again replaces it, so it still fits.
      await invite(a.browser, a.accountId, workspaceId, "person-1@example.test").expect(201);
    });

    it("two requests at once cannot both take the last place", async () => {
      const a = await signUp();
      const results = await Promise.all([addWorkspace(a.browser, a.accountId, "One"), addWorkspace(a.browser, a.accountId, "Two")]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 403]);
      expect(await t.prisma.workspace.count()).toBe(2);
    });

    it("lowering a limit keeps what the account has; it only cannot add more", async () => {
      const a = await signUp();
      await addWorkspace(a.browser, a.accountId).expect(201);
      await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { ...TRIAL_LIMITS, workspaces: { unlimited: false, max: 1 } } } });
      expect(await t.prisma.workspace.count()).toBe(2);
      await addWorkspace(a.browser, a.accountId, "Third").expect(403);
      expect((await usage(a.browser, a.accountId)).features).toContainEqual({ feature: "workspaces", limit: limit(1), used: 2, overridden: false, addOns: 0, gifts: 0 });
    });

    it("unlimited never refuses", async () => {
      await saveTrial({ limits: { ...TRIAL_LIMITS, workspaces: limit(null) } });
      const a = await signUp();
      for (const name of ["Two", "Three", "Four"]) await addWorkspace(a.browser, a.accountId, name).expect(201);
    });

    it("no plan still adds up to the last plan's limit, then refuses with plan_required", async () => {
      const a = await signUp();
      const workspaceId = a.me.workspaces[0].id as string;
      await invite(a.browser, a.accountId, workspaceId, "person-1@example.test").expect(201);
      const sent = (await t.emails()).find((e) => e.template === "invite")!;
      t.clock.advance(15 * DAY);
      await a.browser.signInCustomer("owner-1@example.test");
      await addWorkspace(a.browser, a.accountId, "Two").expect(201);
      expect((await addWorkspace(a.browser, a.accountId, "Three").expect(403)).body.errorCode).toBe("plan_required");
      await a.browser.get(`/v1/accounts/${a.accountId}/members`).expect(200);
      expect(sent).toBeDefined();
    });

  });

  describe("staff", () => {
    it("move one account's trial end with a reason: only that account changes, audited", async () => {
      await saveTrial();
      const a = await signUp("owner-1@example.test");
      const b = await signUp("owner-2@example.test");
      const before = await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: b.accountId } });
      const endsAt = new Date(t.clock.now().getTime() + 30 * DAY).toISOString();
      const res = await admin.put(`/v1/admin/customer-accounts/${a.accountId}/trial-end`, { endsAt, reason: "Asked for more time" }).expect(200);
      expect(res.body.data.trial.endsAt).toBe(endsAt);
      expect(await t.prisma.accountTrial.findUniqueOrThrow({ where: { accountId: b.accountId } })).toEqual(before);
      const [event] = await t.prisma.auditEvent.findMany({ where: { action: "account.trial_end_changed" } });
      expect(event).toMatchObject({ targetId: a.accountId, after: { endsAt, reason: "Asked for more time" } });
    });

    it("refuse an end before the start, and an account without a trial", async () => {
      await saveTrial();
      const a = await signUp();
      const early = new Date(t.clock.now().getTime() - DAY).toISOString();
      expect((await admin.put(`/v1/admin/customer-accounts/${a.accountId}/trial-end`, { endsAt: early, reason: "Test reason" }).expect(400)).body.details).toEqual([{ field: "endsAt", rule: "afterStart" }]);
      const old = await fx.account("owner-9@example.test");
      expect((await admin.put(`/v1/admin/customer-accounts/${old.accountId}/trial-end`, { endsAt: early, reason: "Test reason" }).expect(409)).body.errorCode).toBe("conflict");
    });

    it("override one limit until cleared; for people and workspaces it stays when the plan ends", async () => {
      await saveTrial();
      const a = await signUp();
      await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/workspaces`, { limit: limit(null), reason: "Agency pilot" }).expect(200);
      for (const name of ["Two", "Three"]) await addWorkspace(a.browser, a.accountId, name).expect(201);
      const staffView = (await admin.get(`/v1/admin/customer-accounts/${a.accountId}/limits`).expect(200)).body.data;
      expect(staffView.overrides).toEqual([expect.objectContaining({ feature: "workspaces", limit: limit(null), reason: "Agency pilot", setByName: expect.any(String) })]);
      await admin.delete(`/v1/admin/customer-accounts/${a.accountId}/overrides/workspaces`, { reason: "Pilot over" }).expect(200);
      await addWorkspace(a.browser, a.accountId, "Four").expect(403);
      const actions = (await t.prisma.auditEvent.findMany({ where: { targetId: a.accountId }, orderBy: { occurredAt: "asc" } })).map((e) => e.action);
      expect(actions).toEqual(expect.arrayContaining(["account.limit_override_set", "account.limit_override_cleared"]));

      // Past the trial: workspaces never expire, and neither does their override.
      await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/workspaces`, { limit: limit(null), reason: "Agency pilot" }).expect(200);
      t.clock.advance(15 * DAY);
      await a.browser.signInCustomer("owner-1@example.test");
      await addWorkspace(a.browser, a.accountId, "Five").expect(201);
    });

    it("an unknown feature is a validation error; editors and customers are refused", async () => {
      const a = await fx.account();
      expect((await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/seats`, { limit: limit(1), reason: "Test reason" }).expect(400)).body.details).toEqual([{ field: "feature", rule: "invalid" }]);
      await t.createStaff({ username: "test-editor-1", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/trial-settings").expect(403);
      await editor.get(`/v1/admin/customer-accounts/${a.accountId}/limits`).expect(403);
      await a.browser.get("/v1/admin/trial-settings").expect(401);
    });

    it("save the setting with a revision; a stale one is a conflict; saving is audited", async () => {
      await saveTrial();
      const stale = { revision: 0, enabled: true, days: 7, limits: TRIAL_LIMITS, card: CARD, showOnLanding: true };
      expect((await admin.put("/v1/admin/trial-settings", stale).expect(409)).body.errorCode).toBe("conflict");
      const events = await t.prisma.auditEvent.findMany({ where: { action: "trial_settings.updated" } });
      expect(events).toHaveLength(1);
      expect(events[0]!.after).toMatchObject({ enabled: true, days: 14 });
    });

    it("every limit must be named: a setting without one is refused, not saved as none", async () => {
      const withoutStorage = { users: TRIAL_LIMITS.users, workspaces: TRIAL_LIMITS.workspaces, aiCredits: TRIAL_LIMITS.aiCredits };
      const res = await saveTrial({ limits: withoutStorage }, 400);
      expect(res.body.errorCode).toBe("validation_failed");
      expect(res.body.details).toContainEqual(expect.objectContaining({ field: "limits.storageMb" }));
      expect((await admin.get("/v1/admin/trial-settings").expect(200)).body.data.setting).toBeNull();
    });

    it("a card shown on the landing must be complete; a hidden one may be empty", async () => {
      const res = await saveTrial({ card: EMPTY_CARD }, 400);
      expect(res.body.details).toContainEqual({ field: "card.name.en", rule: "required" });
      await saveTrial({ card: EMPTY_CARD, showOnLanding: false });
    });
  });

  describe("the landing", () => {
    it("lists the trial's card while on and shown, with the setting's days and limits", async () => {
      expect((await t.http().get("/v1/packages").expect(200)).body.data.trial).toBeNull();
      await saveTrial();
      const { trial } = (await t.http().get("/v1/packages").expect(200)).body.data;
      expect(trial).toEqual({ days: 14, limits: { users: { unlimited: false, max: 2 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 100 }, storageMb: { unlimited: false, max: 500 } }, card: CARD });
      await saveTrial({ showOnLanding: false });
      expect((await t.http().get("/v1/packages").expect(200)).body.data.trial).toBeNull();
      await saveTrial({ showOnLanding: true, enabled: false });
      expect((await t.http().get("/v1/packages").expect(200)).body.data.trial).toBeNull();
    });

    it("a change to what the landing shows clears the cached list and asks for a landing refresh", async () => {
      await saveTrial();
      expect(await t.prisma.landingRefresh.count()).toBe(1);
      await saveTrial({ limits: { ...TRIAL_LIMITS, users: limit(5) } });
      expect((await t.http().get("/v1/packages").expect(200)).body.data.trial.limits.users).toEqual({ unlimited: false, max: 5 });
    });
  });
});
