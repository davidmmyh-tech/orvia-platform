import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { REDIS } from "@/infra/redis/redis.module";
import { RunningReplies } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { heldAnswer, prepareWorkspace, until } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
/** The simulated model costs a micro-dollar a token both ways; one credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const CREDITS = 400;

interface Message {
  id: string;
  role: string;
  content: string;
  status: string;
  credits: number | null;
  authorName: string | null;
  mine: boolean;
  proposals: Array<{ id: string; status: string; standing: string }>;
}

/** docs/features/ai-and-chat.md, A reply goes on */
describe("A reply that is being written (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["ai_chat", "agents"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    const admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  /** A prepared workspace, a chat in it with its first message, and what is asked of it. */
  async function chat(content = "Ideas for spring?") {
    const a = await fx.account();
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, aiCredits: { unlimited: false, max: CREDITS } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: CREDITS, packs: 0, allowance: CREDITS, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const base = `/v1/workspaces/${workspaceId}/chat`;
    const id = (await a.browser.post(`${base}/conversations`, { content }).expect(201)).body.data.conversation.id as string;
    const path = `${base}/conversations/${id}`;
    const read = async (browser: Browser = a.browser) => (await browser.get(path).expect(200)).body.data as { replying: boolean; messages: Message[] };
    /** Asks for the reply without waiting for its end. */
    const ask = (browser: Browser = a.browser) => browser.post(`${path}/reply`).buffer(true);
    const say = async (words: string, browser: Browser = a.browser) => (await browser.post(`${path}/messages`, { content: words }).expect(201)).body.data as Message;
    const monthly = async () => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly;
    return { ...a, workspaceId, base, id, path, read, ask, say, monthly };
  }
  /** The \`done\` event's reply. */
  const doneOf = (text: string) => JSON.parse(/event: done\ndata: (.+)$/m.exec(text)?.[1] ?? "null") as Message | null;

  it("goes on when the page that asked for it is closed: everyone sees it is being written, and it is saved whole", async () => {
    const c = await chat();
    const member = await fx.member(c.accountId, [c.workspaceId]);
    const answer = heldAnswer(t);
    const page = c.ask();
    const closed = page.then(
      () => "ended",
      () => "closed",
    );
    await until(answer.asked);
    expect((await c.read()).replying).toBe(true);
    page.abort();
    expect(await closed).toBe("closed");

    // Whoever opens the chat now is told, and cannot ask for a second reply meanwhile.
    expect(await c.read(member.browser)).toMatchObject({ replying: true, messages: [{ role: "user" }] });
    expect((await member.browser.post(`${c.path}/reply`).expect(409)).body.errorCode).toBe("chat_reply_running");
    answer.go();
    await until(async () => !(await c.read()).replying);
    expect((await c.read()).messages).toMatchObject([{ role: "user" }, { role: "assistant", content: "First and the rest.", status: "complete" }]);
    expect(await c.monthly()).toBeLessThan(CREDITS);
  });

  it("is stopped by anyone in the workspace, from any page: what was written is saved and charged, and the stream that asked ends with it", async () => {
    const c = await chat();
    const member = await fx.member(c.accountId, [c.workspaceId]);
    const outsider = await fx.account("owner-2@example.test");
    const answer = heldAnswer(t);
    const page = c.ask().then((response) => response);
    await until(answer.asked);
    await outsider.browser.post(`${c.path}/stop`).expect(404);
    await member.browser.post(`${c.path}/stop`).expect(204);
    const done = doneOf((await page).text)!;
    expect(done).toMatchObject({ content: "First", status: "stopped" });
    expect(done.credits).toBeGreaterThan(0);
    expect(await c.monthly()).toBe(CREDITS - done.credits!);
    expect(await c.read()).toMatchObject({ replying: false, messages: [{ role: "user" }, { id: done.id, content: "First", status: "stopped" }] });
    // Nothing to stop any more: said the same way, and changes nothing.
    await c.browser.post(`${c.path}/stop`).expect(204);
    expect((await c.read()).messages).toHaveLength(2);
  });

  it("is stopped from another copy of the API", async () => {
    const c = await chat();
    const answer = heldAnswer(t);
    const page = c.ask().then((response) => response);
    await until(answer.asked);
    const otherCopy = new RunningReplies(t.app.get<Redis>(REDIS), await t.app.resolve(PinoLogger));
    expect(await otherCopy.isRunning(c.id)).toBe(true);
    expect(await otherCopy.stop(c.id)).toBe(true);
    expect(doneOf((await page).text)).toMatchObject({ content: "First", status: "stopped" });
    expect(await otherCopy.stop(c.id)).toBe(false);
  });

  it("stopped before its first word leaves the message to be answered: it can be asked for again", async () => {
    const c = await chat();
    const answer = heldAnswer(t, "");
    const page = c.ask().then((response) => response);
    await until(answer.asked);
    await c.browser.post(`${c.path}/stop`).expect(204);
    expect(doneOf((await page).text)).toMatchObject({ content: "", status: "stopped", credits: 0 });
    expect(await c.monthly()).toBe(CREDITS);
    expect(doneOf((await c.ask().expect(200)).text)).toMatchObject({ content: "Test reply: Ideas for spring?", status: "complete" });
  });

  it("does not answer what was written meanwhile: that message stays the last, whoever wrote it, and is answered next", async () => {
    const c = await chat();
    const member = await fx.member(c.accountId, [c.workspaceId]);
    const answer = heldAnswer(t);
    const page = c.ask().then((response) => response);
    await until(answer.asked);
    t.clock.advance(5_000);
    expect(await c.say("And for summer?", member.browser)).toMatchObject({ mine: true });
    t.clock.advance(5_000);
    answer.go();
    await page;
    // The reply is kept before the message it did not read, with whose each one is as the reader sees it.
    const { messages } = await c.read();
    expect(messages.map((message) => [message.role, message.content, message.mine])).toEqual([["user", "Ideas for spring?", true], ["assistant", "First and the rest.", false], ["user", "And for summer?", false]]);
    expect(messages[2]!.authorName).toBe("Test Member");
    expect(doneOf((await c.ask(member.browser).expect(200)).text)).toMatchObject({ content: "Test reply: And for summer?" });
    expect((await c.read()).messages.map((message) => message.content)).toEqual(["Ideas for spring?", "First and the rest.", "And for summer?", "Test reply: And for summer?"]);
  });

  it("holds the work proposed before it: neither confirmed nor changed until it is answered, then still open and said to be from before", async () => {
    const work = "```proposal work " + JSON.stringify({ items: [{ kind: "campaign", goal: "Spring sale", tasks: [{ role: "social", what: "Three posts" }] }] }) + " ```";
    const c = await chat(`Plan it ${work}`);
    const card = doneOf((await c.ask().expect(200)).text)!.proposals[0]!;
    expect(card).toMatchObject({ status: "open", standing: "current" });

    const answer = heldAnswer(t, "Two", " posts, then.");
    await c.say("Make it two posts");
    const page = c.ask().then((response) => response);
    await until(answer.asked);
    expect((await c.read()).messages[1]!.proposals[0]).toMatchObject({ status: "open", standing: "held" });
    expect((await c.browser.post(`${c.base}/proposals/${card.id}/confirm`).expect(409)).body.errorCode).toBe("proposal_held");
    expect((await c.browser.put(`${c.base}/proposals/${card.id}/items/0`, { payload: { goal: "Other", tasks: [{ role: "social", what: "One post" }] } }).expect(409)).body.errorCode).toBe("proposal_held");
    expect(await t.prisma.campaign.count()).toBe(0);
    answer.go();
    await page;

    // Nothing took its place: it is the person's to confirm, and is said to be from before their last message.
    expect((await c.read()).messages[1]!.proposals[0]).toMatchObject({ status: "open", standing: "earlier" });
    expect((await c.browser.post(`${c.base}/proposals/${card.id}/confirm`).expect(200)).body.data).toMatchObject({ status: "confirmed", standing: "current" });
  });

  it("keeps its chat only while its process gives signs of life: soon after it died, the message can be answered again", async () => {
    const c = await chat();
    const redis = t.app.get<Redis>(REDIS);
    const lock = `chat-reply:${c.id}`;
    const answer = heldAnswer(t);
    const page = c.ask().then((response) => response);
    await until(answer.asked);
    expect(await redis.pttl(lock)).toBeLessThanOrEqual(30_000);
    // Renewed as long as the reply runs.
    await redis.pexpire(lock, 5_000);
    await until(async () => (await redis.pttl(lock)) > 5_000);
    answer.go();
    await page;

    // What a process that died leaves: its lock, and nobody to renew it.
    await c.say("Still there?");
    await redis.set(lock, "a-process-that-died", "PX", 400);
    expect((await c.browser.post(`${c.path}/reply`).expect(409)).body.errorCode).toBe("chat_reply_running");
    await until(async () => !(await c.read()).replying);
    expect(doneOf((await c.ask().expect(200)).text)).toMatchObject({ content: "Test reply: Still there?" });
  });

  it("is stopped and saved before its process goes away, and none starts there any more", async () => {
    const leaving = new RunningReplies(t.app.get<Redis>(REDIS), await t.app.resolve(PinoLogger));
    const reply = (await leaving.begin("5e000000-0000-4000-8000-000000000001"))!;
    let saved = false;
    reply.signal.addEventListener("abort", () => {
      void Promise.resolve().then(async () => {
        saved = true;
        await reply.end();
      });
    });
    await leaving.onModuleDestroy();
    expect(saved).toBe(true);
    expect(await leaving.isRunning("5e000000-0000-4000-8000-000000000001")).toBe(false);
    await expect(leaving.begin("5e000000-0000-4000-8000-000000000002")).rejects.toMatchObject({ errorCode: "ai_unavailable" });
  });
});
