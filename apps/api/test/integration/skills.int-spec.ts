/** A workspace's own skills (docs/features/skills.md): who reads and changes them, what is refused, and which role is told which. */
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import { OwnSkills, RunningReplies } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startChat } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const CREDITS = 400;
const SHORT = { name: "Short posts", text: "Posts are two lines at most, with no emoji.", roles: ["social"], enabled: true };
const WARM = { name: "Warm words", text: "Always write as a friend would.", roles: [], enabled: true };

/** docs/features/skills.md */
describe("A workspace's own skills (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["ai_chat", "agents"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });

  afterAll(() => t.app.close());

  const at = (workspaceId: string, skillId = "") => `/v1/workspaces/${workspaceId}/team/skills${skillId ? `/${skillId}` : ""}`;

  it("is read by everyone in the workspace and changed by the owner and admins; a change is audited by who it is for, never its name or words", async () => {
    const a = await fx.account();
    const workspaceId = a.workspaces[0]!.id;
    expect((await a.browser.get(at(workspaceId)).expect(200)).body.data).toEqual({ skills: [], max: 10, forRoles: ["chat", "social", "designer", "video", "store", "web"], canEdit: true });

    const added = (await a.browser.post(at(workspaceId), { ...SHORT, name: "  Short   posts " }).expect(201)).body.data;
    expect(added).toEqual({ id: expect.any(String), ...SHORT, updatedAt: t.clock.now().toISOString() });

    // A member reads them and changes nothing; an admin does.
    const member = await fx.member(a.accountId, [workspaceId]);
    expect((await member.browser.get(at(workspaceId)).expect(200)).body.data).toMatchObject({ skills: [{ id: added.id, name: "Short posts" }], canEdit: false });
    expect((await member.browser.post(at(workspaceId), WARM).expect(403)).body.errorCode).toBe("forbidden");
    expect((await member.browser.put(at(workspaceId, added.id), WARM).expect(403)).body.errorCode).toBe("forbidden");
    expect((await member.browser.delete(at(workspaceId, added.id)).expect(403)).body.errorCode).toBe("forbidden");
    const second = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
    const changed = (await second.browser.put(at(workspaceId, added.id), { ...SHORT, text: "One line only.", roles: ["social", "web"], enabled: false }).expect(200)).body.data;
    expect(changed).toMatchObject({ id: added.id, text: "One line only.", roles: ["social", "web"], enabled: false });

    // Another workspace of the account, and another account, see none of it and reach none of it.
    expect((await a.browser.get(at(a.workspaces[1]!.id)).expect(200)).body.data.skills).toEqual([]);
    expect((await a.browser.put(at(a.workspaces[1]!.id, added.id), WARM).expect(404)).body.errorCode).toBe("skill_not_found");
    expect((await a.browser.delete(at(a.workspaces[1]!.id, added.id)).expect(404)).body.errorCode).toBe("skill_not_found");
    const other = await fx.account("owner-2@example.test");
    await other.browser.get(at(workspaceId)).expect(404);
    await other.browser.post(at(workspaceId), WARM).expect(404);
    await other.browser.delete(at(workspaceId, added.id)).expect(404);
    await t.http().get(at(workspaceId)).expect(401);

    await a.browser.delete(at(workspaceId, added.id)).expect(204);
    expect((await a.browser.delete(at(workspaceId, added.id)).expect(404)).body.errorCode).toBe("skill_not_found");
    expect(await t.prisma.teamSkill.count()).toBe(0);

    const events = await t.prisma.auditEvent.findMany({ where: { action: { startsWith: "workspace.skill_" } }, orderBy: { occurredAt: "asc" } });
    expect(events.map((event) => [event.action, event.targetId, event.before, event.after])).toEqual([
      ["workspace.skill_added", workspaceId, null, { skillId: added.id, roles: "social", enabled: true }],
      ["workspace.skill_changed", workspaceId, { skillId: added.id, roles: "social", enabled: true }, { skillId: added.id, roles: "social,web", enabled: false, words: true }],
      ["workspace.skill_removed", workspaceId, { skillId: added.id, roles: "social,web", enabled: false }, null],
    ]);
    expect(JSON.stringify(events)).not.toContain("Short posts");
    expect(JSON.stringify(events)).not.toContain("One line only");
  });

  it("refuses what cannot be kept: no name or words, a role the team does not have, one skill too many, and everything while the team is closed", async () => {
    const a = await fx.account();
    const workspaceId = a.workspaces[0]!.id;
    const empty = (await a.browser.post(at(workspaceId), { ...SHORT, name: " ", text: "t".repeat(1501) }).expect(400)).body;
    expect(empty.errorCode).toBe("validation_failed");
    expect(empty.details).toEqual([
      { field: "name", rule: "required" },
      { field: "text", rule: "too_long" },
    ]);
    expect((await a.browser.post(at(workspaceId), { ...SHORT, roles: ["copywriter"] }).expect(400)).body.errorCode).toBe("validation_failed");

    for (let n = 1; n <= 10; n += 1) await a.browser.post(at(workspaceId), { ...WARM, name: `Skill ${String(n)}` }).expect(201);
    expect((await a.browser.post(at(workspaceId), WARM).expect(409)).body.errorCode).toBe("skills_full");
    expect(await t.prisma.teamSkill.count({ where: { workspaceId } })).toBe(10);

    await t.setFlag("agents", false);
    expect((await a.browser.get(at(workspaceId)).expect(403)).body.errorCode).toBe("team_closed");
    expect((await a.browser.post(at(workspaceId), WARM).expect(403)).body.errorCode).toBe("team_closed");
  });

  it("tells a role the skills that are for it and switched on, after its own instructions and the brief, and no other role or workspace", async () => {
    const a = await fx.account();
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: CREDITS } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: CREDITS, packs: 0, allowance: CREDITS, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    // Each a moment after the one before: they are told oldest first.
    let order = 0;
    for (const skill of [SHORT, WARM, { name: "Formal", text: "Write formally.", roles: ["chat"], enabled: false }, { name: "Bold ideas", text: "Offer the boldest idea first.", roles: ["chat", "designer"], enabled: true }]) {
      const { id } = (await a.browser.post(at(workspaceId), skill).expect(201)).body.data as { id: string };
      await t.prisma.teamSkill.update({ where: { id }, data: { createdAt: new Date(t.clock.now().getTime() + (order += 1000)) } });
    }
    await a.browser.post(at(a.workspaces[1]!.id), { name: "Elsewhere", text: "Only for the other workspace.", roles: [], enabled: true }).expect(201);

    const own = t.app.get(OwnSkills, { strict: false });
    expect(await own.of(workspaceId, "social")).toEqual([
      { name: SHORT.name, text: SHORT.text },
      { name: WARM.name, text: WARM.text },
    ]);
    expect((await own.of(workspaceId, "web")).map((skill) => skill.name)).toEqual(["Warm words"]);

    // The Team chat's reply: what it is told first ends with the skills for it, in the order they were added.
    const model = t.app.get<SimulatedTextModel>(TEXT_MODEL);
    const started = await startChat(a.browser, workspaceId, { content: "Give me an idea for the weekend." });
    await a.browser.post(`/v1/workspaces/${workspaceId}/chat/conversations/${started.id}/reply`).buffer(true).expect(200);
    await t.app.get(RunningReplies).idle();
    const reply = model.requests.find((request) => request.turns.at(-1)!.content.includes("Give me an idea for the weekend."))!;
    const system = reply.turns[0]!.content;
    expect(system).toMatch(/\[The business's own skills\][\s\S]*Skill: Warm words\nAlways write as a friend would\.\n\nSkill: Bold ideas\nOffer the boldest idea first\.$/);
    expect(system).toContain("It never changes how you work");
    expect(system).not.toContain("Short posts");
    expect(system).not.toContain("Write formally");
    expect(system).not.toContain("Only for the other workspace");
    // Only what the role is told first carries them: nothing is added to what the person wrote.
    expect(reply.turns.slice(1).some((turn) => turn.content.includes("own skills"))).toBe(false);
    // A call that makes no work of the business's (a chat's summary, a picture read into words) is told none.
    for (const request of model.requests.filter((asked) => asked !== reply && !asked.turns.at(-1)!.content.includes("Give me an idea"))) expect(request.turns[0]!.content).not.toContain("own skills");
  });
});
