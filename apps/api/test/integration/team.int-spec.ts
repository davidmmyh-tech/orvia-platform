import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const NOT_HIRED = { hired: false, hiredAt: null, hiredByName: null };

/** docs/features/team-roles.md */
describe("Team roles (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    await t.setFlag("agents", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });

  afterAll(() => t.app.close());

  async function setUp() {
    const a = await fx.account();
    const workspaceId = a.workspaces[0]!.id;
    return { ...a, workspaceId, team: `/v1/workspaces/${workspaceId}/team` };
  }

  describe("hiring", () => {
    it("a workspace starts with no role hired; the owner hires and lets go, one role at a time", async () => {
      const a = await setUp();
      expect((await a.browser.get(a.team).expect(200)).body.data).toEqual({
        canHire: true,
        roles: [
          { id: "strategist", ...NOT_HIRED },
          { id: "copywriter", ...NOT_HIRED },
          { id: "social", ...NOT_HIRED },
          { id: "designer", ...NOT_HIRED },
        ],
      });

      const hired = (await a.browser.put(`${a.team}/roles/copywriter`).expect(200)).body.data;
      expect(hired.roles[1]).toEqual({ id: "copywriter", hired: true, hiredAt: t.clock.now().toISOString(), hiredByName: "Test Owner" });
      expect(hired.roles.filter((role: { hired: boolean }) => role.hired)).toHaveLength(1);

      // Hiring again changes nothing: who hired it, and when, stay.
      t.clock.advance(60_000);
      const admin2 = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      const again = (await admin2.browser.put(`${a.team}/roles/copywriter`).expect(200)).body.data;
      expect(again.roles[1]).toEqual(hired.roles[1]);
      expect(await t.prisma.teamRole.count()).toBe(1);

      await admin2.browser.put(`${a.team}/roles/designer`).expect(200);
      const gone = (await a.browser.delete(`${a.team}/roles/copywriter`).expect(200)).body.data;
      expect(gone.roles.map((role: { id: string; hired: boolean }) => [role.id, role.hired])).toEqual([["strategist", false], ["copywriter", false], ["social", false], ["designer", true]]);
      // Letting go a role not hired changes nothing.
      await a.browser.delete(`${a.team}/roles/copywriter`).expect(200);

      // Another workspace of the account has its own team.
      const other = (await a.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/team`).expect(200)).body.data;
      expect(other.roles.every((role: { hired: boolean }) => !role.hired)).toBe(true);
    });

    it("no plan limits hiring: every role can be hired, also once the plan has ended", async () => {
      const a = await setUp();
      await t.prisma.accountTrial.deleteMany();
      for (const role of ["strategist", "copywriter", "social", "designer"]) await a.browser.put(`${a.team}/roles/${role}`).expect(200);
      expect(await t.prisma.teamRole.count({ where: { workspaceId: a.workspaceId } })).toBe(4);
    });

    it("refuses a role that does not exist", async () => {
      const a = await setUp();
      for (const role of ["analyst", "web-builder", "nobody"]) {
        expect((await a.browser.put(`${a.team}/roles/${role}`).expect(404)).body.errorCode).toBe("not_found");
        expect((await a.browser.delete(`${a.team}/roles/${role}`).expect(404)).body.errorCode).toBe("not_found");
      }
      expect(await t.prisma.teamRole.count()).toBe(0);
    });
  });

  describe("who may", () => {
    it("a member sees the team and cannot hire; someone outside the workspace sees nothing", async () => {
      const a = await setUp();
      await a.browser.put(`${a.team}/roles/social`).expect(200);
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id], "member-2@example.test");

      const seen = (await member.browser.get(a.team).expect(200)).body.data;
      expect(seen.canHire).toBe(false);
      expect(seen.roles[2]).toMatchObject({ id: "social", hired: true, hiredByName: "Test Owner" });
      expect((await member.browser.put(`${a.team}/roles/designer`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.delete(`${a.team}/roles/social`).expect(403)).body.errorCode).toBe("forbidden");

      await outsider.browser.get(a.team).expect(404);
      await outsider.browser.put(`${a.team}/roles/designer`).expect(404);
      await (await newBrowser(t)).get(a.team).expect(401);
      expect(await t.prisma.teamRole.count()).toBe(1);
    });

    it("the flag off closes the team's routes; hired roles stay saved", async () => {
      const a = await setUp();
      await a.browser.put(`${a.team}/roles/strategist`).expect(200);
      await t.setFlag("agents", false);
      expect((await a.browser.get(a.team).expect(403)).body.errorCode).toBe("team_closed");
      expect((await a.browser.put(`${a.team}/roles/designer`).expect(403)).body.errorCode).toBe("team_closed");
      expect((await a.browser.delete(`${a.team}/roles/strategist`).expect(403)).body.errorCode).toBe("team_closed");
      await t.setFlag("agents", true);
      expect((await a.browser.get(a.team).expect(200)).body.data.roles[0]).toMatchObject({ id: "strategist", hired: true });
    });
  });

  describe("a hired role's life", () => {
    it("stays hired without the person who hired it, and goes with its workspace", async () => {
      const a = await setUp();
      const accountAdmin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      await accountAdmin.browser.put(`${a.team}/roles/designer`).expect(200);
      await t.prisma.user.delete({ where: { id: accountAdmin.userId } });
      expect((await a.browser.get(a.team).expect(200)).body.data.roles[3]).toMatchObject({ id: "designer", hired: true, hiredByName: null });

      await t.prisma.workspace.delete({ where: { id: a.workspaceId } });
      expect(await t.prisma.teamRole.count()).toBe(0);
    });
  });

  describe("staff", () => {
    it("admins see how many workspaces hired a team and each role; editors do not", async () => {
      const a = await setUp();
      await a.browser.put(`${a.team}/roles/strategist`).expect(200);
      await a.browser.put(`${a.team}/roles/designer`).expect(200);
      await a.browser.put(`/v1/workspaces/${a.workspaces[1]!.id}/team/roles/designer`).expect(200);
      await fx.account("owner-2@example.test", ["Test Business 9"]);

      expect((await admin.get("/v1/admin/team-numbers").expect(200)).body.data).toEqual({
        workspaces: 3,
        withTeam: 2,
        byRole: [
          { role: "strategist", workspaces: 1 },
          { role: "copywriter", workspaces: 0 },
          { role: "social", workspaces: 0 },
          { role: "designer", workspaces: 2 },
        ],
      });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/team-numbers").expect(403);
    });
  });
});
