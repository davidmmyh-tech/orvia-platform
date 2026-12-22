import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const NO_TASKS = { tasks: { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 } };

/** docs/features/team-roles.md */
describe("Team roles (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    await t.setFlag("agents", true);
  });

  afterAll(() => t.app.close());

  async function setUp() {
    const a = await fx.account();
    const workspaceId = a.workspaces[0]!.id;
    return { ...a, workspaceId, team: `/v1/workspaces/${workspaceId}/team` };
  }

  it("every workspace has every role, with or without a plan, and nobody can change that; the Team lead is not on the team page", async () => {
    const a = await setUp();
    // Each role says what it can do: the apps offer only that (team-roles.md, The registry).
    // The Team lead leads the chat and is not listed (plan 15).
    const can: Record<string, string[]> = { copywriter: ["plan_tasks", "talk"], social: ["plan_tasks", "talk"], designer: ["plan_tasks", "talk"], product: ["direct_work", "talk"], store: ["draft_product", "talk"], web: ["draft_site", "plan_tasks", "talk"] };
    const everyone = { roles: Object.keys(can).map((id) => ({ id, team: "marketing", abilities: can[id], autoApprove: id === "product" ? null : false, ...NO_TASKS })) };
    expect((await a.browser.get(a.team).expect(200)).body.data).toEqual(everyone);
    // Letting go and hiring back are gone.
    await a.browser.delete(`${a.team}/roles/copywriter`).expect(404);
    await a.browser.put(`${a.team}/roles/copywriter`).expect(404);
    await fx.endPlan();
    expect((await a.browser.get(a.team).expect(200)).body.data).toEqual(everyone);
  });

  it("a member sees the team; someone outside the workspace sees nothing", async () => {
    const a = await setUp();
    const member = await fx.member(a.accountId, [a.workspaceId]);
    const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id], "member-2@example.test");
    expect((await member.browser.get(a.team).expect(200)).body.data.roles).toHaveLength(6);
    await outsider.browser.get(a.team).expect(404);
    await (await newBrowser(t)).get(a.team).expect(401);
  });

  it("the flag off closes the team's routes", async () => {
    const a = await setUp();
    await t.setFlag("agents", false);
    expect((await a.browser.get(a.team).expect(403)).body.errorCode).toBe("team_closed");
    await t.setFlag("agents", true);
    await a.browser.get(a.team).expect(200);
  });
});
