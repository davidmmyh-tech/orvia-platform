// First: sets TRUST_PROXY and LOG_LEVEL before the app's config is read.
import { savedEnv } from "./customer-auth.env";
import { accountsFixtures, PASSWORD } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const NEW_PASSWORD = "new-member-password-1";
const tokenOf = (link: string) => link.split("#token=")[1]!;

/** docs/features/customer-accounts/members-and-workspaces.md */
describe("Members and workspaces (integration)", () => {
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

  /** The token of the newest invite email to this address. */
  async function inviteToken(to: string) {
    const email = (await t.emails()).filter((e) => e.template === "invite" && e.to === to).at(-1);
    return tokenOf((email!.params as { link: string }).link);
  }

  const auditActions = async () => (await t.prisma.auditEvent.findMany({ orderBy: { occurredAt: "asc" } })).map((e) => e.action);

  describe("access", () => {
    it("someone outside the account gets not_found, a member on an admin route forbidden", async () => {
      const a = await account();
      const outsider = await account("owner-2@example.test", ["Test Business 9"]);
      const m = await member(a.accountId, [a.workspaces[0]!.id]);

      expect((await outsider.browser.get(`/v1/accounts/${a.accountId}/members`).expect(404)).body.errorCode).toBe("not_found");
      expect((await m.browser.get(`/v1/accounts/${a.accountId}/members`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await a.browser.get(`/v1/accounts/not-a-uuid/members`).expect(404)).body.errorCode).toBe("not_found");
      await (await newBrowser(t)).get(`/v1/accounts/${a.accountId}/members`).expect(401);
    });

    it("a member cannot reach a workspace they were not given, nor any of another account", async () => {
      const a = await account();
      const other = await account("owner-2@example.test", ["Test Business 9"]);
      const m = await member(a.accountId, [a.workspaces[0]!.id]);

      // Given, but renaming is for the owner and admins: forbidden. Not given, or another account's: not_found.
      expect((await m.browser.patch(`/v1/workspaces/${a.workspaces[0]!.id}`, { name: "X" }).expect(403)).body.errorCode).toBe("forbidden");
      expect((await m.browser.patch(`/v1/workspaces/${a.workspaces[1]!.id}`, { name: "X" }).expect(404)).body.errorCode).toBe("not_found");
      expect((await m.browser.patch(`/v1/workspaces/${other.workspaces[0]!.id}`, { name: "X" }).expect(404)).body.errorCode).toBe("not_found");

      const me = (await m.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.workspaces.map((w: { id: string }) => w.id)).toEqual([a.workspaces[0]!.id]);
      expect(me.accounts).toEqual([expect.objectContaining({ id: a.accountId, role: "member" })]);
    });

    it("the database refuses a second owner, and a second account for one owner", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      await expect(t.prisma.accountMember.update({ where: { id: m.memberId }, data: { role: "owner" } })).rejects.toThrow();
      await expect(account("owner-1@example.test", ["Test Business 9"])).rejects.toThrow();
    });
  });

  describe("invites", () => {
    it("the admin invites a new email: the invite is listed, the link emailed, the event audited", async () => {
      const a = await account();
      const res = await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: " New-1@Example.test ", workspaceIds: [a.workspaces[1]!.id] }).expect(201);
      expect(res.body.data).toMatchObject({ email: "new-1@example.test", invitedByName: "Test Owner", workspaces: [{ id: a.workspaces[1]!.id, name: "Test Business 2" }] });

      const [email] = (await t.emails()).filter((e) => e.template === "invite");
      expect(email).toMatchObject({ to: "new-1@example.test", locale: "en", params: { inviterName: "Test Owner", workspaces: "Test Business 2" } });
      expect((email!.params as { link: string }).link).toMatch(/^http:\/\/dashboard\.test\/invite#token=[\w-]{43}$/);
      expect((await t.prisma.invite.findFirstOrThrow()).tokenHash).not.toBe(await inviteToken("new-1@example.test"));

      const list = (await a.browser.get(`/v1/accounts/${a.accountId}/invites`).expect(200)).body.data;
      expect(list.map((i: { email: string }) => i.email)).toEqual(["new-1@example.test"]);
      expect(await auditActions()).toEqual(["invite.created"]);
    });

    it("with customer_invites off, invites answer invites_closed", async () => {
      const a = await account();
      await t.setFlag("customer_invites", false);
      const res = await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-1@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(403);
      expect(res.body.errorCode).toBe("invites_closed");
    });

    it("refuses a member's email, another account's workspace, and an empty list", async () => {
      const a = await account();
      const other = await account("owner-2@example.test", ["Test Business 9"]);
      await member(a.accountId, [a.workspaces[0]!.id]);
      const post = (body: object) => a.browser.post(`/v1/accounts/${a.accountId}/invites`, body);

      expect((await post({ email: "member-1@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(409)).body.errorCode).toBe("already_member");
      expect((await post({ email: "new-1@example.test", workspaceIds: [other.workspaces[0]!.id] }).expect(400)).body.details).toEqual([{ field: "workspaceIds", rule: "workspaceOfAccount" }]);
      expect((await post({ email: "new-1@example.test", workspaceIds: [] }).expect(400)).body.errorCode).toBe("validation_failed");
      expect(await t.prisma.invite.count()).toBe(0);
    });

    it("a new person previews, joins with a name and password, is signed in and opens only what they were given", async () => {
      const a = await account();
      await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-1@example.test", workspaceIds: [a.workspaces[1]!.id] }).expect(201);
      const token = await inviteToken("new-1@example.test");
      const guest = await newBrowser(t);

      const preview = (await guest.post("/v1/invites/preview", { token }).expect(200)).body.data;
      expect(preview).toEqual({ email: "new-1@example.test", invitedByName: "Test Owner", hasUser: false, workspaces: [{ id: a.workspaces[1]!.id, name: "Test Business 2" }] });

      expect((await guest.post("/v1/invites/accept", { token, name: "Test Member" }).expect(400)).body.details).toEqual([{ field: "password", rule: "isNotEmpty" }]);
      expect((await guest.post("/v1/invites/accept", { token, name: "Test Member", password: "short", locale: "ar" }).expect(400)).body.details).toEqual([{ field: "password", rule: "minLength" }]);

      const res = await guest.post("/v1/invites/accept", { token, name: "Test Member", password: NEW_PASSWORD, locale: "ar" }).expect(200);
      expect(res.body.data).toEqual({ workspaceId: a.workspaces[1]!.id });
      guest.keepCustomerSession(res);
      const me = (await guest.get("/v1/auth/me").expect(200)).body.data;
      expect(me.user).toMatchObject({ email: "new-1@example.test", name: "Test Member", locale: "ar" });
      expect(me.workspaces.map((w: { id: string }) => w.id)).toEqual([a.workspaces[1]!.id]);

      // Single use, and audited.
      expect((await guest.post("/v1/invites/accept", { token }).expect(400)).body.errorCode).toBe("token_invalid");
      expect(await auditActions()).toEqual(["invite.created", "member.joined"]);
      expect(await t.prisma.invite.count()).toBe(0);
    });

    it("an existing user joins with their password; a wrong one is refused and counted", async () => {
      const a = await account();
      await user("person-1@example.test");
      await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "person-1@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(201);
      const token = await inviteToken("person-1@example.test");
      const guest = await newBrowser(t);

      expect((await guest.post("/v1/invites/preview", { token }).expect(200)).body.data.hasUser).toBe(true);
      expect((await guest.post("/v1/invites/accept", { token, password: "wrong-password-12" }).expect(401)).body.errorCode).toBe("invalid_credentials");
      const res = await guest.post("/v1/invites/accept", { token, password: PASSWORD }).expect(200);
      guest.keepCustomerSession(res);
      expect((await guest.get("/v1/auth/me").expect(200)).body.data.accounts).toEqual([expect.objectContaining({ id: a.accountId, role: "member" })]);
    });

    it("someone who only joined another account starts their own, once: owner there, still a member here", async () => {
      const a = await account();
      await user("person-1@example.test");
      await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "person-1@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(201);
      const guest = await newBrowser(t);
      guest.keepCustomerSession(await guest.post("/v1/invites/accept", { token: await inviteToken("person-1@example.test"), password: PASSWORD }).expect(200));
      // A shared account is told apart by its owner's name.
      expect((await guest.get("/v1/auth/me").expect(200)).body.data.accounts).toEqual([expect.objectContaining({ role: "member", ownerName: "Test Owner" })]);

      await (await newBrowser(t)).post("/v1/me/account", { businessName: "Test Business 7" }).expect(401);
      await t.setFlag("customer_signup", false);
      expect((await guest.post("/v1/me/account", { businessName: "Test Business 7" }).expect(403)).body.errorCode).toBe("signup_closed");
      await t.setFlag("customer_signup", true);
      // From Egypt only, as sign-up; joining by invite above was not a sign-up.
      expect((await guest.post("/v1/me/account", { businessName: "Test Business 7" }).set("cf-ipcountry", "US").expect(403)).body.errorCode).toBe("signup_country_not_allowed");
      expect((await guest.post("/v1/me/account", { businessName: "   " }).expect(400)).body.errorCode).toBe("validation_failed");

      const started = (await guest.post("/v1/me/account", { businessName: " Test Business 7 " }).expect(201)).body.data;
      expect(await t.prisma.account.findUniqueOrThrow({ where: { id: started.accountId } })).toMatchObject({ activatedAt: expect.any(Date) });
      const me = (await guest.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts.map((acc: { role: string }) => acc.role).sort()).toEqual(["member", "owner"]);
      expect(me.workspaces).toContainEqual({ id: started.workspaceId, accountId: started.accountId, name: "Test Business 7", locked: false });
      expect(await t.prisma.auditEvent.count({ where: { action: "account.started", targetId: started.accountId } })).toBe(1);

      // One account per owner: a second is refused, as it is for someone who signed up.
      expect((await guest.post("/v1/me/account", { businessName: "Test Business 8" }).expect(409)).body.errorCode).toBe("account_already_owned");
      expect((await a.browser.post("/v1/me/account", { businessName: "Test Business 8" }).expect(409)).body.errorCode).toBe("account_already_owned");
      // What they own stays out of the other account's reach.
      await a.browser.get(`/v1/accounts/${started.accountId}/members`).expect(404);
    });

    it("signed in as the invited user joins in one step; signed in as anyone else is refused", async () => {
      const a = await account();
      const other = await account("owner-2@example.test", ["Test Business 9"]);
      await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "owner-2@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(201);
      const token = await inviteToken("owner-2@example.test");

      expect((await a.browser.post("/v1/invites/accept", { token }).expect(403)).body.errorCode).toBe("invite_for_other_user");
      const res = await other.browser.post("/v1/invites/accept", { token }).expect(200);
      expect(res.headers["set-cookie"]?.toString() ?? "").not.toContain("orvistra_customer_session=");
      const me = (await other.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts.map((acc: { role: string }) => acc.role).sort()).toEqual(["member", "owner"]);
    });

    it("resending replaces the link; revoking and expiry end it", async () => {
      const a = await account();
      const invite = (await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-1@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(201)).body.data;
      const first = await inviteToken("new-1@example.test");
      await a.browser.post(`/v1/accounts/${a.accountId}/invites/${invite.id}/resend`).expect(200);
      const second = await inviteToken("new-1@example.test");
      const guest = await newBrowser(t);
      expect((await guest.post("/v1/invites/preview", { token: first }).expect(400)).body.errorCode).toBe("token_invalid");
      await guest.post("/v1/invites/preview", { token: second }).expect(200);

      t.clock.advance(7 * 24 * 60 * 60 * 1000 + 1);
      expect((await guest.post("/v1/invites/preview", { token: second }).expect(400)).body.errorCode).toBe("token_invalid");
      // Sessions last 7 days at most, so the admin signs in again.
      expect((await a.browser.signInCustomer("owner-1@example.test")).status).toBe(204);
      expect((await a.browser.get(`/v1/accounts/${a.accountId}/invites`).expect(200)).body.data).toEqual([]);

      const again = (await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-2@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(201)).body.data;
      const third = await inviteToken("new-2@example.test");
      await a.browser.delete(`/v1/accounts/${a.accountId}/invites/${again.id}`).expect(204);
      expect((await guest.post("/v1/invites/preview", { token: third }).expect(400)).body.errorCode).toBe("token_invalid");
      expect(await auditActions()).toEqual(["invite.created", "invite.created", "invite.revoked"]);
    });

    it("sends at most 3 invite emails an hour to one address", async () => {
      const a = await account();
      const invite = (await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-1@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(201)).body.data;
      await a.browser.post(`/v1/accounts/${a.accountId}/invites/${invite.id}/resend`).expect(200);
      await a.browser.post(`/v1/accounts/${a.accountId}/invites/${invite.id}/resend`).expect(200);
      expect((await a.browser.post(`/v1/accounts/${a.accountId}/invites/${invite.id}/resend`).expect(429)).body.errorCode).toBe("rate_limited");
    });
  });

  describe("members", () => {
    it("lists the owner, then admins, with every workspace, then members with theirs", async () => {
      const a = await account();
      await member(a.accountId, [a.workspaces[1]!.id]);
      await member(a.accountId, [], "admin-1@example.test", "admin");
      const list = (await a.browser.get(`/v1/accounts/${a.accountId}/members`).expect(200)).body.data;
      expect(list.map((m: { role: string; workspaces: { name: string }[] }) => [m.role, m.workspaces.map((w) => w.name)])).toEqual([
        ["owner", ["Test Business 1", "Test Business 2"]],
        ["admin", ["Test Business 1", "Test Business 2"]],
        ["member", ["Test Business 2"]],
      ]);
    });

    it("changing access applies on the member's next request, and is audited", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      await a.browser.put(`/v1/accounts/${a.accountId}/members/${m.memberId}/workspaces`, { workspaceIds: [a.workspaces[1]!.id] }).expect(204);

      const me = (await m.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.workspaces.map((w: { id: string }) => w.id)).toEqual([a.workspaces[1]!.id]);
      const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "member.access_changed" } });
      expect(event).toMatchObject({ actorType: "user", actorId: a.owner.id, targetId: m.memberId, before: { workspaceIds: a.workspaces[0]!.id }, after: { workspaceIds: a.workspaces[1]!.id } });
      expect((await a.browser.put(`/v1/accounts/${a.accountId}/members/${a.ownerMember.id}/workspaces`, { workspaceIds: [a.workspaces[0]!.id] }).expect(403)).body.errorCode).toBe("forbidden");
    });

    it("a removed member loses the account at once and is told; their user stays", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      await a.browser.delete(`/v1/accounts/${a.accountId}/members/${m.memberId}`).expect(204);

      expect((await m.browser.post(`/v1/accounts/${a.accountId}/leave`).expect(404)).body.errorCode).toBe("not_found");
      expect((await m.browser.get("/v1/auth/me").expect(200)).body.data.workspaces).toEqual([]);
      expect((await t.emails()).filter((e) => e.template === "member_removed")).toEqual([
        expect.objectContaining({ to: "member-1@example.test", params: { name: "Test Member", workspaces: "Test Business 1" } }),
      ]);
      expect(await auditActions()).toEqual(["member.removed"]);
    });

    it("the owner cannot be removed or leave; admins and members can leave", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const ad = await member(a.accountId, [], "admin-1@example.test", "admin");
      expect((await a.browser.delete(`/v1/accounts/${a.accountId}/members/${a.ownerMember.id}`).expect(409)).body.errorCode).toBe("owner_cannot_leave");
      expect((await a.browser.post(`/v1/accounts/${a.accountId}/leave`).expect(409)).body.errorCode).toBe("owner_cannot_leave");
      await m.browser.post(`/v1/accounts/${a.accountId}/leave`).expect(204);
      await ad.browser.post(`/v1/accounts/${a.accountId}/leave`).expect(204);
      expect(await t.prisma.accountMember.count({ where: { accountId: a.accountId } })).toBe(1);
      expect(await auditActions()).toEqual(["member.left", "member.left"]);
    });
  });

  describe("roles", () => {
    it("the owner makes a member an admin: they open every workspace and manage members; emailed and audited", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      await a.browser.put(`/v1/accounts/${a.accountId}/members/${m.memberId}/role`, { role: "admin" }).expect(204);

      expect(await t.prisma.workspaceAccess.count({ where: { memberId: m.memberId } })).toBe(0);
      const me = (await m.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts).toEqual([expect.objectContaining({ id: a.accountId, role: "admin" })]);
      expect(me.workspaces).toHaveLength(2);
      await m.browser.get(`/v1/accounts/${a.accountId}/members`).expect(200);
      await m.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-1@example.test", workspaceIds: [a.workspaces[1]!.id] }).expect(201);
      await m.browser.patch(`/v1/workspaces/${a.workspaces[1]!.id}`, { name: "Test Business 3" }).expect(200);

      expect((await t.emails()).filter((e) => e.template === "role_changed")).toEqual([
        expect.objectContaining({ to: "member-1@example.test", params: { name: "Test Member", fromName: "Test Owner", role: "admin" } }),
      ]);
      const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "member.role_changed" } });
      expect(event).toMatchObject({ actorId: a.owner.id, targetId: m.memberId, before: { role: "member" }, after: { role: "admin" } });
    });

    it("an admin made a member keeps every workspace until it is changed", async () => {
      const a = await account();
      const ad = await member(a.accountId, [], "admin-1@example.test", "admin");
      await a.browser.put(`/v1/accounts/${a.accountId}/members/${ad.memberId}/role`, { role: "member" }).expect(204);
      const me = (await ad.browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.accounts).toEqual([expect.objectContaining({ role: "member" })]);
      expect(me.workspaces).toHaveLength(2);
      expect((await ad.browser.get(`/v1/accounts/${a.accountId}/members`).expect(403)).body.errorCode).toBe("forbidden");
    });

    it("an admin changes members only: not roles, other admins, the owner, deletion or export", async () => {
      const a = await account();
      const ad = await member(a.accountId, [], "admin-1@example.test", "admin");
      const ad2 = await member(a.accountId, [], "admin-2@example.test", "admin");
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const base = `/v1/accounts/${a.accountId}`;

      expect((await ad.browser.put(`${base}/members/${m.memberId}/role`, { role: "admin" }).expect(403)).body.errorCode).toBe("forbidden");
      expect((await ad.browser.delete(`${base}/members/${ad2.memberId}`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await ad.browser.delete(`${base}/members/${a.ownerMember.id}`).expect(409)).body.errorCode).toBe("owner_cannot_leave");
      expect((await ad.browser.put(`${base}/members/${ad2.memberId}/workspaces`, { workspaceIds: [a.workspaces[0]!.id] }).expect(403)).body.errorCode).toBe("forbidden");
      expect((await ad.browser.get(`${base}/deletion`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await ad.browser.post(`${base}/exports`).expect(403)).body.errorCode).toBe("forbidden");

      await ad.browser.put(`${base}/members/${m.memberId}/workspaces`, { workspaceIds: [a.workspaces[1]!.id] }).expect(204);
      await ad.browser.delete(`${base}/members/${m.memberId}`).expect(204);
      await a.browser.delete(`${base}/members/${ad2.memberId}`).expect(204);
    });

    it("nobody becomes or stops being the owner", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      const base = `/v1/accounts/${a.accountId}/members`;
      expect((await a.browser.put(`${base}/${a.ownerMember.id}/role`, { role: "member" }).expect(409)).body.errorCode).toBe("owner_cannot_leave");
      expect((await a.browser.put(`${base}/${m.memberId}/role`, { role: "owner" }).expect(400)).body.errorCode).toBe("validation_failed");
      expect(await auditActions()).toEqual([]);
    });
  });

  describe("workspaces", () => {
    it("the admin adds and renames workspaces; names are trimmed and never only spaces", async () => {
      const a = await account();
      const created = (await a.browser.post(`/v1/accounts/${a.accountId}/workspaces`, { name: "  Test Business 3 " }).expect(201)).body.data;
      expect(created).toMatchObject({ accountId: a.accountId, name: "Test Business 3" });
      await a.browser.patch(`/v1/workspaces/${created.id}`, { name: "Test Business 4" }).expect(200);
      expect((await a.browser.patch(`/v1/workspaces/${created.id}`, { name: "   " }).expect(400)).body.errorCode).toBe("validation_failed");

      const names = (await a.browser.get("/v1/auth/me").expect(200)).body.data.workspaces.map((w: { name: string }) => w.name);
      expect(names).toEqual(["Test Business 1", "Test Business 2", "Test Business 4"]);
      expect(await auditActions()).toEqual(["workspace.created", "workspace.renamed"]);
    });

    it("a member cannot add workspaces", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      expect((await m.browser.post(`/v1/accounts/${a.accountId}/workspaces`, { name: "Test Business 3" }).expect(403)).body.errorCode).toBe("forbidden");
    });

    it("deleting a workspace ends access to it at once, emails who had it, and drops invites that gave only it", async () => {
      const a = await account();
      const [kept, gone] = [a.workspaces[0]!, a.workspaces[1]!];
      const m = await member(a.accountId, [kept.id, gone.id]);
      await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-1@example.test", workspaceIds: [gone.id] }).expect(201);
      await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-2@example.test", workspaceIds: [kept.id, gone.id] }).expect(201);
      const onlyGone = await inviteToken("new-1@example.test");

      await a.browser.delete(`/v1/workspaces/${gone.id}`).expect(204);

      expect((await m.browser.get("/v1/auth/me").expect(200)).body.data.workspaces.map((w: { id: string }) => w.id)).toEqual([kept.id]);
      expect((await a.browser.patch(`/v1/workspaces/${gone.id}`, { name: "Test Business 3" }).expect(404)).body.errorCode).toBe("not_found");
      const invites = (await a.browser.get(`/v1/accounts/${a.accountId}/invites`).expect(200)).body.data;
      expect(invites.map((i: { email: string; workspaces: { id: string }[] }) => [i.email, i.workspaces.map((w) => w.id)])).toEqual([["new-2@example.test", [kept.id]]]);
      expect((await (await newBrowser(t)).post("/v1/invites/preview", { token: onlyGone }).expect(400)).body.errorCode).toBe("token_invalid");

      expect((await t.emails()).filter((e) => e.template === "workspace_deleted")).toEqual([
        expect.objectContaining({ to: "member-1@example.test", params: { name: "Test Member", workspace: "Test Business 2" } }),
      ]);
      const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "workspace.deleted" } });
      expect(event).toMatchObject({ actorType: "user", actorId: a.owner.id, targetId: gone.id, before: { accountId: a.accountId, invitesRemoved: 1 } });
    });

    it("keeps the last workspace, needs a recent password, and is not a member's", async () => {
      const a = await account();
      const m = await member(a.accountId, [a.workspaces[0]!.id]);
      expect((await m.browser.delete(`/v1/workspaces/${a.workspaces[0]!.id}`).expect(403)).body.errorCode).toBe("forbidden");

      await a.browser.delete(`/v1/workspaces/${a.workspaces[1]!.id}`).expect(204);
      expect((await a.browser.delete(`/v1/workspaces/${a.workspaces[0]!.id}`).expect(409)).body.errorCode).toBe("last_workspace");

      const b = await account("owner-2@example.test");
      t.clock.advance(10 * 60 * 1000 + 1);
      expect((await b.browser.delete(`/v1/workspaces/${b.workspaces[0]!.id}`).expect(403)).body.errorCode).toBe("reauth_required");
      expect(await t.prisma.workspace.count({ where: { accountId: b.accountId } })).toBe(2);
      expect(await auditActions()).toEqual(["workspace.deleted"]);
    });
  });

  it("logs ids only: no email, name, workspace name or token", async () => {
    const a = await account();
    await a.browser.post(`/v1/accounts/${a.accountId}/invites`, { email: "new-1@example.test", workspaceIds: [a.workspaces[0]!.id] }).expect(201);
    const token = await inviteToken("new-1@example.test");
    const guest = await newBrowser(t);
    await guest.post("/v1/invites/accept", { token, name: "Test Member", password: NEW_PASSWORD, locale: "en" }).expect(200);
    await a.browser.delete(`/v1/workspaces/${a.workspaces[0]!.id}`).expect(204);

    const all = logs.join("\n");
    expect(all).toContain("accounts.invite_accepted");
    expect(all).toContain("accounts.workspace_deleted");
    for (const secret of ["new-1@example.test", "owner-1@example.test", "Test Member", "Test Business 1", token, NEW_PASSWORD]) expect(all).not.toContain(secret);
  });
});
