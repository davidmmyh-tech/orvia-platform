// First: sets TRUST_PROXY and LOG_LEVEL before the app's config is read.
import { savedEnv } from "./customer-auth.env";
import { EMAIL_PROVIDER } from "../../src/infra/providers/email/email-provider.port";
import type { SimulatedEmailProvider, SimulatedWebhookBody } from "../../src/infra/providers/email/adapters/simulated-email.adapter";
import { AccountDeletions } from "../../src/modules/customer/accounts/accounts.module";
import { emailHash } from "../../src/modules/customer/notifications/notifications.module";
import { RECOVERY_QUESTIONS } from "../../src/modules/customer/recovery/recovery.module";
import { accountsFixtures, PASSWORD } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** docs/features/customer-accounts/admin-views-bounces-and-recovery.md */
describe("Admin views, email bounces, owner recovery and suspension (integration)", () => {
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
    await t.setFlag("account_recovery", true);
    logs.length = 0;
  });
  afterAll(async () => {
    await t.app.close();
    writeSpy.mockRestore();
    process.env.TRUST_PROXY = savedEnv.TRUST_PROXY;
    process.env.LOG_LEVEL = savedEnv.LOG_LEVEL;
  });

  const { account, member } = accountsFixtures(() => t);
  const staff = async (role: "admin" | "editor", username = `test-${role}-1`) => {
    await t.createStaff({ username, role });
    const browser = await newBrowser(t);
    await browser.signIn(username);
    return { browser, id: (await t.prisma.staffUser.findUniqueOrThrow({ where: { username } })).id };
  };
  const sent = async () => (await t.emails()).map((e) => [e.template, e.to]);
  const lastLink = async (template: string) => {
    const message = (await t.emails()).filter((e) => e.template === template).at(-1);
    return (message?.params as { link: string } | undefined)?.link ?? "";
  };
  const tokenOf = (link: string) => link.split("#token=")[1] ?? "";

  const answers = (overrides: Record<string, string | null> = {}) => ({
    ...Object.fromEntries(RECOVERY_QUESTIONS.map((q) => [q, `Test answer ${q}`])),
    lastInvoice: null,
    ...overrides,
  });
  const askRecovery = async (body: { oldEmail?: string | null; newEmail?: string } = {}, status = 204) =>
    (await newBrowser(t))
      .post("/v1/auth/account-recovery", {
      name: "Test Owner",
      newEmail: body.newEmail ?? "new-owner@example.test",
      oldEmail: body.oldEmail === undefined ? null : body.oldEmail,
      locale: "en",
      answers: answers(),
    })
      .expect(status);
  /** Asks and opens the confirm link: the request is `waiting` (or `linked`, by its old email). */
  const confirmedRequest = async (body: { oldEmail?: string | null; newEmail?: string } = {}) => {
    await askRecovery(body);
    const token = tokenOf(await lastLink("recovery_confirm"));
    await (await newBrowser(t)).post("/v1/auth/account-recovery/confirm", { token }).expect(204);
    return t.prisma.accountRecoveryRequest.findFirstOrThrow({ where: { newEmail: body.newEmail ?? "new-owner@example.test" }, orderBy: { requestedAt: "desc" } });
  };

  const simulator = () => t.app.get<SimulatedEmailProvider>(EMAIL_PROVIDER);
  const postWebhook = (body: SimulatedWebhookBody, id?: string) => {
    const request = simulator().webhook(body, id);
    return t
      .http()
      .post("/v1/webhooks/email")
      .set({ ...(request.headers as Record<string, string>) })
      .send(request.rawBody.toString());
  };

  describe("email bounces", () => {
    it("suppresses a permanently bounced address once, stored as a hash only", async () => {
      await postWebhook({ type: "bounced", recipients: ["Owner-1@example.test"] }, "sim_evt_1").expect(204);
      await postWebhook({ type: "bounced", recipients: ["owner-1@example.test"] }, "sim_evt_1").expect(204);
      const rows = await t.prisma.emailSuppression.findMany();
      expect(rows).toEqual([{ emailHash: emailHash("owner-1@example.test"), reason: "bounced", providerEventId: "sim_evt_1", createdAt: expect.any(Date) }]);
      expect(JSON.stringify(rows)).not.toContain("example.test");
    });

    it("ignores a temporary bounce, suppresses a complaint, and lifts what the provider lifts", async () => {
      await postWebhook({ type: "bounced", permanent: false, recipients: ["owner-1@example.test"] }).expect(204);
      expect(await t.prisma.emailSuppression.count()).toBe(0);
      await postWebhook({ type: "complained", recipients: ["owner-1@example.test"] }).expect(204);
      expect(await t.prisma.emailSuppression.findFirstOrThrow()).toMatchObject({ reason: "complained" });
      await postWebhook({ type: "unsuppressed", recipients: ["owner-1@example.test"] }).expect(204);
      expect(await t.prisma.emailSuppression.count()).toBe(0);
    });

    it("refuses an unsigned or tampered webhook, without CSRF or a session", async () => {
      expect((await t.http().post("/v1/webhooks/email").send({ type: "bounced", recipients: ["owner-1@example.test"] }).expect(401)).body.errorCode).toBe("unauthorized");
      const request = simulator().webhook({ type: "bounced", recipients: ["owner-1@example.test"] });
      await t
        .http()
        .post("/v1/webhooks/email")
        .set({ ...(request.headers as Record<string, string>) })
        .send(request.rawBody.toString().replace("owner-1", "owner-2"))
        .expect(401);
      expect(await t.prisma.emailSuppression.count()).toBe(0);
    });

    it("tells the signed-in user their address stopped working", async () => {
      const a = await account();
      expect((await a.browser.get("/v1/auth/me").expect(200)).body.data.user).toMatchObject({ emailSuppressed: false, recoveryRequestWaiting: false });
      await postWebhook({ type: "bounced", recipients: ["owner-1@example.test"] }).expect(204);
      expect((await a.browser.get("/v1/auth/me").expect(200)).body.data.user.emailSuppressed).toBe(true);
    });

    it("lets staff admins look up and lift a suppression, with an audit event; editors cannot", async () => {
      await postWebhook({ type: "bounced", recipients: ["owner-1@example.test"] }).expect(204);
      const editor = await staff("editor");
      await editor.browser.get("/v1/admin/email-suppressions?email=owner-1@example.test").expect(403);
      const admin = await staff("admin");
      expect((await admin.browser.get("/v1/admin/email-suppressions?email=OWNER-1@example.test").expect(200)).body.data).toMatchObject({ email: "owner-1@example.test", suppressed: true, reason: "bounced" });
      await admin.browser.delete("/v1/admin/email-suppressions?email=owner-1@example.test").expect(204);
      await admin.browser.delete("/v1/admin/email-suppressions?email=owner-1@example.test").expect(404);
      expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "email_suppression.removed" } })).toMatchObject({ actorId: admin.id, targetId: emailHash("owner-1@example.test") });
    });
  });

  describe("owner recovery: asking", () => {
    it("is refused while the flag is off", async () => {
      await t.setFlag("account_recovery", false);
      expect((await askRecovery({}, 403)).body.errorCode).toBe("recovery_closed");
    });

    it("needs every question answered (null for \"I don't remember\")", async () => {
      const browser = await newBrowser(t);
      const missing: Record<string, string | null> = answers();
      delete missing.lastExport;
      const res = await browser.post("/v1/auth/account-recovery", { name: "Test Owner", newEmail: "new-owner@example.test", oldEmail: null, locale: "en", answers: missing }).expect(400);
      expect(res.body.errorCode).toBe("validation_failed");
    });

    it("answers the same whatever the account, and emails a confirm link to the new address", async () => {
      await account();
      await askRecovery({ oldEmail: "owner-1@example.test" });
      await askRecovery({ oldEmail: "nobody@example.test", newEmail: "someone@example.test" });
      expect(await sent()).toEqual([
        ["recovery_confirm", "new-owner@example.test"],
        ["recovery_confirm", "someone@example.test"],
      ]);
      const rows = await t.prisma.accountRecoveryRequest.findMany({ orderBy: { requestedAt: "asc" } });
      expect(rows.map((r) => r.status)).toEqual(["unconfirmed", "unconfirmed"]);
      expect(rows[0]!.answers).toMatchObject({ businessName: "Test answer businessName", lastInvoice: null });
    });

    it("links by the old email at confirmation and warns the owner's current address", async () => {
      const a = await account();
      const row = await confirmedRequest({ oldEmail: "owner-1@example.test" });
      expect(row).toMatchObject({ status: "linked", accountId: a.accountId, userId: a.owner.id, linkedById: null });
      expect(await sent()).toContainEqual(["recovery_requested", "owner-1@example.test"]);
      expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account_recovery.linked" } })).toMatchObject({ actorType: "system", after: { accountId: a.accountId, automatic: true } });
      expect((await a.browser.get("/v1/auth/me").expect(200)).body.data.user.recoveryRequestWaiting).toBe(true);
    });

    it("expires a link not opened in 24 hours", async () => {
      await askRecovery({}, 204);
      const token = tokenOf(await lastLink("recovery_confirm"));
      t.clock.advance(DAY_MS + 1);
      expect((await (await newBrowser(t)).post("/v1/auth/account-recovery/confirm", { token }).expect(400)).body.errorCode).toBe("token_invalid");
      expect(await t.prisma.accountRecoveryRequest.findFirstOrThrow()).toMatchObject({ status: "expired" });
    });
  });

  describe("owner recovery: staff", () => {
    it("lets editors read a request but only admins link it, and only once confirmed", async () => {
      const a = await account();
      await askRecovery({}, 204);
      const unconfirmed = await t.prisma.accountRecoveryRequest.findFirstOrThrow();
      const admin = await staff("admin");
      expect((await admin.browser.put(`/v1/admin/recovery-requests/${unconfirmed.id}/account`, { accountId: a.accountId }).expect(409)).body.errorCode).toBe("recovery_unconfirmed");

      const token = tokenOf(await lastLink("recovery_confirm"));
      await (await newBrowser(t)).post("/v1/auth/account-recovery/confirm", { token }).expect(204);
      const editor = await staff("editor");
      const list = await editor.browser.get("/v1/admin/recovery-requests").expect(200);
      expect(list.body.data.items.map((r: { id: string; status: string }) => [r.id, r.status])).toEqual([[unconfirmed.id, "waiting"]]);
      const read = await editor.browser.get(`/v1/admin/recovery-requests/${unconfirmed.id}`).expect(200);
      expect(read.body.data.answers).toHaveLength(RECOVERY_QUESTIONS.length);
      expect(read.body.data.answers.find((x: { question: string }) => x.question === "lastInvoice")).toEqual({ question: "lastInvoice", answer: null });
      expect(read.body.data.account).toBeNull();
      await editor.browser.put(`/v1/admin/recovery-requests/${unconfirmed.id}/account`, { accountId: a.accountId }).expect(403);

      await admin.browser.put(`/v1/admin/recovery-requests/${unconfirmed.id}/account`, { accountId: a.accountId }).expect(204);
      const linked = await editor.browser.get(`/v1/admin/recovery-requests/${unconfirmed.id}`).expect(200);
      expect(linked.body.data).toMatchObject({ status: "linked", linkedBy: "Test test-admin-1", linkedAutomatically: false, linkedThisWeek: 1 });
      expect(linked.body.data.account.members[0]).toMatchObject({ role: "owner", email: "owner-1@example.test" });
      expect(await sent()).toContainEqual(["recovery_requested", "owner-1@example.test"]);
    });

    it("approves 24 hours after linking: new sign-in email, sessions ended, set-password link, everyone told", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const row = await confirmedRequest({ oldEmail: "owner-1@example.test" });
      const admin = await staff("admin");

      const early = await admin.browser.post(`/v1/admin/recovery-requests/${row.id}/approve`, { note: "Answers match" }).expect(409);
      expect(early.body).toMatchObject({ errorCode: "recovery_cooldown", details: [{ field: "approvableAt", rule: new Date(row.linkedAt!.getTime() + DAY_MS).toISOString() }] });
      await admin.browser.post(`/v1/admin/recovery-requests/${row.id}/approve`, {}).expect(400);

      t.clock.advance(DAY_MS);
      await admin.browser.post(`/v1/admin/recovery-requests/${row.id}/approve`, { note: "Answers match" }).expect(204);
      expect(await t.prisma.user.findUniqueOrThrow({ where: { id: a.owner.id } })).toMatchObject({ email: "new-owner@example.test" });
      expect(await t.prisma.accountMember.findFirstOrThrow({ where: { accountId: a.accountId, role: "owner" } })).toMatchObject({ userId: a.owner.id });
      await a.browser.get("/v1/auth/me").expect(401);
      expect(await sent()).toEqual(
        expect.arrayContaining([
          ["recovery_approved", "new-owner@example.test"],
          ["email_changed", "owner-1@example.test"],
          ["owner_email_changed", "member-1@example.test"],
        ]),
      );
      expect((await m.browser.get("/v1/auth/me").expect(200)).body.data.user.email).toBe("member-1@example.test");

      const token = tokenOf(await lastLink("recovery_approved"));
      await (await newBrowser(t)).post("/v1/auth/password-reset/confirm", { token, password: "recovered-password-1" }).expect(204);
      expect((await (await newBrowser(t)).signInCustomer("new-owner@example.test", "recovered-password-1")).status).toBe(204);
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", PASSWORD)).body.errorCode).toBe("invalid_credentials");

      expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account_recovery.approved" } })).toMatchObject({ actorId: admin.id, targetType: "user", targetId: a.owner.id, after: { requestId: row.id, accountId: a.accountId } });
      expect(await t.prisma.accountRecoveryRequest.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ status: "approved", staffNote: "Answers match", decidedById: admin.id });
    });

    it("refuses approval when the new email is someone else's", async () => {
      const a = await account();
      await account("other-owner@example.test", ["Test Business 9"]);
      const row = await confirmedRequest({ oldEmail: a.owner.email, newEmail: "other-owner@example.test" });
      const admin = await staff("admin");
      t.clock.advance(DAY_MS);
      expect((await admin.browser.post(`/v1/admin/recovery-requests/${row.id}/approve`, { note: "Test" }).expect(409)).body.errorCode).toBe("email_taken");
    });

    it("lets the owner say \"This wasn't me\", which cancels it", async () => {
      const a = await account();
      const row = await confirmedRequest({ oldEmail: "owner-1@example.test" });
      await a.browser.delete("/v1/me/account-recovery").expect(204);
      await a.browser.delete("/v1/me/account-recovery").expect(404);
      expect(await t.prisma.accountRecoveryRequest.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ status: "canceled" });
      expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account_recovery.canceled" } })).toMatchObject({ actorType: "user", actorId: a.owner.id, targetId: row.id });
      const admin = await staff("admin");
      t.clock.advance(DAY_MS);
      expect((await admin.browser.post(`/v1/admin/recovery-requests/${row.id}/approve`, { note: "Test" }).expect(409)).body.errorCode).toBe("conflict");
    });

    it("links at most 3 requests to an account a week", async () => {
      const a = await account();
      const admin = await staff("admin");
      for (let i = 0; i < 3; i++) {
        const row = await confirmedRequest({ newEmail: `new-${i}@example.test` });
        await admin.browser.put(`/v1/admin/recovery-requests/${row.id}/account`, { accountId: a.accountId }).expect(204);
      }
      const fourth = await confirmedRequest({ newEmail: "new-4@example.test" });
      expect((await admin.browser.put(`/v1/admin/recovery-requests/${fourth.id}/account`, { accountId: a.accountId }).expect(409)).body.errorCode).toBe("recovery_limit");
      t.clock.advance(7 * DAY_MS);
      await admin.browser.signIn("test-admin-1"); // the staff session ended meanwhile
      await admin.browser.put(`/v1/admin/recovery-requests/${fourth.id}/account`, { accountId: a.accountId }).expect(204);
    });

    it("rejects with a reason staff keep; the person hears only that it was not verified", async () => {
      const row = await confirmedRequest();
      const admin = await staff("admin");
      await admin.browser.post(`/v1/admin/recovery-requests/${row.id}/reject`, { reason: "no_account", note: "No account fits" }).expect(204);
      expect(await sent()).toContainEqual(["recovery_not_verified", "new-owner@example.test"]);
      expect(await t.prisma.accountRecoveryRequest.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ status: "rejected", rejection: "no_account" });
      expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account_recovery.rejected" } })).toMatchObject({ after: { reason: "no_account" } });
    });

    it("unlinks a wrong link, back to waiting", async () => {
      const a = await account();
      const row = await confirmedRequest({ oldEmail: "owner-1@example.test" });
      const admin = await staff("admin");
      await admin.browser.delete(`/v1/admin/recovery-requests/${row.id}/account`).expect(204);
      expect(await t.prisma.accountRecoveryRequest.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ status: "waiting", accountId: null });
      expect((await a.browser.get("/v1/auth/me").expect(200)).body.data.user.recoveryRequestWaiting).toBe(false);
    });

    it("deletes an account's recovery requests when the account is purged", async () => {
      const a = await account();
      await confirmedRequest({ oldEmail: "owner-1@example.test" });
      await t.prisma.accountDeletion.create({ data: { accountId: a.accountId, requestedById: a.owner.id, requestedAt: t.clock.now(), dueAt: t.clock.now(), status: "scheduled" } });
      await t.prisma.accountRecoveryRequest.updateMany({ data: { status: "rejected" } });
      await t.app.get(AccountDeletions).purgeDue();
      expect(await t.prisma.accountRecoveryRequest.count()).toBe(0);
    });
  });

  describe("account views", () => {
    it("are for staff admins only", async () => {
      const editor = await staff("editor");
      await editor.browser.get("/v1/admin/customer-accounts").expect(403);
      await editor.browser.get("/v1/admin/customer-accounts/overview").expect(403);
    });

    it("list and search accounts, and show one with its people and recent actions", async () => {
      const a = await account("owner-1@example.test", ["Test Bakery"]);
      await account("owner-2@example.test", ["Test Garage"]);
      await member(a.accountId, [a.workspaces[0]!.id]);
      await t.prisma.auditEvent.create({ data: { occurredAt: t.clock.now(), actorType: "user", actorId: a.owner.id, action: "workspace.renamed", targetType: "workspace", targetId: a.workspaces[0]!.id } });
      const admin = await staff("admin");

      expect((await admin.browser.get("/v1/admin/customer-accounts").expect(200)).body.data.items).toHaveLength(2);
      const byName = await admin.browser.get("/v1/admin/customer-accounts?q=bakery").expect(200);
      expect(byName.body.data.items).toEqual([expect.objectContaining({ id: a.accountId, ownerEmail: "owner-1@example.test", workspaceNames: ["Test Bakery"], memberCount: 2, suspended: false })]);
      expect((await admin.browser.get("/v1/admin/customer-accounts?q=OWNER-2@example.test").expect(200)).body.data.items).toHaveLength(1);

      const detail = await admin.browser.get(`/v1/admin/customer-accounts/${a.accountId}`).expect(200);
      expect(detail.body.data.members.map((x: { role: string }) => x.role)).toEqual(["owner", "member"]);
      expect(detail.body.data.recentActivity[0]).toMatchObject({ action: "workspace.renamed" });
      expect(JSON.stringify(detail.body.data)).not.toMatch(/password|tokenHash/i);
    });

    it("count the last 30 days", async () => {
      const admin = await staff("admin");
      await account();
      await postWebhook({ type: "bounced", recipients: ["owner-1@example.test"] }).expect(204);
      const res = await admin.browser.get("/v1/admin/customer-accounts/overview").expect(200);
      expect(res.body.data.days).toHaveLength(30);
      expect(res.body.data).toMatchObject({ accounts: 1, members: 1, suspended: 0, recoveryWaiting: 0 });
      expect(res.body.data.series.find((s: { name: string }) => s.name === "bounces").values.at(-1)).toBe(1);
    });
  });

  describe("suspending an account", () => {
    it("stops the account for everyone, shows the reason, and keeps export, deletion and leave", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const admin = await staff("admin");
      await admin.browser.put(`/v1/admin/customer-accounts/${a.accountId}/suspension`, { reason: "payment_issue", message: "Contact support." }).expect(204);
      expect((await admin.browser.put(`/v1/admin/customer-accounts/${a.accountId}/suspension`, { reason: "other", message: null }).expect(409)).body.errorCode).toBe("conflict");

      expect((await a.browser.get(`/v1/accounts/${a.accountId}/members`).expect(403)).body.errorCode).toBe("account_suspended");
      expect((await a.browser.patch(`/v1/workspaces/${a.workspaces[0]!.id}`, { name: "Test Renamed" }).expect(403)).body.errorCode).toBe("account_suspended");
      await a.browser.get(`/v1/accounts/${a.accountId}/export`).expect(200);
      await a.browser.get(`/v1/accounts/${a.accountId}/deletion`).expect(200);
      const me = await m.browser.get("/v1/auth/me").expect(200);
      expect(me.body.data.accounts[0].suspension).toEqual({ reason: "payment_issue", message: "Contact support.", since: t.clock.now().toISOString() });
      expect(await sent()).toContainEqual(["account_suspended", "owner-1@example.test"]);
      await m.browser.post(`/v1/accounts/${a.accountId}/leave`).expect(204);

      await admin.browser.delete(`/v1/admin/customer-accounts/${a.accountId}/suspension`).expect(204);
      await a.browser.get(`/v1/accounts/${a.accountId}/members`).expect(200);
      expect((await a.browser.get("/v1/auth/me").expect(200)).body.data.accounts[0].suspension).toBeNull();
      expect((await t.prisma.auditEvent.findMany({ where: { targetId: a.accountId }, orderBy: { occurredAt: "asc" } })).map((e) => [e.action, e.actorId])).toEqual([
        ["account.suspended", admin.id],
        ["account.suspension_lifted", admin.id],
      ]);
      expect(await sent()).toContainEqual(["account_suspension_lifted", "owner-1@example.test"]);
    });

    it("is for staff admins only", async () => {
      const a = await account();
      const editor = await staff("editor");
      await editor.browser.put(`/v1/admin/customer-accounts/${a.accountId}/suspension`, { reason: "other", message: null }).expect(403);
      const admin = await staff("admin");
      await admin.browser.delete(`/v1/admin/customer-accounts/${a.accountId}/suspension`).expect(404);
    });
  });

  it("never logs an address, a name or an answer", async () => {
    const a = await account();
    await postWebhook({ type: "bounced", recipients: ["owner-1@example.test"] }).expect(204);
    const row = await confirmedRequest({ oldEmail: "owner-1@example.test" });
    const admin = await staff("admin");
    t.clock.advance(DAY_MS);
    await admin.browser.post(`/v1/admin/recovery-requests/${row.id}/approve`, { note: "Test approval note" }).expect(204);
    await admin.browser.put(`/v1/admin/customer-accounts/${a.accountId}/suspension`, { reason: "other", message: "Test message" }).expect(204);
    const all = logs.join("\n");
    expect(all).toContain("recovery.approved");
    for (const secret of ["owner-1@example.test", "new-owner@example.test", "Test Owner", "Test answer", "Test approval note", "Test message", "Test Business 1"]) expect(all).not.toContain(secret);
  });
});
