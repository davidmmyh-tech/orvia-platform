import { Chats } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** $1 per million tokens both ways; one credit covers $0.0001. A reply holds at most ~11 credits (1,024 tokens it may write, and its input). */
/** The simulated model costs a micro-dollar a token both ways; one credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };

interface StreamEvent {
  event: string;
  data: Record<string, unknown>;
}

/** The server-sent events of a reply. */
const eventsOf = (text: string): StreamEvent[] =>
  text
    .split("\n\n")
    .filter((block) => block.trim())
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)?.[1] ?? "";
      const data = JSON.parse(/^data: (.+)$/m.exec(block)?.[1] ?? "{}") as Record<string, unknown>;
      return { event, data };
    });

/** docs/features/ai-and-chat.md */
describe("AI and chat (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    await t.setFlag("ai_chat", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });

  afterAll(() => t.app.close());

  async function saveSettings(body: Record<string, unknown> = SETTINGS, status = 200) {
    const state = (await admin.get("/v1/admin/ai-settings").expect(200)).body.data;
    return admin.put("/v1/admin/ai-settings", { revision: state.setting?.revision ?? 0, ...SETTINGS, ...body }).expect(status);
  }

  /** An account on a plan with 100 monthly credits. */
  async function account() {
    const a = await fx.account();
    await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 100 } } } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: 100, packs: 0, allowance: 100, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    return { ...a, workspaceId: a.workspaces[0]!.id, chat: `/v1/workspaces/${a.workspaces[0]!.id}/chat/conversations` };
  }

  /** The reply stream's events. */
  const reply = async (browser: Browser, path: string) => eventsOf((await browser.post(`${path}/reply`).buffer(true).expect(200)).text);
  /** A reply refused before the stream: the JSON error. */
  const refused = async (browser: Browser, path: string, status: number) => (await browser.post(`${path}/reply`).expect(status)).body as { errorCode: string };

  describe("a conversation", () => {
    it("starts with a message, streams the reply, saves both and charges what the reply cost", async () => {
      await saveSettings();
      const a = await account();
      expect((await a.browser.get(a.chat).expect(200)).body.data).toEqual({ replies: "open", conversations: [] });

      const started = (await a.browser.post(a.chat, { content: "  Ideas for spring?  " }).expect(201)).body.data;
      expect(started.title).toBe("Ideas for spring?");
      const events = await reply(a.browser, `${a.chat}/${started.id}`);
      const texts = events.filter((e) => e.event === "text").map((e) => e.data.text).join("");
      expect(texts).toBe("Test reply: Ideas for spring?");
      const done = events.at(-1)!;
      expect(done.event).toBe("done");
      expect(done.data).toMatchObject({ role: "assistant", status: "complete", content: texts });

      const saved = await t.prisma.chatMessage.findFirstOrThrow({ where: { role: "assistant" } });
      // Tokens priced at $1 per million each way: one micro-USD a token.
      const cost = saved.inputTokens! + saved.outputTokens!;
      expect(saved).toMatchObject({ provider: "simulated", model: "simulated-chat", costMicroUsd: cost, credits: Math.max(1, Math.ceil(cost / SETTINGS.creditMicroUsd)) });
      expect(done.data.credits).toBe(saved.credits);
      const balance = await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } });
      expect(balance.monthly).toBe(100 - saved.credits!);
      const kinds = (await t.prisma.creditEntry.findMany({ orderBy: { at: "asc" } })).map((e) => e.kind);
      expect(kinds).toEqual(["held", "settled"]);

      const detail = (await a.browser.get(`${a.chat}/${started.id}`).expect(200)).body.data;
      expect(detail.messages.map((m: { role: string }) => m.role)).toEqual(["user", "assistant"]);
      expect(detail.messages[0]).toMatchObject({ authorName: "Test Owner", credits: null });
    });

    it("sends earlier messages with a new one, and refuses a second reply to the same message", async () => {
      await saveSettings();
      const a = await account();
      const { id } = (await a.browser.post(a.chat, { content: "First" }).expect(201)).body.data;
      await reply(a.browser, `${a.chat}/${id}`);
      expect((await refused(a.browser, `${a.chat}/${id}`, 409)).errorCode).toBe("chat_nothing_to_answer");
      await a.browser.post(`${a.chat}/${id}/messages`, { content: "Second" }).expect(201);
      const events = await reply(a.browser, `${a.chat}/${id}`);
      expect(events.at(-1)?.data.content).toBe("Test reply: Second");
      expect(await t.prisma.chatMessage.count({ where: { conversationId: id } })).toBe(4);
    });

    it("a provider failure saves the reply as failed and gives every credit back", async () => {
      await saveSettings();
      const a = await account();
      const { id } = (await a.browser.post(a.chat, { content: "+unavailable" }).expect(201)).body.data;
      const events = await reply(a.browser, `${a.chat}/${id}`);
      expect(events.at(-1)?.data).toMatchObject({ status: "failed", credits: 0 });
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(100);
    });

    it("stopping a reply keeps what was written and charges it", async () => {
      await saveSettings();
      const a = await account();
      const { id } = (await a.browser.post(a.chat, { content: "one two three four five" }).expect(201)).body.data;
      const membership = { memberId: a.ownerMember.id, accountId: a.accountId, role: "owner" as const, workspaceId: a.workspaceId };
      const started = await t.app.get(Chats).reply(membership, id);
      const stop = new AbortController();
      const message = await started.run(stop.signal, () => stop.abort());
      expect(message).toMatchObject({ status: "stopped", content: "Test" });
      expect(message.credits).toBeGreaterThan(0);
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(100 - message.credits!);
    });

    it("is shared by everyone who can open the workspace; only who started it, or managers, delete it", async () => {
      await saveSettings();
      const a = await account();
      const m = await fx.member(a.accountId, [a.workspaceId]);
      const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id], "member-2@example.test");
      const { id } = (await a.browser.post(a.chat, { content: "Owner's question" }).expect(201)).body.data;
      expect((await m.browser.get(a.chat).expect(200)).body.data.conversations).toHaveLength(1);
      await outsider.browser.get(a.chat).expect(404);
      await outsider.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/chat/conversations/${id}`).expect(404);
      expect((await m.browser.delete(`${a.chat}/${id}`).expect(403)).body.errorCode).toBe("forbidden");
      await a.browser.delete(`${a.chat}/${id}`).expect(204);
      expect(await t.prisma.chatMessage.count()).toBe(0);
    });
  });

  describe("refusals", () => {
    it("the flag off closes new messages and replies; conversations stay readable", async () => {
      await saveSettings();
      const a = await account();
      const { id } = (await a.browser.post(a.chat, { content: "Hello" }).expect(201)).body.data;
      await t.setFlag("ai_chat", false);
      expect((await a.browser.get(a.chat).expect(200)).body.data.replies).toBe("closed");
      await a.browser.get(`${a.chat}/${id}`).expect(200);
      expect((await a.browser.post(a.chat, { content: "Again" }).expect(403)).body.errorCode).toBe("ai_chat_closed");
      expect((await refused(a.browser, `${a.chat}/${id}`, 403)).errorCode).toBe("ai_chat_closed");
    });

    it("until staff set the prices, replies are unavailable and nothing is held", async () => {
      const a = await account();
      expect((await a.browser.get(a.chat).expect(200)).body.data.replies).toBe("unavailable");
      const { id } = (await a.browser.post(a.chat, { content: "Hello" }).expect(201)).body.data;
      expect((await refused(a.browser, `${a.chat}/${id}`, 503)).errorCode).toBe("ai_unavailable");
      expect(await t.prisma.creditEntry.count()).toBe(0);
    });

    it("too few credits for the most a reply may cost is refused before anything runs", async () => {
      await saveSettings();
      const a = await account();
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 1 } });
      const { id } = (await a.browser.post(a.chat, { content: "Hello" }).expect(201)).body.data;
      expect((await refused(a.browser, `${a.chat}/${id}`, 403)).errorCode).toBe("credits_exhausted");
      expect(await t.prisma.chatMessage.count({ where: { role: "assistant" } })).toBe(0);
    });

    it("an account with no plan and no credits bought or given still writes, and gets no reply", async () => {
      await saveSettings();
      const a = await account();
      const { id } = (await a.browser.post(a.chat, { content: "Hello" }).expect(201)).body.data;
      await t.prisma.accountTrial.deleteMany();
      await a.browser.post(`${a.chat}/${id}/messages`, { content: "More" }).expect(201);
      expect((await refused(a.browser, `${a.chat}/${id}`, 403)).errorCode).toBe("plan_required");
      expect(await t.prisma.chatMessage.count({ where: { role: "assistant" } })).toBe(0);
      await a.browser.get(`${a.chat}/${id}`).expect(200);
    });

    it("refuses an empty message", async () => {
      const a = await account();
      await a.browser.post(a.chat, { content: "   " }).expect(400);
    });
  });

  describe("staff", () => {
    it("set the AI settings, audited, see the provider in use and the numbers; a stale revision conflicts", async () => {
      expect((await admin.get("/v1/admin/ai-settings").expect(200)).body.data).toMatchObject({ setting: null, provider: { name: "simulated", model: "simulated-chat", defaultModel: "simulated-chat" }, usage: [], models: [] });
      await saveSettings();
      const audit = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "ai_settings.updated" } });
      expect(audit).toMatchObject({ before: { creditMicroUsd: null }, after: { creditMicroUsd: 100 } });
      await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(409);

      const a = await account();
      const { id } = (await a.browser.post(a.chat, { content: "Hello" }).expect(201)).body.data;
      await reply(a.browser, `${a.chat}/${id}`);
      const usage = (await admin.get("/v1/admin/ai-settings").expect(200)).body.data.usage;
      expect(usage).toEqual([expect.objectContaining({ provider: "simulated", complete: 1, stopped: 0, failed: 0 })]);
    });

    it("editors cannot see or change them", async () => {
      await t.createStaff({ username: "test-editor-1", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/ai-settings").expect(403);
    });
  });
});
