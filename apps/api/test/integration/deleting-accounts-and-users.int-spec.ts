// First: sets TRUST_PROXY and LOG_LEVEL before the app's config is read.
import { savedEnv } from "./customer-auth.env";
import { unzipSync, strFromU8 } from "fflate";
import { AccountDeletions } from "../../src/modules/customer/accounts/accounts.module";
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

  // Not about limits: an unlimited trial lets these accounts add people and workspaces.
  const { user, account, member } = accountsFixtures(() => t, { trial: true });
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
      await a.browser.get(`/v1/accounts/${a.accountId}/export`).expect(200);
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

  describe("delete my user", () => {
    it("deletes the user of someone who owns no account at once and signs them out; the accounts they were in stay", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const preview = (await m.browser.get("/v1/me/deletion").expect(200)).body.data;
      expect(preview).toMatchObject({ immediate: true, account: null, leaves: [{ id: a.accountId, workspaces: ["Test Business 1", "Test Business 2"] }] });

      const res = await m.browser.delete("/v1/me").expect(200);
      expect(res.body.data).toEqual({ result: "deleted" });
      expect(String(res.headers["set-cookie"])).toContain("orvia_customer_session=;");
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

  describe("export", () => {
    it("is a ZIP of the account's data, with a files folder by workspace, and no secrets", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[1]!.id]);
      expect((await m.browser.get(`/v1/accounts/${a.accountId}/export`).expect(403)).body.errorCode).toBe("forbidden");

      const res = await a.browser
        .get(`/v1/accounts/${a.accountId}/export`)
        .buffer(true)
        .parse((response, done) => {
          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer) => chunks.push(chunk));
          response.on("end", () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers["content-type"]).toBe("application/zip");
      expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="orvia-export-\d{4}-\d{2}-\d{2}\.zip"$/);

      const zip = unzipSync(new Uint8Array(res.body as Buffer));
      expect(Object.keys(zip).sort()).toEqual(["data.json", "files/", `files/${a.workspaces[0]!.id}/`, `files/${a.workspaces[1]!.id}/`].sort());
      const text = strFromU8(zip["data.json"]!);
      const data = JSON.parse(text);
      expect(data).toMatchObject({ exportVersion: 1, account: { id: a.accountId, billingCountry: "EG", currency: "EGP" } });
      expect(data.workspaces.map((w: { name: string }) => w.name)).toEqual(["Test Business 1", "Test Business 2"]);
      expect(data.members).toEqual([
        expect.objectContaining({ email: "owner-1@example.test", role: "owner", workspaceIds: [a.workspaces[0]!.id, a.workspaces[1]!.id] }),
        expect.objectContaining({ email: "member-1@example.test", role: "member", workspaceIds: [a.workspaces[1]!.id] }),
      ]);
      for (const secret of ["passwordHash", "$argon2", "tokenHash"]) expect(text).not.toContain(secret);
    });
  });

  it("logs ids only: no email, name or workspace name", async () => {
    const a = await account();
    await member(a.accountId, [a.workspaces[0]!.id]);
    await a.browser.get(`/v1/accounts/${a.accountId}/export`).expect(200);
    await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
    t.clock.advance(GRACE_MS);
    await purge();

    const all = logs.join("\n");
    for (const event of ["accounts.exported", "accounts.deletion_requested", "accounts.account_purged", "accounts.user_deleted", "accounts.purge_ran"]) expect(all).toContain(event);
    for (const secret of ["owner-1@example.test", "member-1@example.test", "Test Owner", "Test Member", "Test Business 1"]) expect(all).not.toContain(secret);
  });
});
