import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { RETENTION_RULES, type RegisteredRule } from "@/infra/retention/retention-rule";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const KEY = "test-storefront-internal-key-current-not-real";
const STARTER = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const ALWAYS = { days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [{ from: "00:00", to: "23:59" }]])) };
const NEVER = { days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), []])) };

/** docs/features/sites/messages.md: the live chat. */
describe("Store chats (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront", "store_messages"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const shopper = (method: "get" | "post" | "put", path: string, storeId: string, token?: string | null, ip = "203.0.113.7") => {
    const call = t.http()[method](`/v1/storefront/chat${path}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip);
    return token ? call.set("x-orvistra-chat", token) : call;
  };
  const photo = () => sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 200, g: 40, b: 40 } } }).png().toBuffer();

  async function store({ email = "owner-1@example.test", hours = ALWAYS, enabled = true } = {}) {
    const a = await fx.account(email, ["Test Business 1"]);
    const now = t.clock.now();
    const pkg = await t.prisma.package.create({
      data: {
        key: `starter-${email}`,
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: now,
        publishedAt: now,
        versions: { create: { version: 1, name: { en: "Test Starter", ar: "باقة الاختبار" }, description: { en: "A test package.", ar: "باقة اختبار." }, limits: STARTER, createdAt: now, prices: { create: [{ period: "month_1", amount: 34900, currency: "EGP" }] } } },
      },
    });
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: randomUUID() }).expect(201);
    const first = a.workspaces[0]!.id;
    const created = (await a.browser.put(`/v1/workspaces/${first}/store`, { slug: `test-store-${email.slice(6, 7)}`, languages: ["en"], defaultLanguage: "en" }).expect(200)).body.data;
    await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${first}`, { given: true, reason: "Testing a store before launch" }).expect(200);
    await writePolicies(t.prisma, created.id as string);
    await a.browser.post(`/v1/workspaces/${first}/store/publish`, {}).expect(200);
    await a.browser.put(`/v1/workspaces/${first}/chat-settings`, { enabled, hours }).expect(200);
    return { a, first, storeId: created.id as string, chats: `/v1/workspaces/${first}/chats` };
  }

  it("a shopper chats within hours, with a picture; the workspace answers, and the chat is found again by its token", async () => {
    const { a, first, storeId, chats } = await store();
    expect((await shopper("get", "/bubble", storeId).expect(200)).body.data).toMatchObject({ on: true, timeZone: "Africa/Cairo" });
    expect((await shopper("get", "", storeId).expect(200)).body.data).toMatchObject({ state: "open", chat: null });

    const started = (await shopper("post", "", storeId).field("body", "Is the blue one in stock?").field("language", "en").expect(201)).body.data;
    const token = started.token as string;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(started.chat).toMatchObject({ lines: [{ author: "shopper", body: "Is the blue one in stock?", pictureId: null }], askContactIn: 300, contactLeft: false });
    // Only its hash is kept.
    expect(await t.prisma.storeChat.count({ where: { tokenHash: token } })).toBe(0);

    // A picture alone: a damage shown, not told.
    t.clock.advance(1000);
    const withPicture = (await shopper("post", "/lines", storeId, token).attach("file", await photo(), "damage.png").expect(201)).body.data;
    expect(withPicture.token).toBeNull();
    const pictureId = withPicture.chat.lines[1].pictureId as string;
    expect(withPicture.chat.lines[1]).toMatchObject({ author: "shopper", body: "" });
    // Stored hidden: never listed among the workspace's files, never counted in its storage.
    expect(await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: pictureId } })).toMatchObject({ kind: "chat_picture", workspaceId: first, uploadedById: null });
    expect((await a.browser.get(`/v1/workspaces/${first}/files`).expect(200)).body.data.items).toEqual([]);
    // The shopper sees it through their own chat, and the workspace through its files.
    expect((await shopper("get", `/pictures/${pictureId}`, storeId, token).expect(200)).headers["content-type"]).toMatch(/^image\//);
    await shopper("get", `/pictures/${pictureId}?variant=thumbnail`, storeId, token).expect(200);
    await shopper("get", `/pictures/${pictureId}`, storeId).expect(404);
    await a.browser.get(`/v1/workspaces/${first}/files/${pictureId}/content`).expect(200);

    // The workspace sees it waiting, unread, and counted with new messages.
    const listed = (await a.browser.get(chats).expect(200)).body.data.items;
    expect(listed).toMatchObject([{ status: "open", unread: true, unanswered: false, lastLine: "", lastLinePicture: true }]);
    expect((await a.browser.get(`/v1/workspaces/${first}/messages/unread`).expect(200)).body.data).toEqual({ unread: 1, chats: 1 });

    const opened = (await a.browser.get(`${chats}/${listed[0].id}`).expect(200)).body.data;
    expect(opened.lines.map((line: { author: string }) => line.author)).toEqual(["shopper", "shopper"]);
    expect((await a.browser.get(`/v1/workspaces/${first}/messages/unread`).expect(200)).body.data.unread).toBe(0);

    t.clock.advance(1000);
    const answered = (await a.browser.post(`${chats}/${listed[0].id}/lines`, { body: "Yes, two left." }).expect(201)).body.data;
    expect(answered.lines.at(-1)).toMatchObject({ author: "merchant", body: "Yes, two left.", userName: expect.any(String) });
    // The shopper's browser finds the answer, and is no longer to be asked for a contact.
    const mine = (await shopper("get", "", storeId, token).expect(200)).body.data.chat;
    expect(mine.lines.at(-1)).toMatchObject({ author: "merchant", body: "Yes, two left." });
    expect(mine.askContactIn).toBeNull();
    // Nothing of another shopper's.
    expect((await shopper("get", "", storeId, "x".repeat(43)).expect(200)).body.data.chat).toBeNull();
  });

  it("asks for a contact after 5 minutes without an answer, and lists the chat first as unanswered", async () => {
    const { a, storeId, chats } = await store();
    const quiet = (await shopper("post", "", storeId).field("body", "Hello?").field("language", "ar").expect(201)).body.data.token as string;
    t.clock.advance(MINUTE);
    await shopper("post", "", storeId, null, "203.0.113.8").field("body", "Second shopper").expect(201);
    t.clock.advance(5 * MINUTE);
    expect((await shopper("get", "", storeId, quiet).expect(200)).body.data.chat.askContactIn).toBe(0);
    const items = (await a.browser.get(chats).expect(200)).body.data.items;
    expect(items.map((item: { lastLine: string; unanswered: boolean; language: string }) => [item.lastLine, item.unanswered])).toEqual([["Hello?", true], ["Second shopper", true]]);

    expect((await shopper("put", "/contact", storeId, quiet).send({ phone: "123" }).expect(400)).body.details).toEqual([{ field: "phone", rule: "invalid" }]);
    expect((await shopper("put", "/contact", storeId, quiet).send({}).expect(400)).body.details).toEqual([{ field: "email", rule: "required" }]);
    const left = (await shopper("put", "/contact", storeId, quiet).send({ name: "Test Shopper", phone: "0100 000 0003" }).expect(200)).body.data;
    expect(left).toMatchObject({ contactLeft: true, askContactIn: null });
    expect((await a.browser.get(chats).expect(200)).body.data.items[0]).toMatchObject({ name: "Test Shopper", phone: "+201000000003", language: "ar" });
  });

  it("is away outside hours, and off when switched off: no chat starts, and a closed chat is not found again", async () => {
    const { a, first, storeId, chats } = await store();
    const token = (await shopper("post", "", storeId).field("body", "Hi").field("language", "en").expect(201)).body.data.token as string;

    await a.browser.put(`/v1/workspaces/${first}/chat-settings`, { enabled: true, hours: NEVER }).expect(200);
    expect((await shopper("get", "", storeId).expect(200)).body.data).toMatchObject({ state: "away", chat: null });
    expect((await shopper("post", "", storeId, null, "203.0.113.9").field("body", "Anyone?").expect(409)).body.errorCode).toBe("store_chat_away");
    // A chat already going takes lines outside hours: the merchant may still answer.
    await shopper("post", "/lines", storeId, token).field("body", "Still there?").expect(201);

    const chatId = (await a.browser.get(chats).expect(200)).body.data.items[0].id as string;
    expect((await a.browser.patch(`${chats}/${chatId}`, { status: "closed" }).expect(200)).body.data.status).toBe("closed");
    expect((await a.browser.post(`${chats}/${chatId}/lines`, { body: "Late" }).expect(409)).body.errorCode).toBe("store_chat_closed");
    expect((await shopper("post", "/lines", storeId, token).field("body", "Hello again").expect(404)).body.errorCode).toBe("store_chat_not_found");

    await a.browser.put(`/v1/workspaces/${first}/chat-settings`, { enabled: false, hours: ALWAYS }).expect(200);
    expect((await shopper("get", "/bubble", storeId).expect(200)).body.data).toEqual({ on: false, hours: null, timeZone: "Africa/Cairo" });
    expect((await shopper("get", "", storeId).expect(200)).body.data.state).toBe("off");
  });

  it("refuses an empty line, a file that is not a picture, and a line in a chat older than a day", async () => {
    const { storeId } = await store();
    expect((await shopper("post", "", storeId).field("body", "  ").expect(400)).body.details).toEqual([{ field: "body", rule: "required" }]);
    expect((await shopper("post", "", storeId, null, "203.0.113.10").attach("file", Buffer.from("not a picture"), "note.png").expect(415)).body.errorCode).toBe("file_type_unsupported");
    expect(await t.prisma.workspaceFile.count()).toBe(0);
    const token = (await shopper("post", "", storeId, null, "203.0.113.11").field("body", "Hi").expect(201)).body.data.token as string;
    t.clock.advance(DAY);
    await shopper("post", "/lines", storeId, token).field("body", "Tomorrow").expect(404);
  });

  it("settings are the owner's and admins', audited, checked; everyone reads them", async () => {
    const { a, first } = await store();
    const member = await fx.member(a.accountId, [first]);
    expect((await member.browser.get(`/v1/workspaces/${first}/chat-settings`).expect(200)).body.data).toMatchObject({ enabled: true, timeZone: "Africa/Cairo" });
    await member.browser.put(`/v1/workspaces/${first}/chat-settings`, { enabled: false, hours: ALWAYS }).expect(403);
    const bad = { days: { ...ALWAYS.days, "1": [{ from: "18:00", to: "10:00" }] } };
    expect((await a.browser.put(`/v1/workspaces/${first}/chat-settings`, { enabled: true, hours: bad }).expect(400)).body.details).toEqual([{ field: "hours", rule: "invalid" }]);
    expect(await t.prisma.auditEvent.count({ where: { action: "store.chat_settings_changed" } })).toBe(1);
    // Members answer chats like the owner.
    await member.browser.get(`/v1/workspaces/${first}/chats`).expect(200);
  });

  it("is closed with the flag off, and deleted with its lines and pictures 90 days after its last change", async () => {
    const { a, storeId, chats } = await store();
    const token = (await shopper("post", "", storeId).attach("file", await photo(), "a.png").field("body", "Look").expect(201)).body.data.token as string;
    expect(token).toBeTruthy();

    await t.setFlag("store_messages", false);
    expect((await a.browser.get(chats).expect(403)).body.errorCode).toBe("store_messages_closed");
    expect((await shopper("get", "", storeId).expect(200)).body.data.state).toBe("off");
    await t.setFlag("store_messages", true);

    t.clock.advance(91 * DAY);
    const rule = t.app.get<RegisteredRule[]>(RETENTION_RULES, { strict: false }).find((r) => r.id === "inbox.store_chats")!;
    await t.app.get(RetentionRunner, { strict: false }).run(rule, { mode: "live" });
    expect(await t.prisma.storeChat.count()).toBe(0);
    expect(await t.prisma.storeChatLine.count()).toBe(0);
    expect(await t.prisma.workspaceFile.count({ where: { kind: "chat_picture" } })).toBe(0);
  });

  it("shows staff admins the numbers across every store, and nothing a shopper wrote", async () => {
    const { a, storeId } = await store();
    await t.http().post("/v1/storefront/messages").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", "203.0.113.9").send({ kind: "question", body: "Do you ship to Aswan?", email: "shopper-1@example.test", language: "en" }).expect(204);
    await shopper("post", "", storeId).field("body", "Hello").expect(201);
    await shopper("post", "", storeId, null, "203.0.113.8").field("body", "Anyone there?").expect(201);
    const numbers = () => admin.get("/v1/admin/store-messages/numbers").expect(200).then((r) => r.body.data as Record<string, number>);
    expect(await numbers()).toEqual({ days: 30, messages: 1, chats: 2, unanswered: 0, chatOn: 1 });
    // Waiting past the ask, both chats are unanswered.
    t.clock.advance(6 * MINUTE);
    expect(await numbers()).toMatchObject({ unanswered: 2 });
    expect(JSON.stringify(await numbers())).not.toContain("Hello");

    // An editor and a customer are refused.
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    const editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    await editor.get("/v1/admin/store-messages/numbers").expect(403);
    await a.browser.get("/v1/admin/store-messages/numbers").expect(401);
  });
});
