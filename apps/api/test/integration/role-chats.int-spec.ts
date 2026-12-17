import { TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

/** The simulated text model costs a micro-dollar a token. One credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };

/** The server-sent events of an answer: the pieces of its text, then what was saved. */
function answerOf(text: string) {
  const events = text
    .split("\n\n")
    .filter((block) => block.trim())
    .map((block) => ({ event: /^event: (.+)$/m.exec(block)?.[1] ?? "", data: JSON.parse(/^data: (.+)$/m.exec(block)?.[1] ?? "{}") }));
  return { events, written: events.filter((e) => e.event === "text").map((e) => e.data.text as string).join(""), done: events.find((e) => e.event === "done")?.data };
}

/** docs/features/team-roles.md, Talking to a role */
describe("Working with one role alone (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["ai_chat", "agents", "ai_media"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    const admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });

  afterAll(() => t.app.close());

  /** A prepared workspace with credits and a campaign. */
  async function setUp(email = "owner-1@example.test", credits = 2_000) {
    const a = await fx.account(email);
    await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } } } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const { campaignId } = await startCampaign(a.browser, workspaceId, "Winter launch, push the gift sets");
    const team = `/v1/workspaces/${workspaceId}/team`;
    return { ...a, workspaceId, campaignId, team, role: (id: string) => `${team}/roles/${id}` };
  }
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;

  describe("talking", () => {
    it("a role answers, the exchange is saved and charged, and the next question carries the conversation", async () => {
      const a = await setUp();
      expect((await a.browser.get(`${a.role("social")}/chat`).expect(200)).body.data).toEqual({ messages: [] });
      const before = await balance(a.accountId);

      const asked = await a.browser.post(`${a.role("social")}/chat`, { content: "  What would you post first?  " }).expect(200);
      // The answer comes as it is written, then once more as saved.
      expect(asked.headers["content-type"]).toContain("text/event-stream");
      const answer = answerOf(asked.text);
      expect(answer.events.at(-1)!.event).toBe("done");
      expect(answer.events.filter((e) => e.event === "text").length).toBeGreaterThan(0);
      expect(answer.written).toBe("Test reply: What would you post first?");
      const first = answer.done;
      // The simulated model repeats the last thing it was asked.
      expect(first.message).toMatchObject({ role: "user", content: "What would you post first?", credits: null });
      expect(first.reply).toMatchObject({ role: "assistant", content: "Test reply: What would you post first?" });
      expect(first.reply.credits).toBeGreaterThan(0);
      expect(await balance(a.accountId)).toBe(before - first.reply.credits);

      t.clock.advance(60_000);
      await a.browser.post(`${a.role("social")}/chat`, { content: "And on which day?" }).expect(200);
      const read = (await a.browser.get(`${a.role("social")}/chat`).expect(200)).body.data.messages;
      expect(read.map((m: { role: string; content: string }) => [m.role, m.content])).toEqual([
        ["user", "What would you post first?"],
        ["assistant", "Test reply: What would you post first?"],
        ["user", "And on which day?"],
        ["assistant", "Test reply: And on which day?"],
      ]);

      // What the model was sent: the role's own craft, the brief, and the conversation so far. No campaign.
      const calls = await t.prisma.aiCall.findMany({ where: { action: "team.talk" }, orderBy: { createdAt: "asc" } });
      expect(calls).toHaveLength(2);
      expect(calls.every((call) => call.workspaceId === a.workspaceId)).toBe(true);
      // Each talk is recorded as the work of the role talked to.
      expect(calls.map((call) => call.role)).toEqual(["social", "social"]);
      // An answer that ends by asking the person to choose gives the options apart from its text.
      const chat = await t.prisma.roleChat.findFirstOrThrow();
      await t.prisma.roleChatMessage.create({ data: { chatId: chat.id, role: "assistant", content: "Which first?\n>> Reels\n>> Stories", credits: 1, createdAt: new Date(t.clock.now().getTime() + 5_000) } });
      const last = (await a.browser.get(`${a.role("social")}/chat`).expect(200)).body.data.messages.at(-1);
      expect(last).toMatchObject({ content: "Which first?", choices: ["Reels", "Stories"] });
      expect(first.reply.choices).toEqual([]);
      // Each role has its own conversation.
      expect((await a.browser.get(`${a.role("designer")}/chat`).expect(200)).body.data.messages).toEqual([]);
      expect(await t.prisma.roleChat.count()).toBe(1);
    });

    it("when no answer comes the stream says so, nothing is saved, and the question can be asked again", async () => {
      const a = await setUp();
      // The simulated model fails before any text.
      const failed = answerOf((await a.browser.post(`${a.role("social")}/chat`, { content: "Hello +unavailable" }).expect(200)).text);
      expect(failed.events).toEqual([{ event: "failed", data: { errorCode: "ai_unavailable" } }]);
      expect(await t.prisma.roleChatMessage.count()).toBe(0);
      // And one that breaks after its first word: the pieces came, the answer did not.
      const broken = answerOf((await a.browser.post(`${a.role("social")}/chat`, { content: "Hello +break" }).expect(200)).text);
      expect(broken.events.at(-1)).toEqual({ event: "failed", data: { errorCode: "ai_unavailable" } });
      expect(await t.prisma.roleChatMessage.count()).toBe(0);
      // The conversation is free again.
      expect(answerOf((await a.browser.post(`${a.role("social")}/chat`, { content: "Hello" }).expect(200)).text).done.reply.content).toBe("Test reply: Hello");
    });

    it("a conversation about a campaign is its own, is charged to the campaign, and goes with it", async () => {
      const a = await setUp();
      await a.browser.post(`${a.role("copywriter")}/chat`, { content: "A general question" }).expect(200);
      const about = answerOf((await a.browser.post(`${a.role("copywriter")}/chat`, { content: "A headline for this one?", campaignId: a.campaignId }).expect(200)).text).done;
      expect(about.reply.content).toBe("Test reply: A headline for this one?");

      expect((await a.browser.get(`${a.role("copywriter")}/chat`).expect(200)).body.data.messages).toHaveLength(2);
      const inCampaign = (await a.browser.get(`${a.role("copywriter")}/chat?campaignId=${a.campaignId}`).expect(200)).body.data.messages;
      expect(inCampaign.map((m: { content: string }) => m.content)).toEqual(["A headline for this one?", "Test reply: A headline for this one?"]);
      expect((await t.prisma.campaign.findUniqueOrThrow({ where: { id: a.campaignId } })).creditsUsed).toBeGreaterThanOrEqual(about.reply.credits);

      await a.browser.delete(`/v1/workspaces/${a.workspaceId}/campaigns/${a.campaignId}`).expect(204);
      expect(await t.prisma.roleChat.count()).toBe(1);
      expect(await t.prisma.roleChatMessage.count()).toBe(2);
    });

    it("the role that leads the campaign chats has no second conversation about a campaign: that is the campaign's own chat", async () => {
      const a = await setUp();
      const other = await setUp("owner-2@example.test");
      const before = await balance(a.accountId);
      const refused = await a.browser.post(`${a.role("strategist")}/chat`, { content: "What should we plan?", campaignId: a.campaignId }).expect(409);
      expect(refused.body.errorCode).toBe("talk_in_campaign_chat");
      expect((await a.browser.get(`${a.role("strategist")}/chat?campaignId=${a.campaignId}`).expect(409)).body.errorCode).toBe("talk_in_campaign_chat");
      // Nothing was asked of the model, charged or saved.
      expect(await balance(a.accountId)).toBe(before);
      expect(await t.prisma.aiCall.count()).toBe(0);
      expect(await t.prisma.roleChat.count()).toBe(0);
      // Another workspace's campaign is still only "not found".
      await a.browser.post(`${a.role("strategist")}/chat`, { content: "Hello", campaignId: other.campaignId }).expect(404);
      await a.browser.get(`${a.role("strategist")}/chat?campaignId=${other.campaignId}`).expect(404);

      // About nothing in particular it talks like any role, and the call is its own.
      const general = answerOf((await a.browser.post(`${a.role("strategist")}/chat`, { content: "Where do we start?" }).expect(200)).text).done;
      expect(general.reply.content).toBe("Test reply: Where do we start?");
      expect(await t.prisma.aiCall.findFirstOrThrow()).toMatchObject({ action: "team.talk", role: "strategist" });
      expect(await t.prisma.roleChat.findFirstOrThrow()).toMatchObject({ role: "strategist", scope: "general", campaignId: null });
    });

    it("refuses an unprepared workspace, another workspace's campaign and a bad message, and saves nothing", async () => {
      const a = await setUp();
      const other = await setUp("owner-2@example.test");
      await a.browser.post(`${a.role("social")}/chat`, { content: "Hello", campaignId: other.campaignId }).expect(404);
      await a.browser.get(`${a.role("social")}/chat?campaignId=${other.campaignId}`).expect(404);
      await a.browser.get(`${a.role("social")}/chat?campaignId=nope`).expect(400);
      await a.browser.post(`${a.role("social")}/chat`, { content: "   " }).expect(400);
      await a.browser.post(`${a.role("social")}/chat`, { content: "x".repeat(2_001) }).expect(400);
      await a.browser.post(`${a.role("analyst")}/chat`, { content: "Hello" }).expect(404);
      await a.browser.get(`${a.role("analyst")}/outputs`).expect(404);

      const bare = await fx.account("owner-3@example.test");
      const unprepared = await bare.browser.post(`/v1/workspaces/${bare.workspaces[0]!.id}/team/roles/social/chat`, { content: "Hello" }).expect(409);
      expect(unprepared.body.errorCode).toBe("brief_incomplete");
      expect(await t.prisma.roleChatMessage.count()).toBe(0);
      expect(await t.prisma.aiCall.count({ where: { action: "team.talk" } })).toBe(0);
    });

    it("with no credits left it refuses and saves nothing", async () => {
      const a = await setUp();
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 0 } });
      const refused = await a.browser.post(`${a.role("social")}/chat`, { content: "Hello" });
      expect(refused.body.errorCode).toBe("credits_exhausted");
      expect(await t.prisma.roleChatMessage.count()).toBe(0);
      // The lock is released: with credits back, the same question goes through.
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 500 } });
      await a.browser.post(`${a.role("social")}/chat`, { content: "Hello" }).expect(200);
    });

    it("is closed with the team, and to people who cannot open the workspace", async () => {
      const a = await setUp();
      const stranger = await setUp("owner-2@example.test");
      await stranger.browser.get(`${a.role("social")}/chat`).expect(404);
      await stranger.browser.post(`${a.role("social")}/chat`, { content: "Hello" }).expect(404);
      await stranger.browser.get(`${a.role("social")}/outputs`).expect(404);
      await (await newBrowser(t)).get(`${a.role("social")}/chat`).expect(401);

      await t.setFlag("agents", false);
      for (const response of [await a.browser.get(`${a.role("social")}/chat`), await a.browser.post(`${a.role("social")}/chat`, { content: "Hello" }), await a.browser.get(`${a.role("social")}/outputs`)]) {
        expect(response.status).toBe(403);
        expect(response.body.errorCode).toBe("team_closed");
      }
    });
  });

  describe("a role's work", () => {
    it("lists the latest draft of each task the role made something for", async () => {
      const a = await setUp();
      const campaign = `/v1/workspaces/${a.workspaceId}/campaigns/${a.campaignId}`;
      const tasks = [
        { role: "copywriter", what: "A landing page for the gift sets", products: [], waitsFor: null },
        { role: "social", what: "Three posts announcing it", products: [], waitsFor: null },
      ];
      await a.browser.put(`${campaign}/summary`, { summary: JSON.stringify({ tasks }) }).expect(200);
      await a.browser.post(`${campaign}/plan`).expect(200);
      await a.browser.put(`${campaign}/summary`, { summary: "Gift sets first" }).expect(200);
      await a.browser.post(`${campaign}/plan/approve`).expect(200);
      // Before it ran: the task is listed, with no draft yet.
      const queued = (await a.browser.get(`${a.role("copywriter")}/outputs`).expect(200)).body.data.outputs;
      expect(queued).toHaveLength(1);
      expect(queued[0]).toMatchObject({ role: "copywriter", status: "queued", draft: null, error: null, changeNote: null });

      await t.app.get(TaskRunner, { strict: false }).runWorkspace(a.workspaceId);
      const made = (await a.browser.get(`${a.role("copywriter")}/outputs`).expect(200)).body.data.outputs;
      expect(made).toHaveLength(1);
      expect(made[0]).toMatchObject({ campaignId: a.campaignId, what: "A landing page for the gift sets", status: "in_review", draft: { version: 1, fileId: null } });
      expect(made[0].campaignTitle).toBe("Winter launch, push the gift sets");
      expect(made[0].draft.text).toContain("A landing page for the gift sets");
      // Only what waits for review, when asked; a status that does not exist is refused.
      await a.browser.post(`/v1/workspaces/${a.workspaceId}/team/tasks/${made[0].taskId}/approve`).expect(200);
      expect((await a.browser.get(`${a.role("copywriter")}/outputs?status=in_review`).expect(200)).body.data.outputs).toEqual([]);
      expect((await a.browser.get(`${a.role("copywriter")}/outputs`).expect(200)).body.data.outputs.map((o: { status: string }) => o.status)).toEqual(["approved"]);
      expect((await a.browser.get(`${a.role("social")}/outputs?status=in_review`).expect(200)).body.data.outputs).toHaveLength(1);
      await a.browser.get(`${a.role("social")}/outputs?status=nope`).expect(400);
      // Each role sees its own work only.
      expect((await a.browser.get(`${a.role("social")}/outputs`).expect(200)).body.data.outputs.map((o: { what: string }) => o.what)).toEqual(["Three posts announcing it"]);
      expect((await a.browser.get(`${a.role("designer")}/outputs`).expect(200)).body.data.outputs).toEqual([]);
    });
  });
});
