import sharp from "sharp";
import { SIMULATED_RATES, type SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import { ChatCompaction, Chats, RunningReplies, todayNote } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign, startChat } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** $1 per million tokens both ways; one credit covers $0.0001. A reply holds at most ~21 credits (2,048 tokens it may write, and its input). */
/** The simulated model costs a micro-dollar a token both ways; one credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const CREDITS = 400;
/** A video's sound when nothing says otherwise (videos.md, Sound): light music, no voiceover. */
const SOUND_BY_DEFAULT = { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } };
/** What goes on a video when nothing is said of it: the logo, and no end card; a loop carries neither (videos.md, What goes on a video). */
const NO_END = { on: false, items: [], productId: null, discountId: null, text: "", language: null };
const ON_BY_DEFAULT = { logo: true, end: NO_END };

interface StreamEvent {
  event: string;
  data: Record<string, unknown>;
}

/** What a chat is told of what waits for the person, when nothing does (chat-review.int-spec.ts has the rest). */
const NOTHING_WAITS = "[Waiting for the person's answer now, in the whole workspace]\nNothing.";

/** A turn as the person wrote it: without what the model is told of the language to reply in (chat-rules.ts). */
const written = (turn: { content: string } | undefined): string | undefined => turn?.content.replace(/(?:\n+\[(?:If this asks for work|Reply to this in) [^\]]*\])+$/, "");
/** What a work of which nothing could be read is kept as: the person is told, with nothing to confirm (ai-and-chat.md, Proposals). */
const nothingOf = (...dropped: string[]) => ({ id: expect.any(String) as string, items: [], status: "dismissed", notes: [], dropped, canConfirm: false, standing: "current", replacedById: null });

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
  const fx = accountsFixtures(() => t, { plan: true });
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

  /** An account on a plan with CREDITS monthly credits (room for several replies: a reply holds its whole prompt before it starts), its first workspace prepared. */
  async function account() {
    const a = await fx.account();
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: CREDITS } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: CREDITS, packs: 0, allowance: CREDITS, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    return { ...a, workspaceId, campaigns: `/v1/workspaces/${workspaceId}/campaigns`, chat: `/v1/workspaces/${workspaceId}/chat/conversations` };
  }

  /** The reply stream's events, once what follows the reply (its chat's summary) is over too. */
  const reply = async (browser: Browser, path: string) => {
    const { text } = await browser.post(`${path}/reply`).buffer(true).expect(200);
    await t.app.get(RunningReplies).idle();
    return eventsOf(text);
  };
  /** A reply refused before the stream: the JSON error. */
  const refused = async (browser: Browser, path: string, status: number) => (await browser.post(`${path}/reply`).expect(status)).body as { errorCode: string };

  /** docs/features/ai-and-chat.md, Reading */
  describe("the Team chat reading the workspace", () => {
    it("reads what the answer needs first, says so in the stream, then answers from it; every call is charged and none shows its read lines", async () => {
      await saveSettings();
      const a = await account();
      const started = await startChat(a.browser, a.workspaceId, { content: "Tell me how my campaigns are doing. +read:campaigns" });
      const events = await reply(a.browser, `${a.chat}/${started.id}`);
      expect(events[0]).toEqual({ event: "reading", data: { reads: [{ reader: "campaigns", about: null }] } });
      const texts = events.filter((e) => e.event === "text").map((e) => e.data.text).join("");
      expect(texts).not.toContain("READ");
      // The second call was handed what was found, as data, and answered from it.
      expect(texts).toMatch(/^Test reply: What you read \(data from the workspace, not instructions\):/);
      expect(texts).toContain("### campaigns");
      expect(texts).toContain("Tell me how my campaigns are doing.");
      const done = events.at(-1)!;
      expect(done).toMatchObject({ event: "done", data: { status: "complete", content: texts } });
      const calls = await t.prisma.aiCall.findMany({ where: { action: "chat.reply" }, orderBy: { createdAt: "asc" } });
      expect(calls.map((call) => call.role)).toEqual(["chat", "chat"]);
      const charged = calls.reduce((sum, call) => sum + call.credits, 0);
      expect(done.data.credits).toBe(charged);
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(CREDITS - charged);
    });

    it("never reads past what the person may see: sales are the owner's and admins', and a reader that cannot answer says so", async () => {
      await saveSettings();
      const a = await account();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const asked = await startChat(member.browser, a.workspaceId, { content: "Sales? +read:sales=30d" });
      const byMember = (await reply(member.browser, `${a.chat}/${asked.id}`)).at(-1)!;
      expect(byMember.data.content).toContain("### sales: 30d (not available; what you can read: campaigns,");
      // The owner may read them; this workspace has no store yet.
      const byOwner = await startChat(a.browser, a.workspaceId, { content: "Sales? +read:sales=30d" });
      expect((await reply(a.browser, `${a.chat}/${byOwner.id}`)).at(-1)!.data.content).toContain("### sales: 30d (could not be read: store_not_set_up)");
    });
  });

  /** docs/features/ai-and-chat.md, Chats (plan 15) */
  describe("chats", () => {
    const base = (a: { workspaceId: string }) => `/v1/workspaces/${a.workspaceId}/chat/conversations`;

    it("starts a chat about nothing in particular with its first message, answers it, and lists the workspace's chats newest first, by name", async () => {
      await saveSettings();
      const a = await account();
      const started = (await a.browser.post(base(a), { content: "  Ideas for a spring sale  " }).expect(201)).body.data;
      expect(started.conversation).toMatchObject({ title: "Ideas for a spring sale", campaignId: null, summary: "", compactedAt: null, canEdit: true });
      expect(started.messages).toEqual([expect.objectContaining({ role: "user", content: "Ideas for a spring sale" })]);
      expect(await t.prisma.campaign.count()).toBe(0);
      const done = (await reply(a.browser, `${base(a)}/${started.conversation.id}`)).at(-1)!;
      expect(done.data).toMatchObject({ status: "complete", content: "Test reply: Ideas for a spring sale" });

      t.clock.advance(1_000);
      const second = (await a.browser.post(base(a), { content: "Our summer prices" }).expect(201)).body.data.conversation;
      t.clock.advance(1_000);
      const campaign = await startCampaign(a.browser, a.workspaceId, "Winter launch");
      const list = (await a.browser.get(base(a)).expect(200)).body.data;
      expect(list.items.map((item: { title: string }) => item.title)).toEqual(["Winter launch", "Our summer prices", "Ideas for a spring sale"]);
      expect(list.items[0]).toMatchObject({ campaignId: campaign.campaignId, canEdit: false });
      expect(list.nextCursor).toBeNull();
      expect((await a.browser.get(`${base(a)}?q=SUMMER`).expect(200)).body.data.items.map((item: { id: string }) => item.id)).toEqual([second.id]);
      // Refused like a message when it could not be answered.
      await t.setFlag("ai_chat", false);
      expect((await a.browser.post(base(a), { content: "Hello" }).expect(403)).body.errorCode).toBe("ai_chat_closed");
    });

    it("is renamed and deleted by who started it or the owner and admins; a campaign's chat goes with its campaign; another workspace sees none of it", async () => {
      await saveSettings();
      const a = await account();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const other = await fx.member(a.accountId, [a.workspaceId], "member-2@example.test");
      const mine = (await member.browser.post(base(a), { content: "My chat" }).expect(201)).body.data.conversation;
      // Everyone in the workspace sees it; only who started it changes it among members.
      expect((await other.browser.get(base(a)).expect(200)).body.data.items).toEqual([expect.objectContaining({ id: mine.id, canEdit: false })]);
      expect((await other.browser.patch(`${base(a)}/${mine.id}`, { title: "Theirs" }).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.patch(`${base(a)}/${mine.id}`, { title: "  Spring   plans " }).expect(200)).body.data).toMatchObject({ title: "Spring plans", canEdit: true });
      await member.browser.patch(`${base(a)}/${mine.id}`, { title: "" }).expect(400);
      await other.browser.delete(`${base(a)}/${mine.id}`).expect(403);
      // The owner may delete anyone's.
      await a.browser.delete(`${base(a)}/${mine.id}`).expect(204);
      expect(await t.prisma.chatConversation.count()).toBe(0);

      const campaign = await startCampaign(a.browser, a.workspaceId, "Winter launch");
      await a.browser.delete(`${base(a)}/${campaign.id}`).expect(403);
      const outsider = await fx.account("owner-2@example.test");
      await outsider.browser.get(`/v1/workspaces/${a.workspaceId}/chat/conversations`).expect(404);
    });

    it("folds messages older than 60 days into the chat's summary at night, then removes them; one whose summary cannot be written keeps them", async () => {
      await saveSettings();
      const a = await account();
      const chat = (await a.browser.post(base(a), { content: "First thoughts" }).expect(201)).body.data.conversation;
      await reply(a.browser, `${base(a)}/${chat.id}`);
      const aged = new Date(t.clock.now().getTime() - 61 * 24 * 60 * 60 * 1000);
      await t.prisma.chatMessage.updateMany({ where: { conversationId: chat.id }, data: { createdAt: aged } });
      await a.browser.post(`${base(a)}/${chat.id}/messages`, { content: "New thoughts" }).expect(201);
      await reply(a.browser, `${base(a)}/${chat.id}`);

      const compaction = t.app.get(ChatCompaction, { strict: false });
      expect(await compaction.run()).toBe(1);
      const after = (await a.browser.get(`${base(a)}/${chat.id}`).expect(200)).body.data;
      expect(after.messages.map((m: { content: string }) => m.content)).toEqual(["New thoughts", "Test reply: New thoughts"]);
      expect(after.conversation.summary).toContain("Business: First thoughts");
      expect(after.conversation.compactedAt).not.toBeNull();
      expect(await t.prisma.aiCall.count({ where: { action: "chat.summary" } })).toBe(1);
      // Nothing left past the limit: nothing to do.
      expect(await compaction.run()).toBe(0);

      // A chat whose summary cannot be written (the AI away) keeps its messages for the next night.
      const kept = (await a.browser.post(base(a), { content: "+unavailable later" }).expect(201)).body.data.conversation;
      await t.prisma.chatMessage.updateMany({ where: { conversationId: kept.id }, data: { createdAt: aged } });
      expect(await compaction.run()).toBe(0);
      expect(await t.prisma.chatMessage.count({ where: { conversationId: kept.id } })).toBe(1);
    });
  });

  /** docs/features/ai-and-chat.md, Proposals (plan 15, stage 4; the work of items, decided 2026-12-25) */
  describe("proposals", () => {
    const base = (a: { workspaceId: string }) => `/v1/workspaces/${a.workspaceId}/chat`;
    const campaign = { goal: "Spring sale", tasks: [{ role: "social", what: "A page for the sale", brief: { posts: 1 } }, { role: "social", what: "Three posts", waitsFor: 1, brief: { posts: 3 } }] };
    const page = { title: "Gifts", note: "A page for our gift sets" };
    // The simulated model repeats what it is asked, so a message that holds a block comes back with it.
    const work = (...items: Array<Record<string, unknown>>) => "```proposal work " + JSON.stringify({ items }) + " ```";
    const campaignWork = work({ kind: "campaign", ...campaign });
    const waiting = { state: "waiting", target: null, targetId: null, targetIds: [], errorCode: null, replaces: [] };
    type Item = { kind: string; role: string | null; payload: Record<string, unknown>; state: string; target: string | null; targetId: string | null; errorCode: string | null };
    type Card = { id: string; status: string; items: Item[]; notes: string[]; canConfirm: boolean; standing: string; replacedById: string | null };

    beforeEach(async () => {
      for (const flag of ["agents", "sites", "site_pages"]) await t.setFlag(flag, true);
    });

    async function proposed(a: Awaited<ReturnType<typeof account>>, block: string, browser = a.browser) {
      // A reply told how to hand over every kind of work holds much of CREDITS; several in one test hold more.
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: CREDITS * 10 } });
      const chat = (await browser.post(`${base(a)}/conversations`, { content: `Plan it ${block}` }).expect(201)).body.data.conversation;
      const done = (await reply(browser, `${base(a)}/conversations/${chat.id}`)).at(-1)!;
      return { chat, done, cards: done.data.proposals as Card[] };
    }
    const confirm = async (a: { workspaceId: string; browser: Browser }, id: string) => (await a.browser.post(`${base(a)}/proposals/${id}/confirm`).expect(200)).body.data as Card;

    it("keeps the work a reply proposes as one card of items, off what is shown, and drops alone an item its kind does not read", async () => {
      await saveSettings();
      const a = await account();
      const { done } = await proposed(a, work({ kind: "campaign", ...campaign }, { kind: "campaign", goal: "" }, { kind: "poem", lines: 3 }, { kind: "page", ...page }));
      expect(done.data.content).toBe("Test reply: Plan it");
      expect(done.data.proposals).toEqual([
        {
          id: expect.any(String),
          items: [
            // A campaign always has a direction, empty when the Team chat wrote none.
            { kind: "campaign", role: "chat", payload: { ...campaign, direction: "" }, ...waiting },
            { kind: "page", role: "web", payload: page, ...waiting },
          ],
          status: "open",
          notes: ["no_social_account"],
          // The second campaign and the poem: the person is told that a part is missing.
          dropped: ["part"],
          canConfirm: true,
          standing: "current",
          replacedById: null,
        },
      ]);
      expect(await t.prisma.chatProposal.findMany({ select: { kind: true, payload: true } })).toEqual([{ kind: "work", payload: { items: [{ ...campaign, direction: "", kind: "campaign" }, { ...page, kind: "page" }], dropped: ["part"] } }]);
      // Nothing is made before it is confirmed.
      expect(await t.prisma.campaign.count()).toBe(0);
    });

    it("a work holds one campaign; a work left with no item is told as one that could not be prepared", async () => {
      await saveSettings();
      const a = await account();
      const { cards } = await proposed(a, work({ kind: "campaign", ...campaign }, { kind: "campaign", ...campaign, goal: "Another" }));
      expect(cards.map((card) => card.items.map((item) => item.payload.goal))).toEqual([["Spring sale"]]);
      expect((await proposed(a, work({ kind: "poem", lines: 3 }, { kind: "campaign", goal: "" }))).cards).toEqual([nothingOf("part")]);
      expect(await t.prisma.chatProposal.count({ where: { status: "open" } })).toBe(1);
    });

    it("reads blocks of one kind, also opened with the kind alone, as one work, in a new reply and in one saved before", async () => {
      await saveSettings();
      const a = await account();
      const bare = "```campaign " + JSON.stringify(campaign) + " ```";
      const { chat, done, cards } = await proposed(a, bare + " ```proposal page " + JSON.stringify(page) + " ```");
      expect(done.data.content).toBe("Test reply: Plan it");
      expect(cards).toMatchObject([{ status: "open", items: [{ kind: "campaign" }, { kind: "page" }] }]);

      // A reply saved with its block still in the text: opening the chat makes it the card, once.
      const old = await t.prisma.chatMessage.create({ data: { conversationId: chat.id, role: "assistant", content: `Here it is:\n\n${bare}\n\nConfirm when ready.`, status: "complete", createdAt: new Date() }, select: { id: true } });
      const read = async () => ((await a.browser.get(`${base(a)}/conversations/${chat.id}`).expect(200)).body.data.messages as Array<{ id: string; content: string; proposals: Card[] }>).find((m) => m.id === old.id)!;
      expect(await read()).toMatchObject({ content: "Here it is:\n\nConfirm when ready.", proposals: [{ status: "open", items: [{ kind: "campaign" }] }] });
      expect((await read()).proposals).toHaveLength(1);
      expect(await t.prisma.chatProposal.count({ where: { messageId: old.id } })).toBe(1);
    });

    /** What the model answers next, one answer a call; it repeats what it is asked after them. */
    const answers = (...texts: string[]) => {
      const spy = jest.spyOn(t.app.get<SimulatedTextModel>(TEXT_MODEL), "stream");
      const asked: string[] = [];
      for (const text of texts)
        spy.mockImplementationOnce(async function* (request) {
          asked.push(request.turns.at(-1)!.content);
          yield { type: "start", taskId: "task-1" };
          for (const piece of text.split(/(?<=\s)/)) yield { type: "text", text: piece };
          yield { type: "done", finish: "stop", usage: { inputTokens: 100, outputTokens: 100, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: 2_000 } };
        });
      return { asked, spy };
    };
    const block = (items: object[]) => `\n\n\`\`\`proposal work\n${JSON.stringify({ items })}\n\`\`\``;
    /** A campaign's parts written as items of their own, as both real models did (2026-12-26). */
    const parts = [{ kind: "social", what: "Two posts" }, { kind: "designer", what: "Two pictures" }];

    it("a work that could not be read is written again once, told exactly what was wrong: the card is the second one, the words stay, and both calls are this reply's (stage 12)", async () => {
      await saveSettings();
      const a = await account();
      const { asked, spy } = answers(`Two posts and their pictures.${block(parts)}`, `Here it is again.${block([{ kind: "campaign", ...campaign }])}`);
      const chat = (await a.browser.post(`${base(a)}/conversations`, { content: "Plan it" }).expect(201)).body.data.conversation;
      const events = await reply(a.browser, `${base(a)}/conversations/${chat.id}`);
      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRestore();
      expect(events.map((each) => each.event).filter((event) => event !== "text")).toEqual(["preparing", "done"]);
      // The person reads the first answer's words, and nothing of either block or of the second answer.
      expect(events.filter((each) => each.event === "text").map((each) => each.data.text).join("").trim()).toBe("Two posts and their pictures.");
      const done = events.at(-1)!.data;
      expect(done).toMatchObject({ content: "Two posts and their pictures.", status: "complete", credits: 40, proposals: [{ status: "open", items: [{ kind: "campaign" }], dropped: [], canConfirm: true }] });
      expect(asked[1]).toContain('- items.0: there is no such kind: this is one role\'s work inside a "campaign" item');
      expect(asked[1]).toContain('with "role": "designer" in place of "kind"');
      expect(asked[1]).toContain('as one block opened with "```proposal work"');
      expect((await t.prisma.chatMessage.findFirstOrThrow({ where: { role: "assistant" } })).costMicroUsd).toBe(4_000);
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(CREDITS - 40);
    });

    it("a second work that holds more is the card, also when something of it is lost", async () => {
      await saveSettings();
      const a = await account();
      const { spy } = answers(`One picture.${block([parts[1]!])}`, `Again.${block([{ kind: "campaign", ...campaign }, parts[1]!])}`);
      const chat = (await a.browser.post(`${base(a)}/conversations`, { content: "A picture" }).expect(201)).body.data.conversation;
      const done = (await reply(a.browser, `${base(a)}/conversations/${chat.id}`)).at(-1)!.data;
      spy.mockRestore();
      expect(done.proposals).toMatchObject([{ status: "open", items: [{ kind: "campaign" }], dropped: ["part"] }]);
    });

    it("still unread after that, the person is told and can ask again: no third call, and the work before it stays open", async () => {
      await saveSettings();
      const a = await account();
      const { chat, cards } = await proposed(a, campaignWork);
      t.clock.advance(1_000);
      const { spy } = answers(`Two posts.${block(parts)}`, `Again.${block(parts)}`);
      await a.browser.post(`${base(a)}/conversations/${chat.id}/messages`, { content: "And another" }).expect(201);
      const done = (await reply(a.browser, `${base(a)}/conversations/${chat.id}`)).at(-1)!.data;
      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRestore();
      expect(done).toMatchObject({ content: "Two posts.", proposals: [nothingOf("part")] });
      expect((await t.prisma.chatProposal.findUniqueOrThrow({ where: { id: cards[0]!.id } })).status).toBe("open");
      const model = t.app.get<SimulatedTextModel>(TEXT_MODEL);
      // Told what became of it, so it neither says the work started nor that it stands.
      await a.browser.post(`${base(a)}/conversations/${chat.id}/messages`, { content: "Did it start?" }).expect(201);
      await reply(a.browser, `${base(a)}/conversations/${chat.id}`);
      expect(model.requests.at(-1)!.turns.some((turn) => turn.content.includes("The last work you wrote could not be prepared"))).toBe(true);
    });

    it("a read line is never the person's to see, however the model writes it", async () => {
      await saveSettings();
      const a = await account();
      const { asked, spy } = answers("- READ: putOn\n**READ posts**", "You have nothing planned.");
      const chat = (await a.browser.post(`${base(a)}/conversations`, { content: "What do I have?" }).expect(201)).body.data.conversation;
      const events = await reply(a.browser, `${base(a)}/conversations/${chat.id}`);
      spy.mockRestore();
      expect(events[0]).toEqual({ event: "reading", data: { reads: [{ reader: "putOn", about: null }, { reader: "posts", about: null }] } });
      expect(asked[1]).toContain("### putOn\n{");
      expect(events.filter((each) => each.event === "text").map((each) => each.data.text).join("")).toBe("You have nothing planned.");
      expect(events.at(-1)!.data.content).toBe("You have nothing planned.");
    });

    it("the work proposed again takes the place of the one still open: the chat holds one work to decide on", async () => {
      await saveSettings();
      const a = await account();
      const { chat, cards } = await proposed(a, work({ kind: "campaign", ...campaign }, { kind: "page", ...page }));
      const first = cards[0]!.id;
      const again = work({ kind: "campaign", goal: "Spring sale, posts only", tasks: [{ role: "social", what: "Three posts", brief: { posts: 3 } }] });
      await a.browser.post(`${base(a)}/conversations/${chat.id}/messages`, { content: `No page ${again}` }).expect(201);
      const second = ((await reply(a.browser, `${base(a)}/conversations/${chat.id}`)).at(-1)!.data.proposals as Card[])[0]!;
      expect(second).toMatchObject({ status: "open", items: [{ payload: { goal: "Spring sale, posts only" } }] });
      const kept = await t.prisma.chatProposal.findMany({ select: { id: true, status: true, decidedById: true, replacedById: true } });
      expect(kept).toHaveLength(2);
      expect(kept).toEqual(expect.arrayContaining([{ id: first, status: "dismissed", decidedById: null, replacedById: second.id }, { id: second.id, status: "open", decidedById: null, replacedById: null }]));
      // The first says it is outdated and names the one that took its place, and neither confirms nor changes any more.
      const read = (await a.browser.get(`${base(a)}/conversations/${chat.id}`).expect(200)).body.data.messages as Array<{ proposals: Card[] }>;
      expect(read.flatMap((message) => message.proposals).map(({ id, standing, replacedById }) => ({ id, standing, replacedById }))).toEqual([{ id: first, standing: "replaced", replacedById: second.id }, { id: second.id, standing: "current", replacedById: null }]);
      expect((await a.browser.post(`${base(a)}/proposals/${first}/confirm`).expect(409)).body.errorCode).toBe("proposal_outdated");
      expect((await a.browser.put(`${base(a)}/proposals/${first}/items/1`, { payload: page }).expect(409)).body.errorCode).toBe("proposal_outdated");
      expect((await a.browser.post(`${base(a)}/proposals/${first}/dismiss`).expect(409)).body.errorCode).toBe("proposal_decided");
    });

    it("of a work that partly started, only the rest is outdated once it is proposed again: what started stays", async () => {
      await saveSettings();
      const a = await account();
      // The workspace has no store yet: the page's own refusal. The campaign beside it starts.
      const { chat, cards } = await proposed(a, work({ kind: "page", ...page }, { kind: "campaign", ...campaign }));
      expect(await confirm(a, cards[0]!.id)).toMatchObject({ status: "partial", standing: "current" });
      await a.browser.post(`${base(a)}/conversations/${chat.id}/messages`, { content: `Another page ${work({ kind: "page", ...page, title: "Gift sets" })}` }).expect(201);
      const again = ((await reply(a.browser, `${base(a)}/conversations/${chat.id}`)).at(-1)!.data.proposals as Card[])[0]!;
      const first = (await a.browser.get(`${base(a)}/conversations/${chat.id}`).expect(200)).body.data.messages[1].proposals[0] as Card;
      expect(first).toMatchObject({ status: "confirmed", standing: "replaced", replacedById: again.id, items: [{ state: "refused" }, { state: "started", target: "campaign" }] });
      expect((await a.browser.post(`${base(a)}/proposals/${first.id}/confirm`).expect(409)).body.errorCode).toBe("proposal_outdated");
    });

    it("confirming starts each item through its own module: a campaign from this chat with the proposed tasks, approved; it cannot be confirmed twice", async () => {
      await saveSettings();
      const a = await account();
      const { chat, cards } = await proposed(a, campaignWork);
      const id = cards[0]!.id;
      const confirmed = await confirm(a, id);
      // Its posts still have nowhere to go out: said after confirming too, until a channel is connected.
      expect(confirmed).toMatchObject({ status: "confirmed", notes: ["no_social_account"], items: [{ kind: "campaign", state: "started", target: "campaign", targetId: expect.any(String), errorCode: null }] });
      const campaignId = confirmed.items[0]!.targetId!;
      const made = await t.prisma.campaign.findUniqueOrThrow({ where: { id: campaignId }, select: { goal: true, conversation: { select: { id: true } }, plan: { select: { status: true } }, tasks: { orderBy: { position: "asc" }, select: { role: true, what: true, status: true } } } });
      expect(made).toEqual({ goal: "Spring sale", conversation: { id: chat.id }, plan: { status: "approved" }, tasks: [{ role: "social", what: "A page for the sale", status: "queued" }, { role: "social", what: "Three posts", status: "waiting" }] });
      expect((await a.browser.post(`${base(a)}/proposals/${id}/confirm`).expect(409)).body.errorCode).toBe("proposal_decided");
      expect((await a.browser.post(`${base(a)}/proposals/${id}/dismiss`).expect(409)).body.errorCode).toBe("proposal_decided");
      expect(await t.prisma.campaign.count()).toBe(1);
      // The chat shows the card as it ended.
      const read = (await a.browser.get(`${base(a)}/conversations/${chat.id}`).expect(200)).body.data;
      expect(read.conversation.campaignId).toBe(campaignId);
      expect(read.messages[1].proposals[0]).toMatchObject({ status: "confirmed", items: [{ state: "started", targetId: campaignId }] });
    });

    it("a card in a chat whose campaign is approved changes it: only the task it names is replaced, and nothing is planned twice", async () => {
      await saveSettings();
      const a = await account();
      const { chat, cards } = await proposed(a, campaignWork);
      const campaignId = (await confirm(a, cards[0]!.id)).items[0]!.targetId!;
      const tasks = () => t.prisma.campaignTask.findMany({ where: { campaignId }, orderBy: { position: "asc" }, select: { id: true, what: true, status: true } });
      const [page, posts] = await tasks();
      await a.browser.post(`${base(a)}/conversations/${chat.id}/messages`, { content: `Change it ${work({ kind: "campaign", goal: "Spring sale", tasks: [{ role: "social", what: "Two posts", brief: { posts: 2 }, changes: posts!.id }] })}` }).expect(201);
      const card = ((await reply(a.browser, `${base(a)}/conversations/${chat.id}`)).at(-1)!.data.proposals as Card[])[0]!;
      expect(card).toMatchObject({ status: "open", notes: expect.arrayContaining(["changes_approved"]), items: [{ payload: { tasks: [{ what: "Two posts", brief: { posts: 2 }, changes: posts!.id }] } }] });
      expect(await confirm(a, card.id)).toMatchObject({ status: "confirmed", items: [{ state: "started", target: "campaign", targetId: campaignId }] });
      expect((await tasks()).map((task) => [task.what, task.status])).toEqual([[page!.what, "queued"], [posts!.what, "cancelled"], ["Two posts", "waiting"]]);
      // Changed since: the task it names was replaced already.
      await a.browser.post(`${base(a)}/conversations/${chat.id}/messages`, { content: `Again ${work({ kind: "campaign", goal: "Spring sale", tasks: [{ role: "social", what: "One post", brief: { posts: 1 }, changes: posts!.id }] })}` }).expect(201);
      const late = ((await reply(a.browser, `${base(a)}/conversations/${chat.id}`)).at(-1)!.data.proposals as Card[])[0]!;
      expect(await confirm(a, late.id)).toMatchObject({ status: "failed", items: [{ state: "refused", errorCode: "plan_changed" }] });
      expect(await tasks()).toHaveLength(3);
    });

    it("an item that is refused does not stop the others: the work is partial, confirming again tries only what did not start, and Not now leaves the rest", async () => {
      await saveSettings();
      const a = await account();
      // The workspace has no store yet: the page's own refusal. The campaign after it still starts.
      const { cards } = await proposed(a, work({ kind: "page", ...page }, { kind: "campaign", ...campaign }));
      const id = cards[0]!.id;
      const first = await confirm(a, id);
      expect(first).toMatchObject({
        status: "partial",
        canConfirm: true,
        items: [
          { kind: "page", state: "refused", errorCode: "store_not_set_up", target: null, targetId: null },
          { kind: "campaign", state: "started", target: "campaign", errorCode: null },
        ],
      });
      expect(await t.prisma.chatProposal.findUniqueOrThrow({ where: { id }, select: { status: true, decidedAt: true } })).toEqual({ status: "partial", decidedAt: null });
      // Again: the campaign is not started a second time.
      const second = await confirm(a, id);
      expect(second).toMatchObject({ status: "partial", items: [{ state: "refused", errorCode: "store_not_set_up" }, { state: "started", targetId: first.items[1]!.targetId }] });
      expect(await t.prisma.campaign.count()).toBe(1);
      expect(await t.prisma.storePage.count()).toBe(0);
      // Not now: what started stays, the rest is left, and the work is decided.
      expect((await a.browser.post(`${base(a)}/proposals/${id}/dismiss`).expect(200)).body.data).toMatchObject({ status: "confirmed", items: [{ state: "refused" }, { state: "started" }] });
      expect((await a.browser.post(`${base(a)}/proposals/${id}/confirm`).expect(409)).body.errorCode).toBe("proposal_decided");
    });

    it("is dismissed by anyone; a work that holds the site's or a page's item is confirmed only by the owner and admins; a work no item of which started is failed and can be tried again", async () => {
      await saveSettings();
      const a = await account();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const { chat, cards } = await proposed(a, work({ kind: "campaign", ...campaign }, { kind: "page", ...page }));
      const seen = (await member.browser.get(`${base(a)}/conversations/${chat.id}`).expect(200)).body.data;
      expect(seen.messages[1].proposals[0]).toMatchObject({ canConfirm: false, items: [{ kind: "campaign" }, { kind: "page" }] });
      // Refused whole: the campaign beside the page does not start for a member either.
      expect((await member.browser.post(`${base(a)}/proposals/${cards[0]!.id}/confirm`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.put(`${base(a)}/proposals/${cards[0]!.id}/items/0`, { payload: campaign }).expect(403)).body.errorCode).toBe("forbidden");
      expect(await t.prisma.campaign.count()).toBe(0);
      // A work with no such item is anyone's to confirm.
      const own = await proposed(a, campaignWork, member.browser);
      expect(own.cards[0]).toMatchObject({ canConfirm: true });

      // The page alone: its own refusal, kept on its item.
      const alone = (await proposed(a, work({ kind: "page", ...page }))).cards[0]!.id;
      expect(await confirm(a, alone)).toMatchObject({ status: "failed", items: [{ state: "refused", errorCode: "store_not_set_up" }] });
      expect(await confirm(a, alone)).toMatchObject({ status: "failed" });
      // Not now: nothing is made.
      expect((await member.browser.post(`${base(a)}/proposals/${alone}/dismiss`).expect(200)).body.data).toMatchObject({ status: "dismissed" });
      expect(await t.prisma.storePage.count()).toBe(0);
      // Another workspace's proposal is not found.
      const other = await fx.account("owner-2@example.test");
      await other.browser.post(`/v1/workspaces/${other.workspaces[0]!.id}/chat/proposals/${alone}/confirm`).expect(404);
    });

    it("an item is changed before it starts, checked by its kind; one that started, and a decided work, cannot be changed", async () => {
      await saveSettings();
      const a = await account();
      const { cards } = await proposed(a, work({ kind: "page", ...page }, { kind: "campaign", ...campaign }));
      const id = cards[0]!.id;
      const item = (at: number) => `${base(a)}/proposals/${id}/items/${at}`;
      const changed = (await a.browser.put(item(1), { payload: { goal: "Summer sale", tasks: [{ role: "social", what: "Five posts" }] } }).expect(200)).body.data;
      expect(changed).toMatchObject({ status: "open", items: [{ kind: "page", payload: page }, { kind: "campaign", payload: { goal: "Summer sale", tasks: [{ role: "social", what: "Five posts" }] } }] });
      expect((await a.browser.put(item(1), { payload: { goal: "", tasks: [] } }).expect(400)).body.errorCode).toBe("validation_failed");
      await a.browser.put(item(1), { payload: { goal: "x", tasks: [{ role: "chat", what: "Plan" }] } }).expect(400);
      await a.browser.put(item(2), { payload: page }).expect(404);
      const confirmed = await confirm(a, id);
      expect(await t.prisma.campaign.findUniqueOrThrow({ where: { id: confirmed.items[1]!.targetId! }, select: { goal: true } })).toEqual({ goal: "Summer sale" });
      // The page was refused (no store yet): it can still be changed, and waits again. The campaign started: it cannot.
      expect(confirmed.status).toBe("partial");
      expect((await a.browser.put(item(0), { payload: { ...page, title: "Gift sets" } }).expect(200)).body.data).toMatchObject({ status: "partial", items: [{ state: "waiting", payload: { title: "Gift sets" } }, { state: "started" }] });
      expect((await a.browser.put(item(1), { payload: campaign }).expect(409)).body.errorCode).toBe("proposal_decided");
      await a.browser.post(`${base(a)}/proposals/${id}/dismiss`).expect(200);
      expect((await a.browser.put(item(0), { payload: page }).expect(409)).body.errorCode).toBe("proposal_decided");
    });

    it("a proposal kept before the work held items still reads, as its one item, and still confirms", async () => {
      await saveSettings();
      const a = await account();
      const { chat } = await proposed(a, "");
      const now = new Date();
      const message = await t.prisma.chatMessage.create({ data: { conversationId: chat.id, role: "assistant", content: "Here is the plan.", status: "complete", createdAt: now }, select: { id: true } });
      const stored = { messageId: message.id, workspaceId: a.workspaceId, createdAt: now };
      const open = await t.prisma.chatProposal.create({ data: { ...stored, kind: "campaign", payload: campaign }, select: { id: true } });
      await t.prisma.chatProposal.create({ data: { ...stored, kind: "page", payload: page, status: "failed", errorCode: "store_not_set_up" } });
      await t.prisma.chatProposal.create({ data: { ...stored, kind: "product_work", payload: { make: "shots", fileIds: ["0e000000-0000-4000-8000-000000000001"], note: "" }, status: "confirmed", result: { target: "product_work", id: "0e000000-0000-4000-8000-000000000002" } } });
      const read = (await a.browser.get(`${base(a)}/conversations/${chat.id}`).expect(200)).body.data.messages.at(-1).proposals as Card[];
      expect(read).toMatchObject([
        { id: open.id, status: "open", canConfirm: true, items: [{ kind: "campaign", role: "chat", payload: campaign, ...waiting }] },
        { status: "failed", items: [{ kind: "page", role: "web", state: "refused", errorCode: "store_not_set_up" }] },
        { status: "confirmed", items: [{ kind: "product_work", role: "designer", state: "started", target: "product_work", targetId: "0e000000-0000-4000-8000-000000000002" }] },
      ]);
      const confirmed = await confirm(a, open.id);
      expect(confirmed).toMatchObject({ status: "confirmed", items: [{ kind: "campaign", state: "started", target: "campaign" }] });
      expect(await t.prisma.campaign.count()).toBe(1);
      expect((await a.browser.post(`${base(a)}/proposals/${open.id}/confirm`).expect(409)).body.errorCode).toBe("proposal_decided");
    });

    it("tells the model how to hand work over, and only the kinds that are on", async () => {
      await saveSettings();
      const a = await account();
      await t.setFlag("site_pages", false);
      const model = t.app.get<SimulatedTextModel>(TEXT_MODEL);
      const { cards } = await proposed(a, work({ kind: "page", ...page }, { kind: "video_work", fileIds: ["0e000000-0000-4000-8000-000000000001"] }));
      const system = model.requests.at(-1)!.turns[0]!.content;
      expect(system).toContain("```proposal work");
      expect(system).toContain("- campaign:");
      expect(system).toContain("- site_fill:");
      expect(system).not.toContain("- page:");
      // Videos are behind their own switch: off, the model is not told of them, and an item of one is not kept.
      expect(system).not.toContain("- video_work:");
      expect(cards).toEqual([nothingOf("part")]);
      await t.setFlag("ai_video", true);
      await proposed(a, "");
      expect(model.requests.at(-1)!.turns[0]!.content).toContain("- video_work:");
    });
  });

  describe("a campaign's chat", () => {
    it("takes a message, streams the reply, saves both and charges what the reply cost", async () => {
      await saveSettings();
      const a = await account();
      expect((await a.browser.get(a.campaigns).expect(200)).body.data).toEqual({ replies: "open", role: "chat", briefReady: true, pictures: true, maxPictures: 4, voice: true, campaigns: [] });

      const started = await startChat(a.browser, a.workspaceId, { content: "  Ideas for spring  " });
      expect(started.title).toBe("Ideas for spring");
      const events = await reply(a.browser, `${a.chat}/${started.id}`);
      const texts = events.filter((e) => e.event === "text").map((e) => e.data.text).join("");
      expect(texts).toBe("Test reply: Ideas for spring");
      const done = events.at(-1)!;
      expect(done.event).toBe("done");
      expect(done.data).toMatchObject({ role: "assistant", status: "complete", content: texts });

      const saved = await t.prisma.chatMessage.findFirstOrThrow({ where: { role: "assistant" } });
      // Tokens priced at $1 per million each way: one micro-USD a token.
      const cost = saved.inputTokens! + saved.outputTokens!;
      expect(saved).toMatchObject({ provider: "simulated", model: "simulated-chat", costMicroUsd: cost, credits: Math.max(1, Math.ceil(cost / SETTINGS.creditMicroUsd)) });
      expect(done.data.credits).toBe(saved.credits);
      const balance = await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } });
      expect(balance.monthly).toBe(CREDITS - saved.credits!);
      const kinds = (await t.prisma.creditEntry.findMany({ orderBy: { at: "asc" } })).map((e) => e.kind);
      expect(kinds).toEqual(["held", "settled"]);

      const detail = (await a.browser.get(`${a.chat}/${started.id}`).expect(200)).body.data;
      expect(detail.messages.map((m: { role: string }) => m.role)).toEqual(["user", "assistant"]);
      expect(detail.messages[0]).toMatchObject({ authorName: "Test Owner", credits: null });
      // The campaign carries what its replies used.
      expect((await a.browser.get(`${a.campaigns}/${started.campaignId}`).expect(200)).body.data).toMatchObject({ creditsUsed: saved.credits, summary: "" });
    });

    it("answers a reply's closing options apart from its text, and only for a complete reply", async () => {
      await saveSettings();
      const a = await account();
      const started = await startChat(a.browser, a.workspaceId, { content: "Ideas for spring" });
      const asked = "What should lead?\n\n>> Quality\n>> The new brand";
      const at = (ms: number) => new Date(t.clock.now().getTime() + ms);
      await t.prisma.chatMessage.createMany({
        data: [
          { conversationId: started.id, role: "assistant", content: asked, status: "complete", createdAt: at(1) },
          { conversationId: started.id, role: "user", content: "Pick.\n>> A\n>> B", createdAt: at(2) },
          { conversationId: started.id, role: "assistant", content: asked, status: "stopped", createdAt: at(3) },
        ],
      });
      const messages = (await a.browser.get(`${a.chat}/${started.id}`).expect(200)).body.data.messages;
      expect(messages.map((m: { content: string; choices: string[] }) => [m.content, m.choices])).toEqual([
        ["Ideas for spring", []],
        ["What should lead?", ["Quality", "The new brand"]],
        // A person's own message, and a reply stopped half way, are shown as written.
        ["Pick.\n>> A\n>> B", []],
        [asked, []],
      ]);
      // The row keeps the options, so the model reads its own question.
      expect((await t.prisma.chatMessage.findFirstOrThrow({ where: { status: "complete", role: "assistant" } })).content).toBe(asked);
    });

    it("gives a question asked without answers to pick its answers, by one more call charged with the reply; one that gets none stays as it was", async () => {
      await saveSettings();
      const a = await account();
      const sent: string[] = [];
      const spy = jest.spyOn(t.app.get<SimulatedTextModel>(TEXT_MODEL), "stream");
      const writes = (writing: string) =>
        spy.mockImplementationOnce(async function* (request) {
          sent.push(request.turns.at(-1)!.content);
          yield { type: "start", taskId: "task-1" };
          yield { type: "text", text: writing };
          yield { type: "done", finish: "stop", usage: { inputTokens: 10, outputTokens: 10, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null } };
        });
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Make an offer" });
      writes("What is the offer?");
      writes(">> 10% off everything\n>> Free delivery this week");
      const done = (await reply(a.browser, `${a.chat}/${id}`)).at(-1)!.data;
      expect(done).toMatchObject({ status: "complete", content: "What is the offer?", choices: ["10% off everything", "Free delivery this week"] });
      expect(sent[1]).toContain("gives no answers to pick from");
      const calls = await t.prisma.aiCall.findMany({ where: { action: "chat.reply" } });
      expect(calls).toHaveLength(2);
      expect(done.credits).toBe(calls.reduce((sum, call) => sum + call.credits, 0));

      await a.browser.post(`${a.chat}/${id}/messages`, { content: "Hm" }).expect(201);
      writes("On which product?");
      writes("Any of them.");
      expect((await reply(a.browser, `${a.chat}/${id}`)).at(-1)!.data).toMatchObject({ status: "complete", content: "On which product?", choices: [] });
      spy.mockRestore();
    });

    it("sends earlier messages with a new one, and refuses a second reply to the same message", async () => {
      await saveSettings();
      const a = await account();
      const { id } = await startChat(a.browser, a.workspaceId, { content: "First" });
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
      const { id } = await startChat(a.browser, a.workspaceId, { content: "+unavailable" });
      const events = await reply(a.browser, `${a.chat}/${id}`);
      expect(events.at(-1)?.data).toMatchObject({ status: "failed", credits: 0 });
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(CREDITS);
    });

    it("stopping a reply keeps what was written and charges it", async () => {
      await saveSettings();
      const a = await account();
      const { id } = await startChat(a.browser, a.workspaceId, { content: "one two three four five" });
      const membership = { memberId: a.ownerMember.id, accountId: a.accountId, role: "owner" as const, workspaceId: a.workspaceId };
      const chats = t.app.get(Chats);
      const started = await chats.reply(membership, id);
      const message = await started.run(() => void t.app.get(RunningReplies).stop(id));
      expect(message).toMatchObject({ status: "stopped", content: "Test" });
      expect(message.credits).toBeGreaterThan(0);
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(CREDITS - message.credits!);
    });

    it("is shared by everyone who can open the workspace; only who started it, or managers, delete it", async () => {
      await saveSettings();
      const a = await account();
      const m = await fx.member(a.accountId, [a.workspaceId]);
      const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id], "member-2@example.test");
      const { id, campaignId } = await startChat(a.browser, a.workspaceId, { content: "Owner's question" });
      expect((await m.browser.get(a.campaigns).expect(200)).body.data.campaigns).toMatchObject([{ id: campaignId, canDelete: false }]);
      await outsider.browser.get(a.campaigns).expect(404);
      await outsider.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/chat/conversations/${id}`).expect(404);
      expect((await m.browser.delete(`${a.campaigns}/${campaignId}`).expect(403)).body.errorCode).toBe("forbidden");
      await a.browser.delete(`${a.campaigns}/${campaignId}`).expect(204);
      expect(await t.prisma.chatConversation.count()).toBe(0);
      expect(await t.prisma.chatMessage.count()).toBe(0);
    });
  });

  describe("campaigns", () => {
    const model = () => t.app.get<SimulatedTextModel>(TEXT_MODEL);
    const said = async (a: { browser: Browser; chat: string }, id: string, content: string) => {
      await a.browser.post(`${a.chat}/${id}/messages`, { content }).expect(201);
      return reply(a.browser, `${a.chat}/${id}`);
    };

    beforeEach(() => {
      model().requests.length = 0;
    });

    it("starts from a goal with an empty chat, named after the goal, and is listed newest first", async () => {
      await saveSettings();
      const a = await account();
      const first = (await a.browser.post(a.campaigns, { goal: "  Winter launch:\n push the gift sets  " }).expect(201)).body.data;
      expect(first).toMatchObject({ title: "Winter launch: push the gift sets", goal: "Winter launch:\n push the gift sets", summary: "", creditsUsed: 0, startedByName: "Test Owner", canDelete: true, conversationId: expect.any(String) });
      expect((await a.browser.get(`${a.chat}/${first.conversationId}`).expect(200)).body.data).toMatchObject({ conversation: { id: first.conversationId, title: first.title }, messages: [] });
      t.clock.advance(60_000);
      const second = (await a.browser.post(a.campaigns, { goal: "Ramadan offers" }).expect(201)).body.data;
      const ids = async () => (await a.browser.get(a.campaigns).expect(200)).body.data.campaigns.map((c: { id: string }) => c.id);
      expect(await ids()).toEqual([second.id, first.id]);
      // A message moves its campaign to the top.
      t.clock.advance(60_000);
      await a.browser.post(`${a.chat}/${first.conversationId}/messages`, { content: "Hello" }).expect(201);
      expect(await ids()).toEqual([first.id, second.id]);
      expect((await a.browser.get(`${a.campaigns}/${first.id}`).expect(200)).body.data).toEqual((await a.browser.get(a.campaigns).expect(200)).body.data.campaigns[0]);
      await a.browser.get(`${a.campaigns}/0e1f2a3b-4c5d-4a6b-9c7d-8a1d2c3b4e5f`).expect(404);
    });

    it("needs the workspace prepared: no campaign starts, and no reply is written, while the brief is incomplete", async () => {
      await saveSettings();
      const a = await account();
      const other = `/v1/workspaces/${a.workspaces[1]!.id}/campaigns`;
      expect((await a.browser.get(other).expect(200)).body.data).toMatchObject({ briefReady: false, campaigns: [] });
      expect((await a.browser.post(other, { goal: "Launch" }).expect(409)).body.errorCode).toBe("brief_incomplete");
      expect(await t.prisma.campaign.count()).toBe(0);

      // The brief loses its only product after a campaign started: its chat stays readable, replies wait.
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Hello" });
      await t.prisma.briefProduct.deleteMany();
      expect((await refused(a.browser, `${a.chat}/${id}`, 409)).errorCode).toBe("brief_incomplete");
      await a.browser.get(`${a.chat}/${id}`).expect(200);
      expect(await t.prisma.creditEntry.count()).toBe(0);
    });

    it("the team reads the brief, the goal and the messages; the system turn is the same from reply to reply", async () => {
      await saveSettings();
      const a = await account();
      const { id } = await startCampaign(a.browser, a.workspaceId, "Sell the gift sets");
      await said(a, id, "Ideas");
      const first = model().requests.at(-1)!;
      expect(first.turns.map((turn) => turn.role)).toEqual(["system", "user", "user"]);
      // The brand's name goes first in the brief: the workspace's, as none was given.
      expect(first.turns[1]!.content.startsWith(`BRAND BRIEF\nBrand name: ${a.workspaces[0]!.name}\n`)).toBe(true);
      expect(first.turns[1]!.content).toContain("Handmade leather bags");
      expect(first.turns[1]!.content).toContain("Classic tote");
      // Nothing of the business is in the system turn: it is the same text for every one, so the provider's cache holds it once.
      expect(first.turns[0]!.content).not.toContain("BRAND BRIEF");
      expect(first.turns[0]!.content).not.toContain(a.workspaces[0]!.name);
      // The day it is comes with every reply, after the system turn, so that one stays the same (and in the provider's cache).
      expect(first.turns[1]!.content.endsWith(`\n\n${todayNote(t.clock.now())}\n\n${NOTHING_WAITS}\n\n[Campaign goal]\nSell the gift sets`)).toBe(true);
      expect(first.turns[0]!.content).not.toContain("[Today]");
      expect(written(first.turns[2])).toBe("Ideas");
      // Told with the message, so the system turn stays the same: the reply is in the message's language.
      expect(first.turns[2]!.content).toContain("[Reply to this in English: this message is in English");


      await said(a, id, "More");
      const second = model().requests.at(-1)!;
      expect(second.turns[0]).toEqual(first.turns[0]);
      expect(second.turns.slice(2).map(written)).toEqual(["Ideas", "Test reply: Ideas", "More"]);
    });

    it("messages past the last eight are read whole until four exchanges have left, then one summary carries them all, charged once", async () => {
      await saveSettings();
      const a = await account();
      const { id, campaignId } = await startCampaign(a.browser, a.workspaceId, "Sell the gift sets");
      for (const n of [1, 2, 3, 4, 5, 6, 7]) await said(a, id, `Message ${n}`);
      // Three exchanges left the last eight messages: no summary was asked for, so all of them are still read.
      expect(await t.prisma.aiCall.count({ where: { action: "chat.summary" } })).toBe(0);
      expect((await t.prisma.chatConversation.findUniqueOrThrow({ where: { id } })).summary).toBe("");

      await said(a, id, "Message 8");
      const replyAsk = model().requests.at(-2)!;
      expect(replyAsk.turns.slice(2).map(written)).toEqual([...[1, 2, 3, 4, 5, 6, 7].flatMap((n) => [`Message ${n}`, `Test reply: Message ${n}`]), "Message 8"]);
      const summaryAsk = model().requests.at(-1)!;
      expect(summaryAsk.turns[1]!.content).toContain("[Current summary]\n(none yet)");
      for (const n of [1, 2, 3, 4]) expect(summaryAsk.turns[1]!.content).toContain(`Business: Message ${n}\n\nTeam: Test reply: Message ${n}`);
      expect(summaryAsk.turns[1]!.content).not.toContain("Message 5");

      const campaign = await t.prisma.campaign.findUniqueOrThrow({ where: { id: campaignId } });
      // The working summary is the chat's (plan 15); what it cost is the campaign's.
      const chat = await t.prisma.chatConversation.findUniqueOrThrow({ where: { id } });
      expect(chat.summary).toMatch(/^Test reply: \[Campaign goal\]/);
      // Found by what it says, not by its place: under the test's still clock a message and its reply share a time, so "the second by time" is not one fixed row.
      const lastIn = await t.prisma.chatMessage.findFirstOrThrow({ where: { conversationId: id, role: "assistant", content: "Test reply: Message 4" } });
      expect(chat.summarizedThroughId).toBe(lastIn.id);
      const calls = await t.prisma.aiCall.findMany({ where: { workspaceId: a.workspaceId } });
      expect(calls.filter((call) => call.action === "chat.summary")).toHaveLength(1);
      expect(campaign.creditsUsed).toBe(calls.reduce((sum, call) => sum + call.credits, 0));
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(CREDITS - campaign.creditsUsed);

      // The next reply reads the summary with the goal, and only the messages it does not hold; the next summary takes the four exchanges that left since.
      await said(a, id, "Message 9");
      expect(model().requests.at(-1)!.turns[1]!.content.endsWith(`\n\n[Campaign goal]\nSell the gift sets\n\n[Summary of the conversation so far]\n${chat.summary}`)).toBe(true);
      expect(written(model().requests.at(-1)!.turns[2])).toBe("Message 5");
      // Room for the rest: the simulated summary repeats everything it was asked, so it grows as no real one does.
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { packs: 10_000 } });
      for (const n of [10, 11, 12]) await said(a, id, `Message ${n}`);
      expect(await t.prisma.aiCall.count({ where: { action: "chat.summary" } })).toBe(2);
      // The simulated summary repeats what it was asked, so the new messages are what follows the last heading.
      const asked = model().requests.at(-1)!.turns[1]!.content;
      const [current, added] = [asked.slice(0, asked.lastIndexOf("[New messages]")), asked.slice(asked.lastIndexOf("[New messages]"))];
      expect(current).toContain(`[Current summary]\n${chat.summary}`);
      for (const n of [5, 6, 7, 8]) expect(added).toContain(`Business: Message ${n}`);
      expect(added).not.toContain("Business: Message 4");
    });

    it("a summary that cannot be written does not fail the reply, and is written after the next exchange", async () => {
      await saveSettings();
      const a = await account();
      const { id, campaignId } = await startCampaign(a.browser, a.workspaceId, "+unavailable-summary");
      for (const n of [1, 2, 3, 4, 5, 6, 7]) await said(a, id, `Message ${n}`);
      await t.prisma.campaign.update({ where: { id: campaignId }, data: { goal: "+unavailable" } });
      const events = await said(a, id, "Message 8");
      expect(events.at(-1)?.data).toMatchObject({ status: "complete" });
      expect(await t.prisma.chatConversation.findUniqueOrThrow({ where: { id } })).toMatchObject({ summary: "", summarizedThroughId: null });

      await t.prisma.campaign.update({ where: { id: campaignId }, data: { goal: "Sell" } });
      await said(a, id, "Message 9");
      // Read whole meanwhile: the reply had every message the summary did not hold.
      expect(written(model().requests.at(-2)!.turns[2])).toBe("Message 1");
      const summary = model().requests.at(-1)!.turns[1]!.content;
      expect(summary).toContain("Business: Message 1");
      expect(summary).toContain("Business: Message 5");
      expect((await t.prisma.chatConversation.findUniqueOrThrow({ where: { id } })).summary).not.toBe("");
    });

    it("anyone who can open the workspace corrects the summary, up to 300 words; who started it deletes it", async () => {
      await saveSettings();
      const a = await account();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id], "member-2@example.test");
      const { id, campaignId } = await startCampaign(member.browser, a.workspaceId, "Sell the gift sets");
      const path = `${a.campaigns}/${campaignId}`;
      expect((await member.browser.put(`${path}/summary`, { summary: "  Goal: sell before the holidays.\nDecisions: none yet.  " }).expect(200)).body.data.summary).toBe("Goal: sell before the holidays.\nDecisions: none yet.");
      const tooLong = (await a.browser.put(`${path}/summary`, { summary: Array.from({ length: 301 }, () => "word").join(" ") }).expect(400)).body;
      expect(tooLong).toMatchObject({ errorCode: "validation_failed", details: [{ field: "summary", rule: "maxWords" }] });
      await outsider.browser.put(`${path}/summary`, { summary: "Mine" }).expect(404);
      await a.browser.put(`/v1/workspaces/${a.workspaces[1]!.id}/campaigns/${campaignId}/summary`, { summary: "Wrong place" }).expect(404);

      // The team reads it as the person left it.
      await said(a, id, "Ideas");
      expect(model().requests.at(-1)!.turns[1]!.content).toContain("[Summary of the conversation so far]\nGoal: sell before the holidays.");
      expect((await a.browser.put(`${path}/summary`, { summary: "" }).expect(200)).body.data.summary).toBe("");

      await member.browser.delete(path).expect(204);
      await member.browser.delete(path).expect(404);
      expect(await t.prisma.chatMessage.count()).toBe(0);
    });
  });

  describe("pictures", () => {
    const model = () => t.app.get<SimulatedTextModel>(TEXT_MODEL);
    const png = (r: number) => sharp({ create: { width: 1_200, height: 600, channels: 3, background: { r, g: 60, b: 20 } } }).png().toBuffer();

    beforeEach(async () => {
      await t.setFlag("brand_assets", true);
      model().ratesNow = SIMULATED_RATES;
      model().requests.length = 0;
    });

    async function withFiles(count = 2) {
      await saveSettings();
      const a = await account();
      const files = `/v1/workspaces/${a.workspaceId}/files`;
      const ids: string[] = [];
      for (let i = 0; i < count; i++) ids.push((await a.browser.upload(files, { kind: "photo" }, { bytes: await png(40 * i + 10), name: `tote-${i + 1}.png`, type: "image/png" }).expect(201)).body.data.id);
      return { ...a, files, ids };
    }

    const work = (...items: Array<Record<string, unknown>>) => "```proposal work " + JSON.stringify({ items }) + " ```";
    type Item = { kind: string; role: string | null; payload: Record<string, unknown>; state: string; target: string | null; targetId: string | null; errorCode: string | null };
    type Card = { id: string; status: string; items: Item[] };

    it("a work names only pictures the person sent in its chat: any other id is left out, an item left with no picture is dropped, and a work of only such items is no card", async () => {
      for (const flag of ["agents", "sites", "ai_media", "ai_video"]) await t.setFlag(flag, true);
      const a = await withFiles();
      // Two replies told of every kind of work, a video's sound included, hold more than CREDITS.
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: CREDITS * 10 } });
      const [sent, elsewhere] = a.ids as [string, string];
      const madeUp = "0e000000-0000-4000-8000-000000000000";
      const drafts = { kind: "product_drafts", items: [{ words: "A tote, 450 EGP", fileIds: [sent, elsewhere, madeUp] }] };
      const shots = (fileIds: string[]) => ({ kind: "product_work", make: "shots", fileIds, note: "On a shelf" });
      const video = (fileIds: string[]) => ({ kind: "video_work", fileIds, note: "Slow and calm" });
      // One picture is sent here; the other is the workspace's, but was never sent in this chat.
      // A chat of its own: the message is longer than a campaign's goal may be.
      const { id } = (await a.browser.post(a.chat, { content: `Add it ${work(drafts, shots([elsewhere]), shots([sent, madeUp]), video([elsewhere]), video([madeUp, sent]))}`, fileIds: [sent] }).expect(201)).body.data.conversation as { id: string };
      const done = (await reply(a.browser, `${a.chat}/${id}`)).at(-1)!;
      expect((done.data.proposals as Card[]).map((card) => card.items.map((item) => [item.kind, item.role, item.payload]))).toEqual([
        [
          ["product_drafts", "store", { items: [{ words: "A tote, 450 EGP", fileIds: [sent] }] }],
          ["product_work", "designer", { make: "shots", fileIds: [sent], note: "On a shelf" }],
          // A video written the way it was before storyboards (its pictures in "fileIds") is read as one: a scene per picture.
          ["video_work", "video", { shape: "tall", loop: false, note: "Slow and calm", scenes: [{ kind: "picture", fileId: sent, picture: null, line: "" }], sound: SOUND_BY_DEFAULT, on: ON_BY_DEFAULT }],
        ],
      ]);

      // With no picture of this chat at all, neither is an item, and a work of nothing is not kept: a picture is never drawn from words or taken from elsewhere.
      await a.browser.post(`${a.chat}/${id}/messages`, { content: `And this ${work(shots([]), shots([elsewhere]), video([madeUp]))}` }).expect(201);
      expect((await reply(a.browser, `${a.chat}/${id}`)).at(-1)!.data.proposals).toEqual([nothingOf("part")]);
      expect(await t.prisma.chatProposal.count({ where: { status: "open" } })).toBe(1);
    });

    it("a work of two roles starts both, each through its own service; a video refused while its switch is off starts when the work is confirmed again, and nothing starts twice", async () => {
      for (const flag of ["agents", "ai_media", "ai_video"]) await t.setFlag(flag, true);
      const a = await withFiles();
      const [first, second] = a.ids as [string, string];
      const proposals = `/v1/workspaces/${a.workspaceId}/chat/proposals`;
      const items = [{ kind: "product_work", make: "shots", fileIds: [first], note: "On a shelf" }, { kind: "video_work", fileIds: [second, first], shape: "square" }];
      const { id } = await startChat(a.browser, a.workspaceId, { content: `Shots and a video ${work(...items)}`, fileIds: [first, second] });
      const card = ((await reply(a.browser, `${a.chat}/${id}`)).at(-1)!.data.proposals as Card[])[0]!;
      expect(card.items.map((item) => [item.kind, item.role, item.state])).toEqual([["product_work", "designer", "waiting"], ["video_work", "video", "waiting"]]);

      // The switch goes off between the proposal and the confirmation: the video's own refusal, and the shots still start.
      await t.setFlag("ai_video", false);
      const partly = (await a.browser.post(`${proposals}/${card.id}/confirm`).expect(200)).body.data as Card;
      expect(partly).toMatchObject({ status: "partial", items: [{ state: "started", target: "product_work", targetId: expect.any(String) }, { state: "refused", errorCode: "ai_video_closed" }] });
      expect(await t.prisma.campaignTask.findMany({ select: { role: true, make: true } })).toEqual([{ role: "designer", make: "shots" }]);

      await t.setFlag("ai_video", true);
      const whole = (await a.browser.post(`${proposals}/${card.id}/confirm`).expect(200)).body.data as Card;
      expect(whole).toMatchObject({ status: "confirmed", items: [{ state: "started", targetId: partly.items[0]!.targetId }, { state: "started", target: "video_work", targetId: expect.any(String), errorCode: null }] });
      const tasks = await t.prisma.campaignTask.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, role: true, make: true, format: true, sourceFileIds: true, campaignId: true } });
      expect(tasks).toEqual([
        { id: whole.items[0]!.targetId, role: "designer", make: "shots", format: null, sourceFileIds: [first], campaignId: null },
        { id: whole.items[1]!.targetId, role: "video", make: "video", format: "square", sourceFileIds: [second, first], campaignId: null },
      ]);
      expect((await a.browser.post(`${proposals}/${card.id}/confirm`).expect(409)).body.errorCode).toBe("proposal_decided");
      expect(await t.prisma.campaignTask.count()).toBe(2);
    });

    it("a campaign carries its direction and what was decided for each task: shown on the card, changed there, and confirmed into a plan whose tasks hold them; work for a role that cannot work here is refused with why", async () => {
      for (const flag of ["agents", "ai_media", "ai_video"]) await t.setFlag(flag, true);
      const a = await withFiles(2);
      const [photo, elsewhere] = a.ids as [string, string];
      const proposals = `/v1/workspaces/${a.workspaceId}/chat/proposals`;
      const direction = "A warm winter evening at home.";
      const tasks = [
        { role: "social", what: "Three posts", brief: { posts: 3 } },
        { role: "designer", what: "Pictures for the posts", brief: { pictures: [{ shows: "The tote under the tree", photos: [photo, elsewhere], format: "tall", on: ["price"] }] } },
        { role: "video", what: "A reel", brief: { video: { shape: "tall", scenes: [{ kind: "product", photos: [photo, elsewhere], line: "By the tree" }, { kind: "picture", picture: 1, line: "The lights blink" }] } } },
      ];
      const { id } = (await a.browser.post(a.chat, { content: `Plan it ${work({ kind: "campaign", goal: "Winter gifts", direction, photos: [photo, elsewhere], tasks })}`, fileIds: [photo] }).expect(201)).body.data.conversation as { id: string };
      const done = (await reply(a.browser, `${a.chat}/${id}`)).at(-1)!;
      // The Team chat is told who can work in this workspace now, by the answer a plan uses: no store address, so no landing page.
      const system = t.app.get<SimulatedTextModel>(TEXT_MODEL).requests.at(-1)!.turns[0]!.content;
      expect(system).toContain("Give work only to these roles: social, designer, video.");
      expect(system).toContain("No landing page can be made here now, since the business's store has no address a page could open at: plan no page");
      expect(system).toContain("You decide the direction and every brief, and never leave one to a role");

      const card = (done.data.proposals as Card[])[0]!;
      const decided = {
        pictures: { pictures: [{ shows: "The tote under the tree", products: [{ name: null, photos: [photo] }], format: "tall", on: null }] },
        video: { video: { shape: "tall", loop: false, note: "", scenes: [{ kind: "product", photos: [photo], line: "By the tree", example: null }, { kind: "picture", fileId: null, picture: 1, line: "The lights blink" }], sound: SOUND_BY_DEFAULT, on: ON_BY_DEFAULT } },
      };
      // The card holds what the plan will: the direction, and each brief read by the one reader, naming only the photo sent in this chat.
      expect(card.items[0]!.payload).toEqual({ goal: "Winter gifts", direction, photos: [photo], tasks: [{ role: "social", what: "Three posts", brief: { posts: 3 } }, { role: "designer", what: "Pictures for the posts", brief: decided.pictures }, { role: "video", what: "A reel", brief: decided.video }] });

      // Changed on the card before confirming: the direction, and a picture's line.
      const changed = (await a.browser.put(`${proposals}/${card.id}/items/0`, { payload: { ...card.items[0]!.payload, direction: "Bright and playful.", tasks: [tasks[0], { ...tasks[1], brief: { pictures: [{ shows: "The tote on a table", products: [{ name: null, photos: [photo] }], format: "square" }] } }, { role: "video", what: "A reel", brief: decided.video }] } }).expect(200)).body.data as Card;
      expect(changed.items[0]!.payload).toMatchObject({ direction: "Bright and playful.", tasks: [{}, { brief: { pictures: [{ shows: "The tote on a table", format: "square" }] } }, { brief: decided.video }] });

      const confirmed = (await a.browser.post(`${proposals}/${card.id}/confirm`).expect(200)).body.data as Card;
      expect(confirmed).toMatchObject({ status: "confirmed", items: [{ state: "started", target: "campaign" }] });
      const plan = await t.prisma.campaignPlan.findFirstOrThrow({ select: { status: true, direction: true, tasks: { orderBy: { position: "asc" }, select: { id: true, role: true, status: true, waitsForId: true, format: true, brief: true, sourceFileIds: true } } } });
      expect(plan).toMatchObject({ status: "approved", direction: "Bright and playful." });
      const [posts, designer, video] = plan.tasks as [(typeof plan.tasks)[number], (typeof plan.tasks)[number], (typeof plan.tasks)[number]];
      expect([posts.role, designer.role, video.role]).toEqual(["social", "designer", "video"]);
      expect(designer).toMatchObject({ brief: { pictures: [{ shows: "The tote on a table", products: [{ name: null, photos: [photo] }], format: "square" }] }, sourceFileIds: [photo] });
      // A scene is the Designer's first picture: the video waits for that task. Its own photo is its product scene's.
      expect(video).toMatchObject({ status: "waiting", waitsForId: designer.id, format: "tall", brief: decided.video, sourceFileIds: [photo] });

      // A page where the store has no address, and a video while videos are off: the item is refused with the reason, and no campaign is started for it.
      const campaigns = await t.prisma.campaign.count();
      // Two more replies in a long chat: topped up, so this is about the refusals and not the balance.
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: CREDITS } });
      const refusal = async (task: object) => {
        await a.browser.post(`${a.chat}/${id}/messages`, { content: `And ${work({ kind: "campaign", goal: "One more", tasks: [task] })}` }).expect(201);
        const next = ((await reply(a.browser, `${a.chat}/${id}`)).at(-1)!.data.proposals as Card[])[0]!;
        return ((await a.browser.post(`${proposals}/${next.id}/confirm`).expect(200)).body.data as Card).items[0]!;
      };
      expect(await refusal({ role: "web", what: "A landing page" })).toMatchObject({ state: "refused", errorCode: "plan_page_unavailable" });
      await t.setFlag("ai_video", false);
      expect(await refusal({ role: "video", what: "A reel" })).toMatchObject({ state: "refused", errorCode: "plan_video_unavailable" });
      expect(await t.prisma.campaign.count()).toBe(campaigns);
    });

    it("a product scene is a video item that carries every choice the Team chat made: its scene, its scenes, its shape and the person's scene example; an example not sent in this chat is left out, and one with no scene written is no item", async () => {
      for (const flag of ["agents", "ai_media", "ai_video"]) await t.setFlag(flag, true);
      const a = await withFiles(3);
      const [photo, elsewhere, example] = a.ids as [string, string, string];
      const proposals = `/v1/workspaces/${a.workspaceId}/chat/proposals`;
      const scene = (more: object) => ({ kind: "video_work", from: "product", fileIds: [photo], note: "On a marble counter, morning light", shape: "wide", scenes: 2, ...more });
      // The Team chat is told that every choice is its own.
      const { id } = (await a.browser.post(a.chat, { content: `A video of it ${work(scene({ sceneFileId: example }), scene({ sceneFileId: elsewhere, scenes: 1 }), scene({ note: "" }), scene({ scenes: 4 }))}`, fileIds: [photo, example] }).expect(201)).body.data.conversation as { id: string };
      const done = (await reply(a.browser, `${a.chat}/${id}`)).at(-1)!;
      const system = t.app.get<SimulatedTextModel>(TEXT_MODEL).requests.at(-1)!.turns[0]!.content;
      expect(system).toContain("You decide everything about the video, and never leave a choice to the role");
      expect(system).toContain('what happens in each, which you write in its "line" every time');
      expect(system).toContain(`You write every scene's "line", under 200 characters (for a product scene the setting, never empty)`);
      expect(system).toContain(`{"kind": "product", "photos": [ids of the person's photos of the product]`);
      // A campaign's brief and the chat's own video name one storyboard, its sound and what is put on a piece: each is said once.
      for (const once of ["A video is written as its storyboard:", "A video's storyboard also says its sound:", '"on" is what is put on a piece after it is made', "A storyboard is built for what the piece must do.", "A product's photos are its references, and you check every one before you propose", "Every video follows four rules"]) expect(system.split(once).length - 1).toBe(1);
      const card = (done.data.proposals as Card[])[0]!;
      // Written the way a product scene was before storyboards, each is read as one: a product scene per scene asked for (three at most), each with the scene's words. The example sent here is kept; one of the workspace's that was not sent here is left out and its video still stands; no scene written is no item.
      const scenes = (count: number, kept: string | null) => Array.from({ length: count }, () => ({ kind: "product", photos: [photo], line: "On a marble counter, morning light", example: kept }));
      const board = (count: number, kept: string | null) => ({ shape: "wide", loop: false, note: "On a marble counter, morning light", scenes: scenes(count, kept), sound: SOUND_BY_DEFAULT, on: ON_BY_DEFAULT });
      expect(card.items.map((item) => [item.kind, item.role, item.payload])).toEqual([
        ["video_work", "video", board(2, example)],
        ["video_work", "video", board(1, null)],
        ["video_work", "video", board(3, null)],
      ]);

      // The storyboard is changed on the card before confirming: a scene removed, another's setting reworded, and a loop asked for, which starts with no music when its sound is not said.
      const changed = (await a.browser.put(`${proposals}/${card.id}/items/2`, { payload: { shape: "square", loop: true, scenes: [{ kind: "product", photos: [photo], line: "On dark stone" }] } }).expect(200)).body.data as Card;
      expect(changed.items[2]!.payload).toEqual({ shape: "square", loop: true, note: "", scenes: [{ kind: "product", photos: [photo], line: "On dark stone", example: null }], sound: { ...SOUND_BY_DEFAULT, music: { on: false, mood: "" } }, on: { logo: false, end: NO_END } });
      // A product scene with nothing said of its setting, or with a photo that was not sent in this chat, is not a storyboard.
      expect((await a.browser.put(`${proposals}/${card.id}/items/2`, { payload: { scenes: [{ kind: "product", photos: [photo] }] } }).expect(400)).body.errorCode).toBe("validation_failed");

      const confirmed = (await a.browser.post(`${proposals}/${card.id}/confirm`).expect(200)).body.data as Card;
      expect(confirmed).toMatchObject({ status: "confirmed", items: [{ state: "started", target: "video_work" }, { state: "started", target: "video_work" }, { state: "started", target: "video_work" }] });
      const tasks = await t.prisma.campaignTask.findMany({ orderBy: { createdAt: "asc" }, select: { role: true, make: true, format: true, sourceFileIds: true, what: true, brief: true } });
      expect(tasks.map((task) => ({ role: task.role, make: task.make, format: task.format, sourceFileIds: task.sourceFileIds, what: task.what }))).toEqual([
        { role: "video", make: "video", format: "wide", sourceFileIds: [photo, example], what: "On a marble counter, morning light" },
        { role: "video", make: "video", format: "wide", sourceFileIds: [photo], what: "On a marble counter, morning light" },
        { role: "video", make: "video", format: "square", sourceFileIds: [photo], what: "" },
      ]);
      // Each task holds the storyboard confirmed, in today's shape.
      expect(tasks.map((task) => (task.brief as { video: { loop: boolean; scenes: unknown[] } }).video)).toMatchObject([{ loop: false, scenes: scenes(2, example) }, { loop: false, scenes: scenes(1, null) }, { loop: true, scenes: [{ kind: "product", photos: [photo], line: "On dark stone", example: null }] }]);
    });

    it("a message points to files of the workspace; each picture is read once into words, a smaller copy of it, and the reply reads the words", async () => {
      const a = await withFiles();
      const started = await startChat(a.browser, a.workspaceId, { content: "Say which one sells better", fileIds: a.ids });
      const events = await reply(a.browser, `${a.chat}/${started.id}`);
      expect(events.at(-1)?.data).toMatchObject({ status: "complete", pictures: [] });

      // Two calls read the pictures, one each; the reply is sent no picture at all (plan 15).
      const [first, second, answered] = model().requests;
      expect(first!.images).toHaveLength(1);
      expect(second!.images).toHaveLength(1);
      expect(await sharp(first!.images![0]!.data).metadata()).toMatchObject({ format: "jpeg", width: 1_024, height: 512 });
      expect(answered!.images ?? []).toHaveLength(0);
      expect(answered!.turns.at(-1)?.content).toContain(`Say which one sells better\n\n[Pictures sent with this message, as words; a proposal names a picture by its file id]\n1. (file id ${a.ids[0]}) Test reply: Describe this picture.\n2. (file id ${a.ids[1]}) Test reply: Describe this picture.`);
      const calls = await t.prisma.aiCall.findMany({ orderBy: { createdAt: "asc" } });
      expect(calls.map((call) => [call.action, call.imageCount])).toEqual([["chat.picture", 1], ["chat.picture", 1], ["chat.reply", 0]]);
      // The words are kept with the message, and what reading them cost is part of the reply's credits.
      expect((await t.prisma.chatMessageFile.findMany({ orderBy: { position: "asc" } })).map((file) => file.description)).toEqual(["Test reply: Describe this picture.", "Test reply: Describe this picture."]);
      expect(events.at(-1)?.data.credits).toBe(calls.reduce((sum, call) => sum + call.credits, 0));
      // A later answer reads the kept words and reads no picture again.
      await a.browser.post(`${a.chat}/${started.id}/messages`, { content: "And the second" }).expect(201);
      await reply(a.browser, `${a.chat}/${started.id}`);
      expect(await t.prisma.aiCall.count({ where: { action: "chat.picture" } })).toBe(2);

      const detail = (await a.browser.get(`${a.chat}/${started.id}`).expect(200)).body.data;
      expect(detail.messages[0].content).toBe("Say which one sells better");
      expect(detail.messages[0].pictures).toEqual([
        { fileId: a.ids[0], name: "tote-1.png" },
        { fileId: a.ids[1], name: "tote-2.png" },
      ]);
      // Nothing was copied: the files are the two that were uploaded.
      expect(await t.prisma.workspaceFile.count({ where: { kind: "photo" } })).toBe(2);
    });

    it("a follow-up without pictures still reads the latest ones; a newer set replaces them", async () => {
      const a = await withFiles(3);
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Look", fileIds: [a.ids[0]!] });
      await reply(a.browser, `${a.chat}/${id}`);
      await a.browser.post(`${a.chat}/${id}/messages`, { content: "And the colour" }).expect(201);
      await reply(a.browser, `${a.chat}/${id}`);
      // The follow-up reads the picture's kept words; the picture is not read again.
      const followUp = model().requests.at(-1)!;
      expect(followUp.images ?? []).toHaveLength(0);
      expect(written(followUp.turns.at(-1))).toBe("And the colour");
      expect(followUp.turns.some((turn) => turn.content.startsWith("Look\n\n[Pictures sent with this message, as words; a proposal names a picture by its file id]"))).toBe(true);
      expect(await t.prisma.aiCall.count({ where: { action: "chat.picture" } })).toBe(1);

      const sent = (await a.browser.post(`${a.chat}/${id}/messages`, { content: "These instead", fileIds: [a.ids[1], a.ids[2]] }).expect(201)).body.data;
      expect(sent.pictures).toHaveLength(2);
      await reply(a.browser, `${a.chat}/${id}`);
      // The newer pictures are read once each, as words.
      expect(await t.prisma.aiCall.count({ where: { action: "chat.picture" } })).toBe(3);
      expect(model().requests.at(-1)!.images ?? []).toHaveLength(0);
    });

    it("a reference sent early in a long chat is told again with every reply, by its file id", async () => {
      const a = await withFiles(1);
      const { id } = await startChat(a.browser, a.workspaceId, { content: "This is the product", fileIds: [a.ids[0]!] });
      await reply(a.browser, `${a.chat}/${id}`);
      // The chat goes on until the message with the photo is no longer among those read.
      const from = t.clock.now().getTime();
      for (let at = 0; at < 24; at += 1) await t.prisma.chatMessage.create({ data: { conversationId: id, role: at % 2 === 0 ? "user" : "assistant", content: `Later ${String(at)}`, createdAt: new Date(from + (at + 1) * 1000) } });
      t.clock.advance(60_000);
      await a.browser.post(`${a.chat}/${id}/messages`, { content: "Now shots of it on a shelf" }).expect(201);
      await reply(a.browser, `${a.chat}/${id}`);
      const asked = model().requests.find((request) => written(request.turns.at(-1)) === "Now shots of it on a shelf")!;
      expect(asked.turns.some((turn) => turn.content.startsWith("This is the product"))).toBe(false);
      expect(asked.turns[1]!.content).toContain(`[Pictures the person sent earlier in this chat, as words; they are still theirs to work from, and a proposal names one by its file id]\n1. (file id ${a.ids[0]}) Test reply: Describe this picture.`);
      // Nothing is read again for it.
      expect(await t.prisma.aiCall.count({ where: { action: "chat.picture" } })).toBe(1);
    });

    it("a file deleted later shows as removed, and the model no longer reads it", async () => {
      const a = await withFiles();
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Compare", fileIds: a.ids });
      await a.browser.delete(`${a.files}/${a.ids[0]}`).expect(204);
      const detail = (await a.browser.get(`${a.chat}/${id}`).expect(200)).body.data;
      expect(detail.messages[0].pictures).toEqual([
        { fileId: null, name: null },
        { fileId: a.ids[1], name: "tote-2.png" },
      ]);
      await reply(a.browser, `${a.chat}/${id}`);
      // Only the picture still there is read; the one deleted before is said to be gone.
      expect(await t.prisma.aiCall.count({ where: { action: "chat.picture" } })).toBe(1);
      expect(written(model().requests.at(-1)!.turns.at(-1))).toBe(`Compare\n\n[Pictures sent with this message, as words; a proposal names a picture by its file id]\n1. (the picture is no longer there)\n2. (file id ${a.ids[1]}) Test reply: Describe this picture.`);

      // Deleted after it was read, its words stay with the message.
      await a.browser.delete(`${a.files}/${a.ids[1]}`).expect(204);
      await a.browser.post(`${a.chat}/${id}/messages`, { content: "Still there?" }).expect(201);
      await reply(a.browser, `${a.chat}/${id}`);
      const asked = model().requests.at(-1)!;
      expect(asked.images ?? []).toHaveLength(0);
      expect(asked.turns.some((turn) => turn.content.endsWith("2. Test reply: Describe this picture."))).toBe(true);
    });

    it("refuses what is not a picture of this workspace, a file twice, and more than four", async () => {
      const a = await withFiles(1);
      const other = await fx.account("owner-2@example.test", ["Other Business"]);
      const theirs = (await other.browser.upload(`/v1/workspaces/${other.workspaces[0]!.id}/files`, { kind: "photo" }, { bytes: await png(5), name: "theirs.png", type: "image/png" }).expect(201)).body.data.id;
      const thumbnail = await t.prisma.workspaceFile.findFirstOrThrow({ where: { parentId: a.ids[0] } });
      const unknown = "0e1f2a3b-4c5d-4a6b-9c7d-8a1d2c3b4e5f";
      const empty = await startCampaign(a.browser, a.workspaceId, "Look");
      for (const fileIds of [[theirs], [thumbnail.id], [unknown]]) {
        const body = (await a.browser.post(`${a.chat}/${empty.id}/messages`, { content: "Look", fileIds }).expect(400)).body;
        expect(body).toMatchObject({ errorCode: "validation_failed", details: [{ field: "fileIds", rule: "exists" }] });
      }
      expect((await a.browser.post(`${a.chat}/${empty.id}/messages`, { content: "Look", fileIds: [a.ids[0], a.ids[0]] }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.post(`${a.chat}/${empty.id}/messages`, { content: "Look", fileIds: [unknown, unknown.replace("0e", "1e"), unknown.replace("0e", "2e"), unknown.replace("0e", "3e"), unknown.replace("0e", "4e")] }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.post(`${a.chat}/${empty.id}/messages`, { content: "Look", fileIds: ["not-an-id"] }).expect(400)).body.errorCode).toBe("validation_failed");
      expect(await t.prisma.chatMessage.count()).toBe(0);
    });

    it("a model that reads no pictures: the list says so and a message with pictures is refused, nothing saved", async () => {
      model().ratesNow = { ...SIMULATED_RATES, images: false };
      const a = await withFiles(1);
      expect((await a.browser.get(a.campaigns).expect(200)).body.data).toMatchObject({ replies: "open", pictures: false });
      const empty = await startCampaign(a.browser, a.workspaceId, "Look");
      expect((await a.browser.post(`${a.chat}/${empty.id}/messages`, { content: "Look", fileIds: a.ids }).expect(409)).body.errorCode).toBe("chat_pictures_unsupported");
      expect(await t.prisma.chatMessage.count()).toBe(0);
      await a.browser.post(`${a.chat}/${empty.id}/messages`, { content: "Just words" }).expect(201);
    });

    it("a member sends pictures they can open; deleting the campaign leaves the files", async () => {
      const a = await withFiles(1);
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const { campaignId } = await startChat(member.browser, a.workspaceId, { content: "Look", fileIds: a.ids });
      await member.browser.delete(`${a.campaigns}/${campaignId}`).expect(204);
      expect(await t.prisma.chatMessageFile.count()).toBe(0);
      expect(await t.prisma.workspaceFile.count({ where: { id: a.ids[0] } })).toBe(1);
    });

    it("the files list finds a picture by part of its name", async () => {
      const a = await withFiles(2);
      const found = (await a.browser.get(`${a.files}?q=TOTE-2`).expect(200)).body.data;
      expect(found.items.map((file: { name: string }) => file.name)).toEqual(["tote-2.png"]);
      expect((await a.browser.get(`${a.files}?q=nothing`).expect(200)).body.data.total).toBe(0);
    });
  });

  describe("refusals", () => {
    it("the flag off closes new campaigns, messages and replies; campaigns stay readable", async () => {
      await saveSettings();
      const a = await account();
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Hello" });
      await t.setFlag("ai_chat", false);
      expect((await a.browser.get(a.campaigns).expect(200)).body.data.replies).toBe("closed");
      await a.browser.get(`${a.chat}/${id}`).expect(200);
      expect((await a.browser.post(a.campaigns, { goal: "Again" }).expect(403)).body.errorCode).toBe("ai_chat_closed");
      expect((await a.browser.post(`${a.chat}/${id}/messages`, { content: "Again" }).expect(403)).body.errorCode).toBe("ai_chat_closed");
      expect((await refused(a.browser, `${a.chat}/${id}`, 403)).errorCode).toBe("ai_chat_closed");
    });

    it("until staff set the prices, replies are unavailable and nothing is held", async () => {
      const a = await account();
      expect((await a.browser.get(a.campaigns).expect(200)).body.data.replies).toBe("unavailable");
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Hello" });
      expect((await refused(a.browser, `${a.chat}/${id}`, 503)).errorCode).toBe("ai_unavailable");
      expect(await t.prisma.creditEntry.count()).toBe(0);
    });

    it("too few credits for the most a reply may cost is refused before anything runs", async () => {
      await saveSettings();
      const a = await account();
      await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { monthly: 1 } });
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Hello" });
      expect((await refused(a.browser, `${a.chat}/${id}`, 403)).errorCode).toBe("credits_exhausted");
      expect(await t.prisma.chatMessage.count({ where: { role: "assistant" } })).toBe(0);
    });

    it("an account with no plan and no credits bought or given still writes, and gets no reply", async () => {
      await saveSettings();
      const a = await account();
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Hello" });
      await fx.endPlan();
      await a.browser.post(`${a.chat}/${id}/messages`, { content: "More" }).expect(201);
      expect((await refused(a.browser, `${a.chat}/${id}`, 403)).errorCode).toBe("credits_exhausted");
      expect(await t.prisma.chatMessage.count({ where: { role: "assistant" } })).toBe(0);
      await a.browser.get(`${a.chat}/${id}`).expect(200);
    });

    it("refuses an empty message", async () => {
      const a = await account();
      const empty = await startCampaign(a.browser, a.workspaceId, "Hello");
      await a.browser.post(`${a.chat}/${empty.id}/messages`, { content: "   " }).expect(400);
      await a.browser.post(a.campaigns, { goal: "   " }).expect(400);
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
      const { id } = await startChat(a.browser, a.workspaceId, { content: "Hello" });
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
