// First: sets TRUST_PROXY and LOG_LEVEL before the app's config is read.
import { savedEnv } from "./customer-auth.env";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { Retention } from "@/modules/core/retention/retention.module";
import { AccountDeletions } from "@/modules/core/accounts/accounts.module";
import { emailHash } from "@/modules/core/notifications/notifications.module";
import { RETENTION_RULE_LIST } from "@/bootstrap/retention.rules";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;
const GRACE_MS = 14 * DAY_MS;

/** docs/features/customer-accounts/deleting-accounts-and-users.md */
describe("Deleting accounts and users (integration)", () => {
  let t: TestApp;
  const logs: string[] = [];
  let writeSpy: jest.SpyInstance;

  beforeAll(async () => {
    writeSpy = jest.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
      logs.push(String(chunk));
      return true;
    });
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setFlag("customer_invites", true);
    logs.length = 0;
  });
  afterAll(async () => {
    await t.app.close();
    writeSpy.mockRestore();
    process.env.TRUST_PROXY = savedEnv.TRUST_PROXY;
    process.env.LOG_LEVEL = savedEnv.LOG_LEVEL;
  });

  // Not about limits: an unlimited plan lets these accounts add people and workspaces.
  const { user, account, member } = accountsFixtures(() => t, { plan: true });
  const purge = () => t.app.get(AccountDeletions).purgeDue();
  const auditActions = async () => (await t.prisma.auditEvent.findMany({ orderBy: { occurredAt: "asc" } })).map((e) => e.action);
  const sent = async () => (await t.emails()).map((e) => [e.template, e.to]);

  describe("asking", () => {
    it("needs the password typed in the last 10 minutes, and the owner role", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const ad = await member(a.accountId, [], "admin-1@example.test", "admin");
      expect((await m.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await ad.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(403)).body.errorCode).toBe("forbidden");
      t.clock.advance(10 * 60 * 1000 + 1);
      expect((await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(403)).body.errorCode).toBe("reauth_required");
      expect(await t.prisma.accountDeletion.count()).toBe(0);
    });

    it("stops the account at once: only export, the deletion page and leaving still work", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const res = await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      const dueAt = new Date(t.clock.now().getTime() + GRACE_MS).toISOString();
      expect(res.body.data).toEqual({ dueAt });

      expect((await a.browser.get(`/v1/accounts/${a.accountId}/members`).expect(403)).body.errorCode).toBe("account_pending_deletion");
      expect((await a.browser.patch(`/v1/workspaces/${a.workspaces[0]!.id}`, { name: "Test Business 3" }).expect(403)).body.errorCode).toBe("account_pending_deletion");
      expect((await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(403)).body.errorCode).toBe("account_pending_deletion");
      await a.browser.post(`/v1/accounts/${a.accountId}/exports`).expect(200);
      expect((await a.browser.get(`/v1/accounts/${a.accountId}/deletion`).expect(200)).body.data).toMatchObject({ scheduledFor: dueAt, dueAt });

      const me = (await m.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts).toEqual([expect.objectContaining({ id: a.accountId, deletionScheduledFor: dueAt })]);
      expect(me.workspaces).toEqual([]);
      await m.browser.post(`/v1/accounts/${a.accountId}/leave`).expect(204);

      // Members are not emailed when it starts; the owner is.
      expect(await sent()).toEqual([["account_deletion_started", "owner-1@example.test"]]);
      const [started] = await t.emails();
      expect(started!.params).toMatchObject({ workspaces: "Test Business 1 and Test Business 2", dueAt, userGoes: true });
      expect(await auditActions()).toEqual(["account.deletion_requested", "member.left"]);
    });

    it("refuses invites into the account while it is being deleted", async () => {
      const a = await account();
      await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-1@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(201);
      const link = ((await t.emails()).find((e) => e.template === "invite")!.params as { link: string }).link;
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      const guest = await newBrowser(t);
      expect((await guest.post("/v1/invites/preview", { token: link.split("#token=")[1] }).expect(403)).body.errorCode).toBe("account_pending_deletion");
    });
  });

  describe("the preview", () => {
    it("says the user goes when they are in no other account, and counts admins and members", async () => {
      const a = await account();
      await member(a.accountId, [a.workspaces[0]!.id]);
      await member(a.accountId, [], "admin-1@example.test", "admin");
      const preview = (await a.browser.get(`/v1/accounts/${a.accountId}/deletion`).expect(200)).body.data;
      expect(preview).toEqual({ id: a.accountId, workspaces: ["Test Business 1", "Test Business 2"], dueAt: expect.any(String), scheduledFor: null, memberCount: 2, userGoes: true, staysIn: [] });
    });

    it("keeps the user while they are an admin or a member of another account", async () => {
      const a = await account();
      const other = await account("owner-2@example.test", ["Test Business 9"]);
      const mine = await member(other.accountId, [other.workspaces[0]!.id], "owner-1@example.test");
      const preview = (await a.browser.get(`/v1/accounts/${a.accountId}/deletion`).expect(200)).body.data;
      expect(preview).toMatchObject({ userGoes: false, staysIn: [{ id: other.accountId, workspaces: ["Test Business 9"] }] });

      await mine.browser.post(`/v1/accounts/${other.accountId}/leave`).expect(204);
      expect((await a.browser.get(`/v1/accounts/${a.accountId}/deletion`).expect(200)).body.data).toMatchObject({ userGoes: true, staysIn: [] });
    });
  });

  describe("canceling", () => {
    it("restores the account as it was and tells the members", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      await a.browser.delete(`/v1/accounts/${a.accountId}/deletion`).expect(204);

      await a.browser.get(`/v1/accounts/${a.accountId}/members`).expect(200);
      expect((await m.browser.get("/v1/auth/me").expect(200)).body.data.workspaces).toHaveLength(1);
      expect((await t.emails()).filter((e) => e.template === "account_deletion_canceled").map((e) => e.to)).toEqual(["member-1@example.test"]);
      expect(await t.prisma.accountDeletion.findMany({ select: { status: true } })).toEqual([{ status: "canceled" }]);
      expect((await a.browser.delete(`/v1/accounts/${a.accountId}/deletion`).expect(404)).body.errorCode).toBe("not_found");
      expect(await auditActions()).toEqual(["account.deletion_requested", "account.deletion_canceled"]);

      t.clock.advance(GRACE_MS + 1);
      expect(await purge()).toMatchObject({ purged: 0 });
    });
  });

  describe("through the daily retention run", () => {
    const daily = () => t.app.get(Retention, { strict: false }).runDaily();
    const purgeRule = RETENTION_RULE_LIST.find((rule) => rule.id === "accounts.purge")!;
    const lastRun = (ruleId: string) => t.prisma.retentionRun.findFirst({ where: { ruleId, mode: "live" }, orderBy: { startedAt: "desc" } });

    it("a dry run counts the accounts due and deletes nothing; the daily run then deletes them", async () => {
      const a = await account();
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      t.clock.advance(GRACE_MS);

      expect(await t.app.get(RetentionRunner, { strict: false }).run(purgeRule, { mode: "dry" })).toMatchObject({ status: "ok", rowsDeleted: 1 });
      expect(await t.prisma.account.count()).toBe(1);

      await daily();
      expect(await lastRun("accounts.purge")).toMatchObject({ status: "ok", rowsDeleted: 1, moreLeft: false });
      expect(await t.prisma.account.count()).toBe(0);
      expect(await t.prisma.accountDeletion.findMany({ select: { status: true } })).toEqual([{ status: "completed" }]);
    });

    it("money records outlive the account: payments without card details, the credit ledger without its account", async () => {
      const a = await account();
      const now = t.clock.now();
      const payment = await t.prisma.payment.create({
        data: { accountId: a.accountId, kind: "charge", purpose: "add_on", addOnFeature: "aiCredits", addOnQuantity: 1, purchaseKey: "test-purchase-1", provider: "simulator", amount: 5000, currency: "EGP", status: "succeeded", simulated: true, receiptNumber: "2026-000001", createdAt: now },
      });
      await t.prisma.creditEntry.create({ data: { accountId: a.accountId, at: now, kind: "pack_bought", monthlyDelta: 0, packsDelta: 100, monthlyAfter: 0, packsAfter: 100, paymentId: payment.id } });
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      t.clock.advance(GRACE_MS);

      expect(await daily()).toMatchObject({ failed: 0 });
      expect(await t.prisma.account.count()).toBe(0);
      // The pack's payment, and the plan's from the fixture: both kept, neither with its account.
      const payments = await t.prisma.payment.findMany({ select: { accountId: true, amount: true, receiptNumber: true } });
      expect(payments).toContainEqual({ accountId: null, amount: 5000, receiptNumber: "2026-000001" });
      expect(payments.map((p) => p.accountId)).toEqual([null, null]);
      expect(await t.prisma.creditEntry.findMany({ select: { accountId: true, packsDelta: true, paymentId: true } })).toEqual([{ accountId: null, packsDelta: 100, paymentId: payment.id }]);
      expect(await t.prisma.creditBalance.count()).toBe(0);
    });

    it("account_purge_paused still holds the purge alone, and retention_paused holds everything", async () => {
      const a = await account();
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      t.clock.advance(GRACE_MS);

      await t.setFlag("account_purge_paused", true);
      await daily();
      expect(await lastRun("accounts.purge")).toMatchObject({ status: "ok", rowsDeleted: 0, moreLeft: false });
      expect(await t.prisma.account.count()).toBe(1);

      await t.setFlag("account_purge_paused", false);
      await t.setFlag("retention_paused", true);
      expect(await daily()).toMatchObject({ paused: true });
      expect(await t.prisma.account.count()).toBe(1);
    });

    it("removes expired sign-ups, links and invites, and leaves those still open", async () => {
      const a = await account();
      const now = t.clock.now();
      const at = (ms: number) => new Date(now.getTime() + ms);
      const signup = (email: string, expiresAt: Date) => ({ email, name: "Test Person", passwordHash: "test-hash", locale: "en" as const, businessName: "Test Business 3", tokenHash: `test-${email}`, expiresAt, createdAt: now });
      await t.prisma.pendingSignup.deleteMany();
      await t.prisma.pendingSignup.createMany({ data: [signup("late-1@example.test", at(-1)), signup("open-1@example.test", at(DAY_MS))] });
      const other = await user("member-2@example.test");
      await t.prisma.userToken.createMany({
        data: [
          { userId: a.owner.id, kind: "password_reset", tokenHash: "test-token-late", expiresAt: at(-1), createdAt: now },
          { userId: other.id, kind: "password_reset", tokenHash: "test-token-open", expiresAt: at(DAY_MS), createdAt: now },
        ],
      });
      const invite = (email: string, expiresAt: Date) =>
        t.prisma.invite.create({ data: { accountId: a.accountId, email, tokenHash: `test-${email}`, expiresAt, createdAt: now, workspaces: { create: { workspaceId: a.workspaces[0]!.id } } } });
      await invite("late-2@example.test", at(-1));
      await invite("open-2@example.test", at(DAY_MS));

      expect(await daily()).toMatchObject({ paused: false, failed: 0, rowsDeleted: 3 });

      expect(await t.prisma.pendingSignup.findMany({ select: { email: true } })).toEqual([{ email: "open-1@example.test" }]);
      expect(await t.prisma.userToken.findMany({ select: { tokenHash: true } })).toEqual([{ tokenHash: "test-token-open" }]);
      expect(await t.prisma.invite.findMany({ select: { email: true } })).toEqual([{ email: "open-2@example.test" }]);
      expect(await t.prisma.inviteWorkspace.count()).toBe(1);
      expect(await t.prisma.account.count()).toBe(1);
    });
  });

  describe("the purge", () => {
    it("deletes the account and its owner's user after 14 days, keeps members' users, and tells everyone", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);

      t.clock.advance(GRACE_MS - 1);
      expect(await purge()).toEqual({ purged: 0, failed: 0, paused: false });
      t.clock.advance(1);
      expect(await purge()).toEqual({ purged: 1, failed: 0, paused: false });

      expect(await t.prisma.account.count()).toBe(0);
      expect(await t.prisma.workspace.count()).toBe(0);
      expect(await t.prisma.user.findMany({ select: { email: true } })).toEqual([{ email: "member-1@example.test" }]);
      expect(await t.prisma.accountDeletion.findMany({ select: { status: true, userDeleted: true } })).toEqual([{ status: "completed", userDeleted: true }]);
      expect((await a.browser.get("/v1/auth/me").expect(401)).body.errorCode).toBe("unauthorized");
      expect((await newBrowser(t).then((b) => b.signInCustomer("member-1@example.test"))).status).toBe(204);
      expect(m.userId).toBeDefined();

      expect((await sent()).slice(1)).toEqual([
        ["account_deleted", "owner-1@example.test"],
        ["account_deleted", "member-1@example.test"],
        ["user_deleted", "owner-1@example.test"],
      ]);
      const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account.deleted" } });
      expect(event).toMatchObject({ actorType: "system", actorId: null, targetId: a.accountId, after: { userDeleted: true } });
    });

    it("keeps the owner's user while they are in another account", async () => {
      const a = await account();
      const other = await account("owner-2@example.test", ["Test Business 9"]);
      await member(other.accountId, [other.workspaces[0]!.id], "owner-1@example.test");
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      t.clock.advance(GRACE_MS);
      await purge();
      expect(await t.prisma.accountDeletion.findFirst({ select: { userDeleted: true } })).toEqual({ userDeleted: false });
      expect(await t.prisma.accountMember.findMany({ where: { user: { email: "owner-1@example.test" } }, select: { accountId: true, role: true } })).toEqual([{ accountId: other.accountId, role: "member" }]);
      expect(await sent()).not.toContainEqual(["user_deleted", "owner-1@example.test"]);
    });

    it("waits while account_purge_paused is on", async () => {
      const a = await account();
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      await t.setFlag("account_purge_paused", true);
      t.clock.advance(GRACE_MS);
      expect(await purge()).toEqual({ purged: 0, failed: 0, paused: true });
      expect(await t.prisma.account.count()).toBe(1);
      await t.setFlag("account_purge_paused", false);
      expect(await purge()).toMatchObject({ purged: 1 });
    });
  });

  describe("staff delete an account at once", () => {
    const staffAs = async (username: string, role: "admin" | "editor") => {
      await t.createStaff({ username, role });
      const browser = await newBrowser(t);
      await browser.signIn(username);
      return browser;
    };

    it("with no waiting period: the account and its owner's user go, members' users stay, everyone is told, and the audit names the staff member", async () => {
      const a = await account();
      await member(a.accountId, [a.workspaces[0]!.id]);
      const editor = await staffAs("test-editor-1", "editor");
      expect((await editor.delete(`/v1/admin/customer-accounts/${a.accountId}`).expect(403)).body.errorCode).toBe("forbidden");
      expect(await t.prisma.account.count()).toBe(1);

      // The owner's email had the free credits, as someone else's did.
      const claimedAt = t.clock.now();
      await t.prisma.freeCreditClaim.createMany({ data: [{ emailHash: emailHash("owner-1@example.test"), claimedAt }, { emailHash: emailHash("other-1@example.test"), claimedAt }], skipDuplicates: true });

      const staff = await staffAs("test-admin-1", "admin");
      await staff.delete(`/v1/admin/customer-accounts/${a.accountId}`).expect(204);

      expect(await t.prisma.account.count()).toBe(0);
      expect(await t.prisma.workspace.count()).toBe(0);
      expect(await t.prisma.user.findMany({ select: { email: true } })).toEqual([{ email: "member-1@example.test" }]);
      expect(await t.prisma.accountDeletion.findMany({ select: { status: true, userDeleted: true } })).toEqual([{ status: "completed", userDeleted: true }]);
      expect((await a.browser.get("/v1/auth/me").expect(401)).body.errorCode).toBe("unauthorized");
      expect(await sent()).toEqual([
        ["account_deleted", "owner-1@example.test"],
        ["account_deleted", "member-1@example.test"],
        ["user_deleted", "owner-1@example.test"],
      ]);
      const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account.deleted" } });
      expect(event).toMatchObject({ actorType: "staff", targetId: a.accountId, after: { userDeleted: true, byStaff: true } });
      expect(event.actorId).not.toBeNull();

      expect((await staff.delete(`/v1/admin/customer-accounts/${a.accountId}`).expect(404)).body.errorCode).toBe("not_found");
      // A clean start: the owner's email is no longer marked as having had the free credits; other emails are.
      expect(await t.prisma.freeCreditClaim.findMany({ select: { emailHash: true } })).toEqual([{ emailHash: emailHash("other-1@example.test") }]);
    });

    it("purges the deletion the owner already scheduled, and is not held by account_purge_paused", async () => {
      const a = await account();
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      await t.setFlag("account_purge_paused", true);
      const staff = await staffAs("test-admin-1", "admin");
      await staff.delete(`/v1/admin/customer-accounts/${a.accountId}`).expect(204);
      expect(await t.prisma.account.count()).toBe(0);
      expect(await t.prisma.accountDeletion.findMany({ select: { status: true } })).toEqual([{ status: "completed" }]);
    });
  });

  describe("delete my user", () => {
    it("deletes the user of someone who owns no account at once and signs them out; the accounts they were in stay", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const preview = (await m.browser.get("/v1/me/deletion").expect(200)).body.data;
      expect(preview).toMatchObject({ immediate: true, account: null, leaves: [{ id: a.accountId, workspaces: ["Test Business 1", "Test Business 2"] }] });

      const res = await m.browser.delete("/v1/me").expect(200);
      expect(res.body.data).toEqual({ result: "deleted" });
      expect(String(res.headers["set-cookie"])).toContain("orvistra_customer_session=;");
      expect((await m.browser.get("/v1/auth/me").expect(401)).body.errorCode).toBe("unauthorized");
      expect(await t.prisma.accountMember.count({ where: { accountId: a.accountId } })).toBe(1);
      expect(await sent()).toEqual([["user_deleted", "member-1@example.test"]]);
      expect(await auditActions()).toEqual(["user.deleted"]);
    });

    it("for an owner, schedules their account, and the user goes with it even while in another account", async () => {
      const a = await account();
      const other = await account("owner-2@example.test", ["Test Business 9"]);
      await member(other.accountId, [other.workspaces[0]!.id], "owner-1@example.test");
      const preview = (await a.browser.get("/v1/me/deletion").expect(200)).body.data;
      expect(preview).toMatchObject({ immediate: false, account: { id: a.accountId, memberCount: 0, scheduledFor: null }, leaves: [{ id: other.accountId }] });

      expect((await a.browser.delete("/v1/me").expect(200)).body.data).toEqual({ result: "scheduled" });
      expect(await t.prisma.accountDeletion.findMany({ select: { status: true, withUser: true } })).toEqual([{ status: "scheduled", withUser: true }]);
      expect((await a.browser.get(`/v1/accounts/${a.accountId}/deletion`).expect(200)).body.data).toMatchObject({ userGoes: true, staysIn: [] });
      await a.browser.get("/v1/auth/me").expect(200);
      t.clock.advance(GRACE_MS);
      expect(await purge()).toMatchObject({ purged: 1 });
      expect(await t.prisma.user.findMany({ select: { email: true } })).toEqual([{ email: "owner-2@example.test" }]);
      expect(await t.prisma.accountMember.count({ where: { accountId: other.accountId } })).toBe(1);
    });

    it("an owner whose account is already being deleted: their user now goes with it", async () => {
      const a = await account();
      const other = await account("owner-2@example.test", ["Test Business 9"]);
      await member(other.accountId, [other.workspaces[0]!.id], "owner-1@example.test");
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      expect((await a.browser.delete("/v1/me").expect(200)).body.data).toEqual({ result: "scheduled" });
      expect(await t.prisma.accountDeletion.findMany({ select: { withUser: true } })).toEqual([{ withUser: true }]);
      expect(await auditActions()).toEqual(["account.deletion_requested", "account.deletion_requested"]);
    });

    it("needs the password typed in the last 10 minutes", async () => {
      await user("person-1@example.test");
      const browser = await newBrowser(t);
      await browser.signInCustomer("person-1@example.test");
      t.clock.advance(10 * 60 * 1000 + 1);
      expect((await browser.delete("/v1/me").expect(403)).body.errorCode).toBe("reauth_required");
    });
  });

  // The export itself: exports-and-storage-checks.int-spec.ts.

  it("logs ids only: no email, name or workspace name", async () => {
    const a = await account();
    await member(a.accountId, [a.workspaces[0]!.id]);
    await a.browser.post(`/v1/accounts/${a.accountId}/exports`).expect(200);
    await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
    t.clock.advance(GRACE_MS);
    await purge();

    const all = logs.join("\n");
    for (const event of ["exports.requested", "accounts.deletion_requested", "accounts.account_purged", "accounts.user_deleted", "accounts.purge_ran"]) expect(all).toContain(event);
    for (const secret of ["owner-1@example.test", "member-1@example.test", "Test Owner", "Test Member", "Test Business 1"]) expect(all).not.toContain(secret);
  });
});
