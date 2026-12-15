import { type SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** The simulated model costs a micro-dollar a token both ways; one credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };

const TASKS = [
  { role: "copywriter", what: "A landing page for the gift sets", products: ["Classic tote", "Nothing we sell"], waitsFor: null },
  { role: "designer", what: "A banner for the page", products: [], waitsFor: 1 },
  { role: "social", what: "Three posts announcing it", waitsFor: null },
];
/** The simulated model repeats the request, so a working summary that is a plan in JSON comes back as the Strategist's answer. */
const planOf = (tasks: unknown) => JSON.stringify({ tasks });
const NONE = { status: "none", tasks: [], credits: 0, askedByName: null, approvedAt: null, approvedByName: null };

/** docs/features/plan-and-tasks.md */
describe("A campaign's plan (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    await t.setFlag("ai_chat", true);
    await t.setFlag("agents", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    const admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });

  afterAll(() => t.app.close());

  /** A prepared workspace with 100 credits, the whole team (or only `roles`), and a campaign whose summary is `answer`. */
  async function setUp(answer: string = planOf(TASKS), roles: string[] = ["strategist", "copywriter", "social", "designer"]) {
    const a = await fx.account();
    await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 100 } } } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: 100, packs: 0, allowance: 100, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    // Every workspace starts with the whole team: the others are let go.
    for (const role of ["strategist", "copywriter", "social", "designer"].filter((each) => !roles.includes(each))) await a.browser.delete(`/v1/workspaces/${workspaceId}/team/roles/${role}`).expect(200);
    const { campaignId } = await startCampaign(a.browser, workspaceId, "Winter launch, push the gift sets");
    const campaign = `/v1/workspaces/${workspaceId}/campaigns/${campaignId}`;
    if (answer) await a.browser.put(`${campaign}/summary`, { summary: answer }).expect(200);
    return { ...a, workspaceId, campaignId, campaign, plan: `${campaign}/plan` };
  }
  const state = async (browser: Browser, campaign: string) => (await browser.get(campaign).expect(200)).body.data.state as string;
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;

  describe("asking the Strategist", () => {
    it("writes a draft plan from the brief and the campaign, for the hired roles; nothing runs", async () => {
      const a = await setUp();
      expect((await a.browser.get(a.plan).expect(200)).body.data).toEqual({ ...NONE, planning: "open" });

      const plan = (await a.browser.post(a.plan).expect(200)).body.data;
      const [page, banner, posts] = plan.tasks;
      const tote = await t.prisma.briefProduct.findFirstOrThrow();
      expect(plan).toEqual({
        status: "draft",
        planning: "open",
        tasks: [
          { id: expect.any(String), role: "copywriter", what: "A landing page for the gift sets", products: [{ id: tote.id, name: "Classic tote" }], waitsForId: null, status: null, error: null, credits: 0 },
          { id: expect.any(String), role: "designer", what: "A banner for the page", products: [], waitsForId: page.id, status: null, error: null, credits: 0 },
          { id: expect.any(String), role: "social", what: "Three posts announcing it", products: [], waitsForId: null, status: null, error: null, credits: 0 },
        ],
        credits: expect.any(Number),
        askedByName: "Test Owner",
        approvedAt: null,
        approvedByName: null,
      });
      expect(new Set([page.id, banner.id, posts.id]).size).toBe(3);
      expect(plan.credits).toBeGreaterThan(0);
      expect(await t.prisma.campaignTask.count()).toBe(0);
      expect(await state(a.browser, a.campaign)).toBe("draft");

      // One AI action, charged to the account and counted on the campaign.
      expect(await t.prisma.aiCall.findMany({ select: { action: true, status: true, workspaceId: true } })).toEqual([{ action: "team.plan", status: "complete", workspaceId: a.workspaceId }]);
      expect(await balance(a.accountId)).toBe(100 - plan.credits);
      expect((await a.browser.get(a.campaign).expect(200)).body.data.creditsUsed).toBe(plan.credits);

      // The Strategist read the brief first, then the campaign, the roles it may use and the products.
      const [request] = (t.app.get(TEXT_MODEL) as SimulatedTextModel).requests.slice(-1);
      expect(request!.turns[0]!.content).toMatch(/^You are the Strategist[\s\S]*BRAND BRIEF\nBrand name: /);
      expect(request!.turns[1]!.content).toMatch(/^\[Campaign goal\]\nWinter launch, push the gift sets\n\n\[Summary of the conversation so far\][\s\S]*\[Roles you may give work to\]\ncopywriter, social, designer\n\n\[Products\]\nClassic tote$/);
      expect(request!.maxOutputTokens).toBe(1_500);
    });

    it("reads the chat's latest messages, and gives work only to the roles hired", async () => {
      const a = await setUp(planOf([TASKS[0]]), ["strategist", "copywriter"]);
      const { conversationId } = (await a.browser.get(a.campaign).expect(200)).body.data;
      await a.browser.post(`/v1/workspaces/${a.workspaceId}/chat/conversations/${conversationId}/messages`, { content: "Keep it warm and short" }).expect(201);
      expect((await a.browser.post(a.plan).expect(200)).body.data.tasks).toMatchObject([{ role: "copywriter" }]);
      const turn = (t.app.get(TEXT_MODEL) as SimulatedTextModel).requests.at(-1)!.turns[1]!.content;
      expect(turn).toContain("[Latest messages]\nBusiness: Keep it warm and short\n\n[Roles you may give work to]\ncopywriter\n\n");
    });

    it("asks once more when the answer is not a plan, then gives up; both are charged and nothing is saved", async () => {
      // A task for a role that is not hired is not a valid plan.
      const a = await setUp(planOf(TASKS), ["strategist", "copywriter"]);
      expect((await a.browser.post(a.plan).expect(422)).body.errorCode).toBe("plan_failed");
      expect(await t.prisma.aiCall.count({ where: { action: "team.plan" } })).toBe(2);
      expect(await t.prisma.campaignPlan.count()).toBe(0);
      const used = 100 - (await balance(a.accountId));
      expect(used).toBeGreaterThan(0);
      expect((await a.browser.get(a.campaign).expect(200)).body.data.creditsUsed).toBe(used);
      expect((await a.browser.get(a.plan).expect(200)).body.data.status).toBe("none");
    });

    it("asking again replaces a draft plan", async () => {
      const a = await setUp();
      const first = (await a.browser.post(a.plan).expect(200)).body.data;
      await a.browser.put(`${a.campaign}/summary`, { summary: planOf([TASKS[2]]) }).expect(200);
      const second = (await a.browser.post(a.plan).expect(200)).body.data;
      expect(second.tasks).toMatchObject([{ role: "social", what: "Three posts announcing it" }]);
      expect(second.tasks[0].id).not.toBe(first.tasks[2].id);
      expect(await t.prisma.campaignPlan.count()).toBe(1);
    });

    it("is refused before anything is sent without the team, the brief, credits or an open flag", async () => {
      // The Strategist alone, or makers without the Strategist, cannot plan.
      const a = await setUp(planOf(TASKS), []);
      const role = (id: string) => `/v1/workspaces/${a.workspaceId}/team/roles/${id}`;
      for (const hire of [[], ["strategist"], ["copywriter", "designer"]]) {
        await t.prisma.teamRole.updateMany({ data: { hired: false } });
        for (const id of hire) await a.browser.put(role(id)).expect(200);
        expect((await a.browser.get(a.plan).expect(200)).body.data).toEqual({ ...NONE, planning: "needs_team" });
        expect((await a.browser.post(a.plan).expect(409)).body.errorCode).toBe("plan_needs_team");
      }
      await a.browser.put(role("strategist")).expect(200);
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 0 } });
      expect((await a.browser.post(a.plan).expect(403)).body.errorCode).toBe("credits_exhausted");
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 100 } });
      const product = await t.prisma.briefProduct.findFirstOrThrow();
      await a.browser.delete(`/v1/workspaces/${a.workspaceId}/brief/products/${product.id}`).expect(204);
      expect((await a.browser.post(a.plan).expect(409)).body.errorCode).toBe("brief_incomplete");

      await t.setFlag("agents", false);
      for (const call of [a.browser.get(a.plan), a.browser.post(a.plan), a.browser.post(`${a.plan}/approve`)]) expect((await call.expect(403)).body.errorCode).toBe("team_closed");
      expect(await t.prisma.aiCall.count()).toBe(0);
    });
  });

  describe("editing a draft", () => {
    it("changes what a task asks for and removes tasks; the last one removed removes the plan", async () => {
      const a = await setUp();
      const [page, banner, posts] = (await a.browser.post(a.plan).expect(200)).body.data.tasks;

      const edited = (await a.browser.put(`${a.plan}/tasks/${banner.id}`, { what: "  A wide banner   for the page " }).expect(200)).body.data;
      expect(edited.tasks.map((task: { what: string }) => task.what)).toEqual(["A landing page for the gift sets", "A wide banner for the page", "Three posts announcing it"]);
      expect((await a.browser.put(`${a.plan}/tasks/${banner.id}`, { what: " " }).expect(400)).body.details).toEqual([{ field: "what", rule: "minLength" }]);
      expect((await a.browser.put(`${a.plan}/tasks/${banner.id}`, { what: "x".repeat(301) }).expect(400)).body.details).toEqual([{ field: "what", rule: "maxLength" }]);

      // Removing the task another waits for frees that one.
      const removed = (await a.browser.delete(`${a.plan}/tasks/${page.id}`).expect(200)).body.data;
      expect(removed.tasks).toMatchObject([{ id: banner.id, waitsForId: null }, { id: posts.id }]);
      await a.browser.delete(`${a.plan}/tasks/${page.id}`).expect(404);
      await a.browser.put(`${a.plan}/tasks/${page.id}`, { what: "Gone" }).expect(404);

      await a.browser.delete(`${a.plan}/tasks/${banner.id}`).expect(200);
      expect((await a.browser.delete(`${a.plan}/tasks/${posts.id}`).expect(200)).body.data.status).toBe("none");
      expect(await t.prisma.campaignPlan.count()).toBe(0);
    });
  });

  describe("approving", () => {
    it("makes a task of each line, queued or waiting, and the campaign is being prepared; the plan is then final", async () => {
      const a = await setUp();
      const draft = (await a.browser.post(a.plan).expect(200)).body.data;
      const member = await fx.member(a.accountId, [a.workspaceId]);
      t.clock.advance(60_000);

      const approved = (await member.browser.post(`${a.plan}/approve`).expect(200)).body.data;
      expect(approved).toMatchObject({ status: "approved", askedByName: "Test Owner", approvedByName: "Test Member", approvedAt: t.clock.now().toISOString(), credits: draft.credits });
      // The same ids as the draft's lines, in the plan's order.
      expect(approved.tasks).toEqual([
        { ...draft.tasks[0], status: "queued" },
        { ...draft.tasks[1], status: "waiting" },
        { ...draft.tasks[2], status: "queued" },
      ]);
      expect(await t.prisma.campaignTask.findMany({ orderBy: { position: "asc" }, select: { role: true, status: true, waitsForId: true, workspaceId: true } })).toEqual([
        { role: "copywriter", status: "queued", waitsForId: null, workspaceId: a.workspaceId },
        { role: "designer", status: "waiting", waitsForId: draft.tasks[0].id, workspaceId: a.workspaceId },
        { role: "social", status: "queued", waitsForId: null, workspaceId: a.workspaceId },
      ]);
      expect(await state(a.browser, a.campaign)).toBe("preparing");

      // Approving again changes nothing; an approved plan is not edited or asked for again.
      expect((await a.browser.post(`${a.plan}/approve`).expect(200)).body.data).toEqual(approved);
      expect(await t.prisma.campaignTask.count()).toBe(3);
      expect((await a.browser.post(a.plan).expect(409)).body.errorCode).toBe("plan_approved");
      expect((await a.browser.put(`${a.plan}/tasks/${draft.tasks[0].id}`, { what: "Changed" }).expect(409)).body.errorCode).toBe("plan_approved");
      expect((await a.browser.delete(`${a.plan}/tasks/${draft.tasks[0].id}`).expect(409)).body.errorCode).toBe("plan_approved");

      // Once every task that was not cancelled is approved, the campaign is created.
      await t.prisma.campaignTask.updateMany({ where: { role: { not: "social" } }, data: { status: "approved" } });
      await t.prisma.campaignTask.updateMany({ where: { role: "social" }, data: { status: "cancelled" } });
      expect(await state(a.browser, a.campaign)).toBe("created");
      expect((await a.browser.get(`/v1/workspaces/${a.workspaceId}/campaigns`).expect(200)).body.data.campaigns[0].state).toBe("created");
    });

    it("is refused when a task's role was let go since, and without a plan", async () => {
      const a = await setUp();
      await a.browser.post(`${a.plan}/approve`).expect(404);
      await a.browser.post(a.plan).expect(200);
      await a.browser.delete(`/v1/workspaces/${a.workspaceId}/team/roles/designer`).expect(200);
      expect((await a.browser.post(`${a.plan}/approve`).expect(409)).body.errorCode).toBe("plan_needs_team");
      expect(await t.prisma.campaignTask.count()).toBe(0);
      expect((await a.browser.get(a.plan).expect(200)).body.data.status).toBe("draft");
    });
  });

  describe("who may, and what stays", () => {
    it("only people who can open the workspace reach a plan; it goes with its campaign", async () => {
      const a = await setUp();
      const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id], "member-2@example.test");
      await outsider.browser.get(a.plan).expect(404);
      await outsider.browser.post(a.plan).expect(404);
      await (await newBrowser(t)).get(a.plan).expect(401);
      // A campaign of another workspace is not found from this one.
      await a.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/campaigns/${a.campaignId}/plan`).expect(404);
      await a.browser.post(`/v1/workspaces/${a.workspaces[1]!.id}/campaigns/${a.campaignId}/plan/approve`).expect(404);

      await a.browser.post(a.plan).expect(200);
      await a.browser.post(`${a.plan}/approve`).expect(200);
      // The plan stays without the people who asked for and approved it.
      await a.browser.delete(a.campaign).expect(204);
      expect(await t.prisma.campaignPlan.count()).toBe(0);
      expect(await t.prisma.campaignTask.count()).toBe(0);
    });
  });
});
