import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

const KEY = "test-storefront-internal-key-current-not-real";
const STARTER = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const MESSAGE = { kind: "question", body: "Do you ship to Aswan?", email: "shopper-1@example.test", language: "en" };

/** docs/features/realtime.md, and the top bar's count (docs/features/sites/messages.md) */
describe("The live connection and the inbox across workspaces (integration)", () => {
  let t: TestApp;
  let url: string;
  const fx = accountsFixtures(() => t);
  const sockets: Socket[] = [];

  beforeAll(async () => {
    t = await createTestApp();
    const server = t.app.getHttpServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront", "store_messages"]) await t.setFlag(flag, true);
  });
  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });
  afterAll(() => t.app.close());

  const send = (storeId: string) => t.http().post("/v1/storefront/messages").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", "203.0.113.7").send(MESSAGE);

  /** An account with two workspaces; the first has a public store. */
  async function owner(email = "owner-1@example.test") {
    const a = await fx.account(email, ["Test Business 1", "Test Business 2"]);
    const admin = await newBrowser(t);
    if (!(await t.prisma.staffUser.count())) await t.createStaff({ username: "test-admin-1", role: "admin" });
    await admin.signIn("test-admin-1");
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
    const [first, second] = a.workspaces.map((w) => w.id) as [string, string];
    const store = (await a.browser.put(`/v1/workspaces/${first}/store`, { slug: `test-store-${email.slice(6, 7)}`, languages: ["en"], defaultLanguage: "en" }).expect(200)).body.data;
    await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${first}`, { given: true, reason: "Testing a store before launch" }).expect(200);
    await writePolicies(t.prisma, store.id as string);
    await a.browser.post(`/v1/workspaces/${first}/store/publish`, {}).expect(200);
    return { a, first, second, storeId: store.id as string };
  }

  /** A socket opened with this ticket: `ready` once it is in its rooms, or `refused`. */
  function connect(ticket: string | undefined): Promise<{ socket: Socket; outcome: "ready" | "refused" }> {
    const socket = io(url, { path: "/v1/realtime", transports: ["websocket"], auth: ticket === undefined ? {} : { ticket }, reconnection: false, forceNew: true });
    sockets.push(socket);
    return new Promise((resolve) => {
      socket.once("ready", () => resolve({ socket, outcome: "ready" }));
      socket.once("disconnect", () => resolve({ socket, outcome: "refused" }));
    });
  }

  const ticketOf = async (browser: { post: (path: string, body: object) => { expect: (status: number) => Promise<{ body: { data: { ticket: string; expiresInSeconds: number } } }> } }) =>
    (await browser.post("/v1/me/realtime-ticket", {}).expect(200)).body.data;

  it("a ticket opens one connection, which hears its workspace's messages arrive", async () => {
    const { a, storeId } = await owner();
    const { ticket, expiresInSeconds } = await ticketOf(a.browser);
    expect(expiresInSeconds).toBe(60);
    const { socket, outcome } = await connect(ticket);
    expect(outcome).toBe("ready");

    const heard = new Promise((resolve) => socket.once("inbox.changed", resolve));
    await send(storeId).expect(204);
    expect(await heard).toEqual({ workspaceId: (await t.prisma.store.findUniqueOrThrow({ where: { id: storeId } })).workspaceId });

    // Used once: the same ticket opens nothing again.
    expect((await connect(ticket)).outcome).toBe("refused");
  });

  it("refuses a socket with no ticket or a made-up one, and a person outside the workspace hears nothing", async () => {
    expect((await connect(undefined)).outcome).toBe("refused");
    expect((await connect("not-a-ticket")).outcome).toBe("refused");
    // A browser with no session (it has its CSRF cookie) gets no ticket.
    await (await newBrowser(t)).post("/v1/me/realtime-ticket", {}).expect(401);

    const one = await owner();
    const other = await fx.account("owner-2@example.test", ["Test Business 9"]);
    const { socket } = await connect((await ticketOf(other.browser)).ticket);
    let heard = false;
    socket.on("inbox.changed", () => (heard = true));
    await send(one.storeId).expect(204);
    // A socket of the store's own workspace hears it; by then the other would have too.
    const own = await connect((await ticketOf(one.a.browser)).ticket);
    const next = new Promise((resolve) => own.socket.once("inbox.changed", resolve));
    await send(one.storeId).expect(204);
    await next;
    expect(heard).toBe(false);
  });

  it("counts new messages in every workspace the person can open, and follows a change", async () => {
    const { a, first, second, storeId } = await owner();
    await send(storeId).expect(204);
    await send(storeId).expect(204);
    expect((await a.browser.get("/v1/me/inbox").expect(200)).body.data).toEqual({
      unread: 2,
      workspaces: [
        { workspaceId: first, name: "Test Business 1", unread: 2, chats: 0 },
        { workspaceId: second, name: "Test Business 2", unread: 0, chats: 0 },
      ],
    });
    const [message] = (await a.browser.get(`/v1/workspaces/${first}/messages`).expect(200)).body.data.items;
    await a.browser.patch(`/v1/workspaces/${first}/messages/${message.id}`, { status: "done" }).expect(200);
    expect((await a.browser.get("/v1/me/inbox").expect(200)).body.data.unread).toBe(1);

    await t.setFlag("store_messages", false);
    expect((await a.browser.get("/v1/me/inbox").expect(403)).body.errorCode).toBe("store_messages_closed");
  });

  it("a shopper's chat socket hears the merchant's answer in their chat, and nothing of another", async () => {
    const { a, first, storeId } = await owner();
    const always = { days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [{ from: "00:00", to: "23:59" }]])) };
    await a.browser.put(`/v1/workspaces/${first}/chat-settings`, { enabled: true, hours: always }).expect(200);
    const shopper = (path: string, token: string | null, ip: string) => {
      const call = t.http().post(`/v1/storefront/chat${path}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip);
      return token ? call.set("x-orvistra-chat", token) : call;
    };
    const mine = (await shopper("", null, "203.0.113.7").field("body", "Hello").expect(201)).body.data;
    const theirs = (await shopper("", null, "203.0.113.8").field("body", "Hi").expect(201)).body.data;
    // No ticket without the chat's token.
    expect((await shopper("/ticket", null, "203.0.113.7").expect(404)).body.errorCode).toBe("store_chat_not_found");
    const ticket = (await shopper("/ticket", mine.token as string, "203.0.113.7").expect(200)).body.data.ticket as string;
    const { socket, outcome } = await connect(ticket);
    expect(outcome).toBe("ready");
    let heardOther = false;
    socket.on("chat.changed", (event: { chatId: string }) => {
      if (event.chatId !== mine.chat.id) heardOther = true;
    });

    await a.browser.post(`/v1/workspaces/${first}/chats/${theirs.chat.id as string}/lines`, { body: "To the other" }).expect(201);
    const heard = new Promise((resolve) => socket.once("chat.changed", resolve));
    await a.browser.post(`/v1/workspaces/${first}/chats/${mine.chat.id as string}/lines`, { body: "To you" }).expect(201);
    expect(await heard).toEqual({ chatId: mine.chat.id });
    expect(heardOther).toBe(false);
  });
});
