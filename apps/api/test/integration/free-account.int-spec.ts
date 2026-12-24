import { Credits, Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const DAY = 24 * 60 * 60 * 1000;
const PASSWORD = "test-password-123";
const limit = (max: number | null) => (max === null ? { unlimited: true, max: null } : { unlimited: false, max });
const PLAN_LIMITS = { users: limit(2), workspaces: limit(2), aiCredits: limit(100), storageMb: limit(500) };
const tokenOf = (link: string) => link.split("#token=")[1]!;

/** docs/features/billing/free-account.md */
describe("The free account and limits (integration)", () => {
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

  /** Saves the free AI credits from the revision read. */
  async function saveFree(aiCredits: number, status = 200) {
    const state = (await admin.get("/v1/admin/free-account").expect(200)).body.data;
    return admin.put("/v1/admin/free-account", { revision: state.setting?.revision ?? 0, aiCredits }).expect(status);
  }

  /** Signs up and opens the link: the first sign-in, which activates the account. */
  async function signUp(email = "owner-1@example.test") {
    const browser = await newBrowser(t);
    await browser.post("/v1/auth/register", { name: "Test Owner", email, password: PASSWORD, businessName: "Test Business 1", locale: "en" }).expect(204);
    const verify = (await t.emails()).filter((e) => e.template === "verify_email" && e.to === email).at(-1)!;
    const res = await browser.post("/v1/auth/email-verification", { token: tokenOf((verify.params as { link: string }).link) }).expect(200);
    browser.keepCustomerSession(res);
    const me = (await browser.get("/v1/auth/me").expect(200)).body.data;
    return { browser, accountId: me.accounts[0].id as string, me };
  }

  const usage = async (browser: Browser, accountId: string) => (await browser.get(`/v1/accounts/${accountId}/usage`).expect(200)).body.data;
  const addWorkspace = (browser: Browser, accountId: string, name = "Another business") => browser.post(`/v1/accounts/${accountId}/workspaces`, { name });
  const invite = (browser: Browser, accountId: string, workspaceId: string, email: string) => browser.post(`/v1/accounts/${accountId}/invites`, { email, workspaceIds: [workspaceId] });
  const freeGiven = (accountId: string) => t.prisma.creditEntry.findMany({ where: { accountId, kind: "free_given" } });
  const balance = (accountId: string) => t.prisma.creditBalance.findUnique({ where: { accountId } });

  describe("a new account", () => {
    it("is the free account: no plan, its owner alone and one workspace, no monthly credits; me says no plan ended", async () => {
      const a = await signUp();
      expect(a.me.accounts[0]).toMatchObject({ plan: "none", planEnded: false });
      expect(a.me.accounts[0]).not.toHaveProperty("trialEndsAt");
      const seen = await usage(a.browser, a.accountId);
      expect(seen).toMatchObject({ plan: "none", includesMarketing: false });
      expect(seen).not.toHaveProperty("trialEndsAt");
      const limitOf = (feature: string) => seen.features.find((f: { feature: string }) => f.feature === feature).limit;
      expect([limitOf("users"), limitOf("workspaces"), limitOf("aiCredits"), limitOf("storageMb")]).toEqual([limit(1), limit(1), limit(0), limit(0)]);
      expect(seen.credits).toMatchObject({ monthly: 0, nextResetAt: null });
      expect(seen.storage).toMatchObject({ limitBytes: 0, unlimited: false, baseBytes: 0 });

      // Inviting someone and a second workspace ask for a plan.
      const workspaceId = a.me.workspaces[0].id as string;
      expect((await invite(a.browser, a.accountId, workspaceId, "person-1@example.test").expect(403)).body.errorCode).toBe("plan_required");
      expect((await addWorkspace(a.browser, a.accountId).expect(403)).body.errorCode).toBe("plan_required");
      expect(await t.prisma.workspace.count()).toBe(1);
      expect(await t.prisma.invite.count()).toBe(0);
    });

    it("the base storage is its free storage", async () => {
      await t.setBaseStorage(100);
      const a = await signUp();
      expect((await usage(a.browser, a.accountId)).storage).toMatchObject({ limitBytes: 100 * 1024 * 1024, baseBytes: 100 * 1024 * 1024 });
    });
  });

  describe("free AI credits", () => {
    it("are given once at activation, as the setting says, into the balance that never expires", async () => {
      await saveFree(200);
      const a = await signUp();
      expect(await freeGiven(a.accountId)).toEqual([expect.objectContaining({ monthlyDelta: 0, packsDelta: 200, packsAfter: 200, detail: { credits: 200 } })]);
      expect(await balance(a.accountId)).toMatchObject({ monthly: 0, packs: 200, nextResetAt: null });
      expect((await usage(a.browser, a.accountId)).credits).toMatchObject({ packs: 200, monthly: 0 });

      // A later change gives nobody more; the next account gets the new amount.
      await saveFree(500);
      expect(await freeGiven(a.accountId)).toHaveLength(1);
      const b = await signUp("owner-2@example.test");
      expect(await balance(b.accountId)).toMatchObject({ packs: 500 });
      expect((await admin.get("/v1/admin/free-account").expect(200)).body.data).toMatchObject({ freeAccounts: 2, givenLast30Days: 2 });
    });

    it("none when the setting was never saved, or is 0", async () => {
      const a = await signUp();
      await saveFree(0);
      const b = await signUp("owner-2@example.test");
      expect(await t.prisma.creditEntry.count({ where: { kind: "free_given" } })).toBe(0);
      expect(await balance(a.accountId)).toBeNull();
      expect(await balance(b.accountId)).toBeNull();
      // An account activated before the setting gets nothing when it is saved.
      await saveFree(200);
      expect(await t.prisma.creditEntry.count({ where: { kind: "free_given" } })).toBe(0);
    });

    it("once per owner email: the same email after its account was deleted gets none", async () => {
      await saveFree(200);
      const a = await signUp();
      expect(await freeGiven(a.accountId)).toHaveLength(1);
      // The user and their account are deleted; only the email's hash stays.
      await t.prisma.account.delete({ where: { id: a.accountId } });
      await t.prisma.user.deleteMany();
      const again = await signUp();
      expect(await freeGiven(again.accountId)).toHaveLength(0);
      expect(await t.prisma.freeCreditClaim.count()).toBe(1);
      expect(JSON.stringify(await t.prisma.freeCreditClaim.findMany())).not.toContain("owner-1@example.test");
    });

    it("staff verifying by hand gives nothing; the owner's first sign-in does", async () => {
      await saveFree(200);
      const browser = await newBrowser(t);
      await browser.post("/v1/auth/register", { name: "Test Owner", email: "owner-1@example.test", password: PASSWORD, businessName: "Test Business 1", locale: "en" }).expect(204);
      const pending = await t.prisma.pendingSignup.findFirstOrThrow();
      await admin.post(`/v1/admin/pending-signups/${pending.id}/verify`).expect(201);
      expect(await t.prisma.creditEntry.count({ where: { kind: "free_given" } })).toBe(0);
      expect((await browser.signInCustomer("owner-1@example.test")).status).toBe(204);
      expect(await t.prisma.creditEntry.count({ where: { kind: "free_given" } })).toBe(1);
    });

    it("with no plan, AI work spends them; once used up it asks for a plan", async () => {
      await saveFree(5);
      const a = await signUp();
      const credits = t.app.get(Credits, { strict: false });
      const hold = await credits.hold(a.accountId, 5, "test.action");
      await credits.settle(hold, { credits: 5, detail: {} });
      expect(await balance(a.accountId)).toMatchObject({ packs: 0 });
      await expect(credits.hold(a.accountId, 1, "test.action")).rejects.toMatchObject({ errorCode: "credits_exhausted" });
    });
  });

  describe("with no plan after one ended", () => {
    it("people keep the last paid period's limit, one workspace stays, monthly credits and plan storage go, and me says a plan ended", async () => {
      const a = await signUp();
      await fx.subscribe(a.accountId, { limits: PLAN_LIMITS });
      expect((await a.browser.get("/v1/auth/me").expect(200)).body.data.accounts[0]).toMatchObject({ plan: "subscription", planEnded: false });

      await fx.endPlan(a.accountId);
      const me = (await a.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts[0]).toMatchObject({ plan: "none", planEnded: true });
      const seen = await usage(a.browser, a.accountId);
      const limitOf = (feature: string) => seen.features.find((f: { feature: string }) => f.feature === feature).limit;
      expect([limitOf("users"), limitOf("workspaces"), limitOf("aiCredits"), limitOf("storageMb")]).toEqual([limit(2), limit(1), limit(0), limit(0)]);
      expect(seen.credits).toMatchObject({ monthly: 0, nextResetAt: null });
      expect(await t.app.get(Entitlements).limitFor(a.accountId, "workspaces")).toEqual({ unlimited: false, max: 1 });
      expect((await addWorkspace(a.browser, a.accountId, "Two").expect(403)).body.errorCode).toBe("plan_required");
      await a.browser.get(`/v1/accounts/${a.accountId}/members`).expect(200);
    });

    it("someone who is not the owner asks the owner by email, once a day; the owner cannot, nor anyone once there is a plan", async () => {
      const a = await fx.account();
      // The account's last paid period had room for a member.
      await fx.subscribe(a.accountId, { limits: PLAN_LIMITS });
      const m = await fx.member(a.accountId, [a.workspaces[0]!.id]);
      await fx.endPlan(a.accountId);
      await m.browser.post(`/v1/accounts/${a.accountId}/plan-request`).expect(204);
      const sent = (await t.emails()).filter((e) => e.template === "plan_requested");
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ to: a.owner.email, params: { requester: "Test Member" } });
      expect((await m.browser.post(`/v1/accounts/${a.accountId}/plan-request`).expect(429)).body.errorCode).toBe("rate_limited");
      expect((await a.browser.post(`/v1/accounts/${a.accountId}/plan-request`).expect(403)).body.errorCode).toBe("forbidden");

      const accountAdmin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      await fx.subscribe(a.accountId, { limits: PLAN_LIMITS });
      expect((await accountAdmin.browser.post(`/v1/accounts/${a.accountId}/plan-request`).expect(409)).body.errorCode).toBe("conflict");
    });
  });

  describe("limits on a plan", () => {
    /** A signed-up account paying for a plan of 2 people and 2 workspaces. */
    async function onPlan(limits: object = PLAN_LIMITS) {
      const a = await signUp();
      await fx.subscribe(a.accountId, { limits: limits as never });
      return a;
    }

    it("refuses a workspace at the limit with limit_reached, and allows below it", async () => {
      const a = await onPlan();
      await addWorkspace(a.browser, a.accountId).expect(201);
      const res = await addWorkspace(a.browser, a.accountId, "Third").expect(403);
      expect(res.body).toMatchObject({ errorCode: "limit_reached", details: [{ field: "workspaces", rule: "limit" }, { field: "max", rule: "2" }] });
      expect(await t.prisma.workspace.count()).toBe(2);
    });

    it("counts members plus waiting invites against users", async () => {
      const a = await onPlan();
      const workspaceId = a.me.workspaces[0].id as string;
      await invite(a.browser, a.accountId, workspaceId, "person-1@example.test").expect(201);
      const res = await invite(a.browser, a.accountId, workspaceId, "person-2@example.test").expect(403);
      expect(res.body).toMatchObject({ errorCode: "limit_reached", details: [{ field: "users", rule: "limit" }, { field: "max", rule: "2" }] });
      // Sending the same invite again replaces it, so it still fits.
      await invite(a.browser, a.accountId, workspaceId, "person-1@example.test").expect(201);
    });

    it("two requests at once cannot both take the last place", async () => {
      const a = await onPlan();
      const results = await Promise.all([addWorkspace(a.browser, a.accountId, "One"), addWorkspace(a.browser, a.accountId, "Two")]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 403]);
      expect(await t.prisma.workspace.count()).toBe(2);
    });

    it("lowering a limit keeps what the account has; it only cannot add more", async () => {
      const a = await onPlan();
      await addWorkspace(a.browser, a.accountId).expect(201);
      await fx.setPlanLimits(a.accountId, { ...PLAN_LIMITS, workspaces: { unlimited: false, max: 1 } });
      expect(await t.prisma.workspace.count()).toBe(2);
      await addWorkspace(a.browser, a.accountId, "Third").expect(403);
      expect((await usage(a.browser, a.accountId)).features).toContainEqual({ feature: "workspaces", limit: limit(1), used: 2, overridden: false, addOns: 0, gifts: 0 });
    });

    it("unlimited never refuses", async () => {
      const a = await onPlan({ ...PLAN_LIMITS, workspaces: { unlimited: true } });
      for (const name of ["Two", "Three", "Four"]) await addWorkspace(a.browser, a.accountId, name).expect(201);
    });
  });

  describe("staff", () => {
    it("override one limit until cleared; for people and workspaces it stays when the plan ends", async () => {
      const a = await signUp();
      await fx.subscribe(a.accountId, { limits: PLAN_LIMITS });
      await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/workspaces`, { limit: limit(null), reason: "Agency pilot" }).expect(200);
      for (const name of ["Two", "Three"]) await addWorkspace(a.browser, a.accountId, name).expect(201);
      const staffView = (await admin.get(`/v1/admin/customer-accounts/${a.accountId}/limits`).expect(200)).body.data;
      expect(staffView).not.toHaveProperty("trial");
      expect(staffView.overrides).toEqual([expect.objectContaining({ feature: "workspaces", limit: limit(null), reason: "Agency pilot", setByName: expect.any(String) })]);
      await admin.delete(`/v1/admin/customer-accounts/${a.accountId}/overrides/workspaces`, { reason: "Pilot over" }).expect(200);
      await addWorkspace(a.browser, a.accountId, "Four").expect(403);
      const actions = (await t.prisma.auditEvent.findMany({ where: { targetId: a.accountId }, orderBy: { occurredAt: "asc" } })).map((e) => e.action);
      expect(actions).toEqual(expect.arrayContaining(["account.limit_override_set", "account.limit_override_cleared"]));

      // Past the plan: workspaces never expire, and neither does their override.
      await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/workspaces`, { limit: limit(null), reason: "Agency pilot" }).expect(200);
      await fx.endPlan(a.accountId);
      await addWorkspace(a.browser, a.accountId, "Five").expect(201);
    });

    it("an override for people lifts the free account's owner-only limit", async () => {
      const a = await signUp();
      await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/users`, { limit: limit(3), reason: "Agency pilot" }).expect(200);
      await invite(a.browser, a.accountId, a.me.workspaces[0].id as string, "person-1@example.test").expect(201);
    });

    it("an unknown feature is a validation error; editors and customers are refused", async () => {
      const a = await fx.account();
      expect((await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/seats`, { limit: limit(1), reason: "Test reason" }).expect(400)).body.details).toEqual([{ field: "feature", rule: "invalid" }]);
      await t.createStaff({ username: "test-editor-1", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/free-account").expect(403);
      await editor.put("/v1/admin/free-account", { revision: 0, aiCredits: 10 }).expect(403);
      await editor.get(`/v1/admin/customer-accounts/${a.accountId}/limits`).expect(403);
      await a.browser.get("/v1/admin/free-account").expect(401);
    });

    it("the free account's setting: null until saved, saved with a revision, a stale one is a conflict, audited, and the numbers", async () => {
      const first = (await admin.get("/v1/admin/free-account").expect(200)).body.data;
      expect(first).toMatchObject({ setting: null, baseStorageMb: 0, freeAccounts: 0, givenLast30Days: 0 });
      expect(first.days).toHaveLength(30);
      expect(Object.keys(first.refusals).sort()).toEqual(["limit_refused_users", "limit_refused_workspaces", "plan_required_refused"]);

      const saved = (await saveFree(200)).body.data;
      expect(saved.setting).toMatchObject({ aiCredits: 200, revision: 1, updatedBy: expect.any(String) });
      expect((await admin.put("/v1/admin/free-account", { revision: 0, aiCredits: 300 }).expect(409)).body.errorCode).toBe("conflict");
      await admin.put("/v1/admin/free-account", { revision: 1, aiCredits: 300 }).expect(200);
      const events = await t.prisma.auditEvent.findMany({ where: { action: "free_account_settings.updated" }, orderBy: { occurredAt: "asc" } });
      expect(events).toHaveLength(2);
      expect(events[0]).toMatchObject({ actorType: "staff", targetType: "free_account_settings", before: { aiCredits: null }, after: { aiCredits: 200 } });
      expect(events[1]).toMatchObject({ before: { aiCredits: 200 }, after: { aiCredits: 300 } });

      // Out of bounds is refused, and nothing changes.
      for (const aiCredits of [-1, 1_000_001, 1.5]) {
        expect((await admin.put("/v1/admin/free-account", { revision: 2, aiCredits }).expect(400)).body.errorCode).toBe("validation_failed");
      }
      expect((await admin.get("/v1/admin/free-account").expect(200)).body.data.setting).toMatchObject({ aiCredits: 300, revision: 2 });

      // A refusal for a plan is counted for the day.
      const a = await signUp();
      await addWorkspace(a.browser, a.accountId).expect(403);
      const numbers = (await admin.get("/v1/admin/free-account").expect(200)).body.data;
      expect(numbers).toMatchObject({ freeAccounts: 1, givenLast30Days: 1 });
      expect(numbers.refusals.plan_required_refused.at(-1)).toBeGreaterThan(0);
    });
  });

  describe("the landing", () => {
    it("lists the free start's numbers, and no trial", async () => {
      await t.setBaseStorage(100);
      const listed = (await t.http().get("/v1/packages").expect(200)).body.data;
      expect(listed).not.toHaveProperty("trial");
      expect(listed.free).toEqual({ users: 1, workspaces: 1, aiCredits: 0, storageMb: 100 });
    });

    it("saving the free credits clears the cached list and asks for a landing refresh", async () => {
      expect((await t.http().get("/v1/packages").expect(200)).body.data.free.aiCredits).toBe(0);
      await saveFree(200);
      expect(await t.prisma.landingRefresh.count()).toBe(1);
      expect((await t.http().get("/v1/packages").expect(200)).body.data.free.aiCredits).toBe(200);
    });
  });

  it("a clock jump does not change the free account: it never ends", async () => {
    const a = await signUp();
    t.clock.advance(400 * DAY);
    await a.browser.signInCustomer("owner-1@example.test");
    expect(await usage(a.browser, a.accountId)).toMatchObject({ plan: "none" });
    expect((await a.browser.get("/v1/auth/me").expect(200)).body.data.accounts[0]).toMatchObject({ plan: "none", planEnded: false });
  });
});
