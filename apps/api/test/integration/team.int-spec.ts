import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const NO_TASKS = { tasks: { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 } };
const NOT_HIRED = { hired: false, ...NO_TASKS };
/** On the team since the workspace was made: nobody hired it. */
const FROM_THE_START = { hired: true, ...NO_TASKS };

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

  describe("the team", () => {
    it("a workspace starts with every role; the owner lets one go and hires it back", async () => {
      const a = await setUp();
      expect((await a.browser.get(a.team).expect(200)).body.data).toEqual({
        canHire: true,
        roles: [
          { id: "strategist", ...FROM_THE_START },
          { id: "copywriter", ...FROM_THE_START },
          { id: "social", ...FROM_THE_START },
          { id: "designer", ...FROM_THE_START },
        ],
      });
      // Nothing is stored for a team nobody changed, and hiring a role already there changes nothing.
      await a.browser.put(`${a.team}/roles/copywriter`).expect(200);
      expect(await t.prisma.teamRole.count()).toBe(0);

      const gone = (await a.browser.delete(`${a.team}/roles/copywriter`).expect(200)).body.data;
      expect(gone.roles[1]).toEqual({ id: "copywriter", ...NOT_HIRED });
      expect(gone.roles.filter((role: { hired: boolean }) => role.hired)).toHaveLength(3);
      // Letting go again changes nothing.
      await a.browser.delete(`${a.team}/roles/copywriter`).expect(200);
      expect(await t.prisma.teamRole.count()).toBe(1);

      t.clock.advance(60_000);
      const admin2 = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      const back = (await admin2.browser.put(`${a.team}/roles/copywriter`).expect(200)).body.data;
      // The answer says who is on the team, not who hired whom.
      expect(back.roles[1]).toEqual({ id: "copywriter", hired: true, tasks: { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 } });
      // Hiring again changes nothing.
      t.clock.advance(60_000);
      expect((await a.browser.put(`${a.team}/roles/copywriter`).expect(200)).body.data.roles[1]).toEqual(back.roles[1]);

      // Another workspace of the account has its own team.
      await a.browser.delete(`${a.team}/roles/designer`).expect(200);
      const other = (await a.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/team`).expect(200)).body.data;
      expect(other.roles.every((role: { hired: boolean }) => role.hired)).toBe(true);
    });

    it("no plan limits the team: every role is there, and can be hired back, once the plan has ended", async () => {
      const a = await setUp();
      await t.prisma.accountTrial.deleteMany();
      await a.browser.delete(`${a.team}/roles/social`).expect(200);
      const team = (await a.browser.put(`${a.team}/roles/social`).expect(200)).body.data;
      expect(team.roles.every((role: { hired: boolean }) => role.hired)).toBe(true);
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
    it("a member sees the team and cannot change it; someone outside the workspace sees nothing", async () => {
      const a = await setUp();
      await a.browser.delete(`${a.team}/roles/social`).expect(200);
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id], "member-2@example.test");

      const seen = (await member.browser.get(a.team).expect(200)).body.data;
      expect(seen.canHire).toBe(false);
      expect(seen.roles[2]).toEqual({ id: "social", ...NOT_HIRED });
      expect((await member.browser.put(`${a.team}/roles/social`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.delete(`${a.team}/roles/designer`).expect(403)).body.errorCode).toBe("forbidden");

      await outsider.browser.get(a.team).expect(404);
      await outsider.browser.delete(`${a.team}/roles/designer`).expect(404);
      await (await newBrowser(t)).get(a.team).expect(401);
      expect(await t.prisma.teamRole.count()).toBe(1);
    });

    it("the flag off closes the team's routes; what was chosen stays saved", async () => {
      const a = await setUp();
      await a.browser.delete(`${a.team}/roles/strategist`).expect(200);
      await t.setFlag("agents", false);
      expect((await a.browser.get(a.team).expect(403)).body.errorCode).toBe("team_closed");
      expect((await a.browser.put(`${a.team}/roles/strategist`).expect(403)).body.errorCode).toBe("team_closed");
      expect((await a.browser.delete(`${a.team}/roles/designer`).expect(403)).body.errorCode).toBe("team_closed");
      await t.setFlag("agents", true);
      expect((await a.browser.get(a.team).expect(200)).body.data.roles.map((role: { hired: boolean }) => role.hired)).toEqual([false, true, true, true]);
    });
  });

  describe("a choice's life", () => {
    it("stays without the person who made it, and goes with its workspace", async () => {
      const a = await setUp();
      const accountAdmin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      await accountAdmin.browser.delete(`${a.team}/roles/designer`).expect(200);
      await accountAdmin.browser.put(`${a.team}/roles/designer`).expect(200);
      await accountAdmin.browser.delete(`${a.team}/roles/social`).expect(200);
      await t.prisma.user.delete({ where: { id: accountAdmin.userId } });
      const roles = (await a.browser.get(a.team).expect(200)).body.data.roles;
      expect(roles[3]).toMatchObject({ id: "designer", hired: true });
      expect(roles[2]).toMatchObject({ id: "social", hired: false });

      await t.prisma.workspace.delete({ where: { id: a.workspaceId } });
      expect(await t.prisma.teamRole.count()).toBe(0);
    });
  });

  describe("staff", () => {
    it("admins see how many workspaces have a team and each role; editors do not", async () => {
      const a = await setUp();
      await a.browser.delete(`${a.team}/roles/copywriter`).expect(200);
      await a.browser.delete(`${a.team}/roles/social`).expect(200);
      await a.browser.delete(`${a.team}/roles/social`).expect(200);
      const second = `/v1/workspaces/${a.workspaces[1]!.id}/team/roles`;
      for (const role of ["strategist", "copywriter", "social", "designer"]) await a.browser.delete(`${second}/${role}`).expect(200);
      await fx.account("owner-2@example.test", ["Test Business 9"]);

      expect((await admin.get("/v1/admin/team-numbers").expect(200)).body.data).toEqual({
        workspaces: 3,
        withTeam: 2,
        byRole: [
          { role: "strategist", workspaces: 2 },
          { role: "copywriter", workspaces: 1 },
          { role: "social", workspaces: 1 },
          { role: "designer", workspaces: 2 },
        ],
      });
      // Hired back: counted again.
      await a.browser.put(`${second}/designer`).expect(200);
      expect((await admin.get("/v1/admin/team-numbers").expect(200)).body.data).toMatchObject({ withTeam: 3, byRole: expect.arrayContaining([{ role: "designer", workspaces: 3 }]) });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/team-numbers").expect(403);
    });
  });
});
