import { randomUUID } from "node:crypto";
import { RETENTION_RULES, type RegisteredRule } from "@/infra/retention/retention-rule";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY = 24 * 60 * 60 * 1000;
const KEY = "test-storefront-internal-key-current-not-real";
const STARTER = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const MESSAGE = { kind: "question", body: "Do you ship to Aswan?", email: "shopper-1@example.test", language: "en" };

/** docs/features/sites/messages.md */
describe("Store messages (integration)", () => {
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

  const send = (storeId: string, body: object, ip = "203.0.113.7") =>
    t.http().post("/v1/storefront/messages").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip).send(body);
  const messages = (workspaceId: string, rest = "") => `/v1/workspaces/${workspaceId}/messages${rest}`;

  /** A subscribed account whose first workspace has a store, published unless asked not to be. */
  async function store({ publish = true, email = "owner-1@example.test" } = {}) {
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
    if (publish) {
      await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${first}`, { given: true, reason: "Testing a store before launch" }).expect(200);
      await writePolicies(t.prisma, created.id as string);
      await a.browser.post(`/v1/workspaces/${first}/store/publish`, {}).expect(200);
    }
    return { a, first, storeId: created.id as string };
  }

  it("a shopper writes to a public store; its workspace reads it, marks it read and done", async () => {
    const { a, first, storeId } = await store();
    await send(storeId, { ...MESSAGE, name: " Test Shopper ", phone: "0100 000 0001" }).expect(204);
    t.clock.advance(60 * 1000);
    await send(storeId, { kind: "complaint", body: "My order came late.", phone: "01000000002", language: "ar" }).expect(204);

    const page = (await a.browser.get(messages(first)).expect(200)).body.data;
    expect(page).toMatchObject({ unread: 2, nextCursor: null });
    expect(page.items).toMatchObject([
      { kind: "complaint", status: "new", email: null, phone: "+201000000002", language: "ar", source: "contact" },
      { kind: "question", status: "new", name: "Test Shopper", email: "shopper-1@example.test", phone: "+201000000001", language: "en" },
    ]);
    expect((await a.browser.get(messages(first, "?kind=complaint")).expect(200)).body.data.items).toHaveLength(1);

    const [complaint] = page.items;
    expect((await a.browser.patch(messages(first, `/${complaint.id}`), { status: "read" }).expect(200)).body.data).toMatchObject({ status: "read" });
    expect((await a.browser.get(messages(first)).expect(200)).body.data.unread).toBe(1);
    expect((await a.browser.get(messages(first, "/unread")).expect(200)).body.data).toEqual({ unread: 1, chats: 0 });
    await a.browser.patch(messages(first, `/${complaint.id}`), { status: "done" }).expect(200);
    expect((await a.browser.get(messages(first)).expect(200)).body.data.items).toHaveLength(1);
    expect((await a.browser.get(messages(first, "?status=done")).expect(200)).body.data.items).toMatchObject([{ id: complaint.id, status: "done" }]);
  });

  it("needs an email or a phone, refuses what is not a message, and a caller without the key", async () => {
    const { storeId } = await store();
    const refused = [{}, { ...MESSAGE, kind: "spam" }, { ...MESSAGE, body: "" }, { ...MESSAGE, body: "x".repeat(2001) }, { ...MESSAGE, language: "fr" }];
    // Each from its own shopper: refused requests count toward the hourly limit too.
    for (const [i, body] of refused.entries()) expect((await send(storeId, body, `203.0.113.${String(10 + i)}`).expect(400)).body.errorCode).toBe("validation_failed");
    expect((await send(storeId, { ...MESSAGE, email: undefined }, "203.0.113.30").expect(400)).body.details).toEqual([{ field: "email", rule: "required" }]);
    expect((await send(storeId, { ...MESSAGE, phone: "12345" }, "203.0.113.31").expect(400)).body.details).toEqual([{ field: "phone", rule: "invalid" }]);
    await t.http().post("/v1/storefront/messages").set("x-orvistra-store-id", storeId).send(MESSAGE).expect(401);
    expect((await send(randomUUID(), MESSAGE).expect(404)).body.errorCode).toBe("store_not_found");
    expect(await t.prisma.storeMessage.count()).toBe(0);
  });

  it("tells the contact page whether to draw the form", async () => {
    const form = (storeId: string) => t.http().get("/v1/storefront/messages/form").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId);
    const { storeId } = await store();
    expect((await form(storeId).expect(200)).body.data).toEqual({ open: true });
    await t.setFlag("store_messages", false);
    expect((await form(storeId).expect(200)).body.data).toEqual({ open: false });
    await t.setFlag("store_messages", true);
    const draft = await store({ publish: false, email: "owner-2@example.test" });
    expect((await form(draft.storeId).expect(200)).body.data).toEqual({ open: false });
  });

  it("a draft store takes no messages", async () => {
    const { storeId } = await store({ publish: false });
    expect((await send(storeId, MESSAGE).expect(409)).body.errorCode).toBe("store_not_open");
  });

  it("limits one shopper's messages to one store, and not another shopper's", async () => {
    const { storeId } = await store();
    for (let i = 0; i < 5; i++) await send(storeId, MESSAGE).expect(204);
    expect((await send(storeId, MESSAGE).expect(429)).body.errorCode).toBe("rate_limited");
    await send(storeId, MESSAGE, "203.0.113.8").expect(204);
  });

  it("a workspace reads only its own store's messages", async () => {
    const one = await store();
    const two = await store({ email: "owner-2@example.test" });
    await send(one.storeId, MESSAGE).expect(204);
    const [message] = (await one.a.browser.get(messages(one.first)).expect(200)).body.data.items;
    expect((await two.a.browser.get(messages(two.first)).expect(200)).body.data.items).toEqual([]);
    expect((await two.a.browser.patch(messages(two.first, `/${message.id}`), { status: "done" }).expect(404)).body.errorCode).toBe("store_message_not_found");
    await two.a.browser.get(messages(one.first)).expect(404);
  });

  it("the flag off closes the form and the dashboard, and keeps what was written", async () => {
    const { a, first, storeId } = await store();
    await send(storeId, MESSAGE).expect(204);
    await t.setFlag("store_messages", false);
    expect((await send(storeId, MESSAGE).expect(403)).body.errorCode).toBe("store_messages_closed");
    expect((await a.browser.get(messages(first)).expect(403)).body.errorCode).toBe("store_messages_closed");
    expect(await t.prisma.storeMessage.count()).toBe(1);
  });

  it("a message is deleted 90 days after its last change", async () => {
    const { a, first, storeId } = await store();
    await send(storeId, MESSAGE).expect(204);
    const rule = t.app.get<RegisteredRule[]>(RETENTION_RULES, { strict: false }).find((r) => r.id === "inbox.store_messages")!;
    const runner = t.app.get(RetentionRunner, { strict: false });
    t.clock.advance(5 * DAY);
    const [message] = (await a.browser.get(messages(first)).expect(200)).body.data.items;
    await a.browser.patch(messages(first, `/${message.id}`), { status: "done" }).expect(200);
    // 94 days since it was written, 89 since it last changed: kept.
    t.clock.advance(89 * DAY);
    await runner.run(rule, { mode: "live" });
    expect(await t.prisma.storeMessage.count()).toBe(1);
    t.clock.advance(2 * DAY);
    await runner.run(rule, { mode: "live" });
    expect(await t.prisma.storeMessage.count()).toBe(0);
  });
});
