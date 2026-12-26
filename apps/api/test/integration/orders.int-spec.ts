import { randomUUID } from "node:crypto";
import { StoreVisits } from "@/modules/core/commerce/commerce.module";
import { accountsFixtures } from "./accounts-fixtures";
import { ADDRESS, commerceFixtures, type Live, SHOPPER } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** docs/features/commerce/orders.md, sales.md */
describe("Running a store's orders (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const { live, product, ways, shop, placing } = commerceFixtures(() => t, fx, () => admin);

  /** A store with a courier (50 EGP, free over 500) and one placed order of `quantity` bags at 100 EGP. */
  async function placed(s: Live, more: { quantity?: number; stock?: number; cost?: number; ip?: string; bag?: Awaited<ReturnType<typeof product>> } = {}) {
    const [courier] = await ways(s);
    const bag = more.bag ?? (await product(s, "Test bag", { price: 10000, stock: more.stock ?? 5 }));
    if (more.cost !== undefined) await s.browser.patch(`${bag.at}/variants/${bag.variantId}`, { cost: more.cost }).expect(200);
    const store = shop(s.storeId, more.ip);
    const quantity = more.quantity ?? 1;
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity }).expect(201)).body.data.token as string;
    const total = quantity * 10000 + (quantity * 10000 >= 50000 ? 0 : 5000);
    const answer = (await store.place(token, placing(courier!.id, total)).expect(200)).body.data as { reference: string; token: string };
    const order = await t.prisma.order.findFirstOrThrow({ where: { reference: answer.reference } });
    return { ...answer, id: order.id, at: `/v1/workspaces/${s.workspaceId}/orders/${order.id}`, bag, courier: courier!, store };
  }
  const stockOf = async (variantId: string) => (await t.prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock;
  /** The store's emails, in the order they were queued. */
  const storeEmails = async () => (await t.emails()).filter((mail) => mail.template.startsWith("store_"));
  const templates = async () => (await storeEmails()).map((mail) => `${mail.template}>${mail.to}`);

  it("runs an order from received to delivered: stock, stamps, the shopper told at each step, and the owner told of it", async () => {
    const s = await live();
    const o = await placed(s, { quantity: 2 });
    expect((await templates()).sort()).toEqual(["store_order_new>owner-1@example.test", "store_order_received>shopper-1@example.test"]);
    const owner = (await storeEmails()).find((mail) => mail.template === "store_order_new")!;
    expect(owner.params).toMatchObject({ reference: o.reference, shopper: "Test Shopper", link: expect.stringContaining(`/orders/${o.id}`) });

    const read = (await s.browser.get(o.at).expect(200)).body.data;
    expect(read).toMatchObject({ status: "received", paymentStatus: "unpaid", next: ["approved", "cancelled", "declined"], paymentNext: ["paid"], editable: true, subtotal: 20000, shipping: 5000, total: 25000, shopperEmail: "shopper-1@example.test" });
    expect(read.events).toEqual([{ kind: "placed", from: null, to: null, byName: null, at: expect.any(String) }]);

    await s.browser.post(`${o.at}/move`, { to: "approved" }).expect(204);
    expect(await stockOf(o.bag.variantId)).toBe(3);
    const movement = await t.prisma.stockMovement.findFirstOrThrow({ where: { variantId: o.bag.variantId, reason: "order_reserved" } });
    expect(movement).toMatchObject({ delta: -2, balance: 3 });

    await s.browser.post(`${o.at}/move`, { to: "shipped", courier: " Test Courier ", trackingNumber: "TRK-1" }).expect(204);
    // From here the business has an email of its own to be reached on (business-details.md).
    await s.browser.put(`/v1/workspaces/${s.workspaceId}/business-details`, { email: "hello@test-shop-1.example", showAddress: false }).expect(200);
    await s.browser.post(`${o.at}/move`, { to: "delivered" }).expect(204);
    const done = await t.prisma.order.findUniqueOrThrow({ where: { id: o.id }, include: { lines: true } });
    expect(done).toMatchObject({ status: "delivered", paymentStatus: "paid", courier: "Test Courier", trackingNumber: "TRK-1" });
    expect([done.approvedAt, done.shippedAt, done.deliveredAt, done.paidAt].every(Boolean)).toBe(true);
    expect(done.lines[0]!.fulfilledQuantity).toBe(2);

    expect((await templates()).slice(2)).toEqual(["store_order_approved>shopper-1@example.test", "store_order_shipped>shopper-1@example.test", "store_order_delivered>shopper-1@example.test"]);
    const shipped = (await storeEmails())[3]!;
    expect(shipped.params).toMatchObject({ courier: "Test Courier", trackingNumber: "TRK-1", link: expect.stringContaining(o.token) });
    expect(shipped.sender).toEqual({ name: expect.any(String), replyTo: "owner-1@example.test" });
    // A reply goes to the owner while the business gave no email, and to the business's once it did.
    expect((await storeEmails())[4]!.sender).toEqual({ name: shipped.sender!.name, replyTo: "hello@test-shop-1.example" });

    // The shopper's page: the steps, and the courier once it shipped.
    const page = (await o.store.order(o.reference, o.token).expect(200)).body.data;
    expect(page.steps.map((step: { status: string }) => step.status)).toEqual(["received", "approved", "shipped", "delivered"]);
    expect(page).toMatchObject({ status: "delivered", courier: "Test Courier", trackingNumber: "TRK-1" });
    await o.store.order(o.reference, "x".repeat(43)).expect(404);

    const history = (await s.browser.get(o.at).expect(200)).body.data.events;
    expect(history.map((event: { kind: string; to: string | null }) => `${event.kind}:${event.to ?? ""}`)).toEqual(["placed:", "status:approved", "status:shipped", "status:delivered", "payment:paid"]);
    expect(history[1].byName).toEqual(expect.any(String));
    expect(await t.prisma.auditEvent.count({ where: { action: "order.moved", targetId: o.id } })).toBe(3);
  });

  it("refuses a move that is not in the diagram, and asks whether a return goes back to stock", async () => {
    const s = await live();
    const o = await placed(s);
    const refused = await s.browser.post(`${o.at}/move`, { to: "shipped" }).expect(409);
    expect(refused.body).toMatchObject({ errorCode: "order_move_not_allowed", details: [{ field: "to", rule: "received" }] });
    await s.browser.post(`${o.at}/move`, { to: "bogus" }).expect(400);

    await s.browser.post(`${o.at}/move`, { to: "approved" }).expect(204);
    await s.browser.post(`${o.at}/move`, { to: "shipped" }).expect(204);
    await s.browser.post(`${o.at}/move`, { to: "delivered" }).expect(204);
    expect(await stockOf(o.bag.variantId)).toBe(4);
    const ask = await s.browser.post(`${o.at}/move`, { to: "returned" }).expect(400);
    expect(ask.body.details).toEqual([{ field: "restock", rule: "required" }]);
    await s.browser.post(`${o.at}/move`, { to: "returned", restock: true }).expect(204);
    expect(await stockOf(o.bag.variantId)).toBe(5);
    expect((await t.prisma.order.findUniqueOrThrow({ where: { id: o.id } })).restocked).toBe(true);
    expect((await s.browser.get(o.at).expect(200)).body.data.next).toEqual([]);
  });

  it("approves the last piece once: the second order waits for stock, and cancelling the first gives it back", async () => {
    const s = await live();
    const first = await placed(s, { stock: 1 });
    const second = await placed(s, { bag: first.bag, ip: "203.0.113.8" });

    const [a, b] = await Promise.all([s.browser.post(`${first.at}/move`, { to: "approved" }), s.browser.post(`${second.at}/move`, { to: "approved" })]);
    expect([a.status, b.status].sort()).toEqual([204, 409]);
    const refused = a.status === 409 ? a : b;
    expect(refused.body).toMatchObject({ errorCode: "not_enough_stock", details: [{ field: `variants.${first.bag.variantId}`, rule: "not_enough_stock" }] });
    expect(await stockOf(first.bag.variantId)).toBe(0);

    const approved = a.status === 204 ? first : second;
    const waiting = a.status === 204 ? second : first;
    await s.browser.post(`${approved.at}/move`, { to: "cancelled" }).expect(204);
    expect(await stockOf(first.bag.variantId)).toBe(1);
    await s.browser.post(`${waiting.at}/move`, { to: "approved" }).expect(204);
    expect(await stockOf(first.bag.variantId)).toBe(0);
  });

  it("marks payment by hand and undoes it", async () => {
    const s = await live();
    const o = await placed(s);
    await s.browser.put(`${o.at}/payment`, { to: "refunded" }).expect(409);
    await s.browser.put(`${o.at}/payment`, { to: "paid" }).expect(204);
    expect((await s.browser.get(o.at).expect(200)).body.data).toMatchObject({ paymentStatus: "paid", paymentNext: ["unpaid", "refunded"] });
    await s.browser.put(`${o.at}/payment`, { to: "unpaid" }).expect(204);
    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ paymentStatus: "unpaid", paidAt: null });
    expect(await t.prisma.auditEvent.count({ where: { action: "order.payment_set", targetId: o.id } })).toBe(2);
  });

  it("edits an order's quantities: totals from its own prices, stock follows once approved, the shopper is told", async () => {
    const s = await live();
    const o = await placed(s, { quantity: 2 });
    const line = (await s.browser.get(o.at).expect(200)).body.data.lines[0];
    await s.browser.post(`${o.at}/move`, { to: "approved" }).expect(204);
    expect(await stockOf(o.bag.variantId)).toBe(3);

    // A later price change does not reach the order.
    await s.browser.patch(`${o.bag.at}/variants/${o.bag.variantId}`, { price: 99900 }).expect(200);
    await s.browser.put(o.at, { lines: [{ id: line.id, quantity: 5 }] }).expect(204);
    // 5 × 100 is 500: shipping is free from 500.
    expect((await s.browser.get(o.at).expect(200)).body.data).toMatchObject({ subtotal: 50000, shipping: 0, total: 50000, lines: [{ quantity: 5, unitPrice: 10000, lineTotal: 50000 }] });
    expect(await stockOf(o.bag.variantId)).toBe(0);
    await s.browser.put(o.at, { lines: [{ id: line.id, quantity: 6 }] }).expect(409);
    await s.browser.put(o.at, { lines: [{ id: line.id, quantity: 0 }] }).expect(400);
    await s.browser.put(o.at, { lines: [{ id: randomUUID(), quantity: 1 }] }).expect(400);
    await s.browser.put(o.at, { lines: [{ id: line.id, quantity: 1 }], address: { ...ADDRESS, line: "7 Other Street" } }).expect(204);
    expect(await stockOf(o.bag.variantId)).toBe(4);
    expect((await t.prisma.order.findUniqueOrThrow({ where: { id: o.id } })).address).toMatchObject({ line: "7 Other Street" });
    expect((await templates()).filter((mail) => mail.startsWith("store_order_changed"))).toHaveLength(2);
    expect(await t.prisma.auditEvent.count({ where: { action: "order.edited", targetId: o.id } })).toBe(2);

    await s.browser.post(`${o.at}/move`, { to: "shipped" }).expect(204);
    expect((await s.browser.put(o.at, { lines: [{ id: line.id, quantity: 2 }] }).expect(409)).body.errorCode).toBe("order_not_editable");
  });

  it("takes an order typed in by the merchant: priced from the catalog, received, nothing taken until approved", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000, stock: 2 });
    const typed = await s.browser
      .post(`/v1/workspaces/${s.workspaceId}/orders`, { shopper: { name: "Test Caller", phone: "010 9999 0000" }, way: courier!.id, address: ADDRESS, language: "ar", lines: [{ variantId: bag.variantId, quantity: 2 }] })
      .expect((res) => { if (res.status !== 201) throw new Error(JSON.stringify(res.body)); });
    const order = await t.prisma.order.findUniqueOrThrow({ where: { id: typed.body.data.id } });
    expect(order).toMatchObject({ channel: "typed", status: "received", total: 25000, shopperPhone: "+201099990000", shopperEmail: "", language: "ar" });
    expect(await stockOf(bag.variantId)).toBe(2);
    // No email to send the shopper: none given.
    expect(await templates()).toEqual([]);
    expect(await t.prisma.auditEvent.count({ where: { action: "order.typed", targetId: order.id } })).toBe(1);

    const refused = await s.browser.post(`/v1/workspaces/${s.workspaceId}/orders`, { shopper: { name: "", phone: "1" }, way: randomUUID(), language: "en", lines: [{ variantId: bag.variantId, quantity: 3 }] }).expect(400);
    expect(refused.body.details).toEqual(expect.arrayContaining([{ field: "way", rule: "unknown" }, { field: "lines.0.quantity", rule: "not_enough_stock" }]));
  });

  it("finds orders by reference, phone or name, and counts what waits", async () => {
    const s = await live();
    const o = await placed(s);
    await placed(s, { bag: o.bag, ip: "203.0.113.8" });
    const list = (q: string) => s.browser.get(`/v1/workspaces/${s.workspaceId}/orders`).query({ q }).expect(200);
    expect((await list(o.reference)).body.data.items).toHaveLength(1);
    expect((await list("1234 5678")).body.data.items).toHaveLength(2);
    expect((await list("test shop")).body.data.items).toHaveLength(2);
    expect((await list("nobody")).body.data.items).toHaveLength(0);
    await s.browser.post(`${o.at}/move`, { to: "approved" }).expect(204);
    expect((await s.browser.get(`/v1/workspaces/${s.workspaceId}/orders/counts`).expect(200)).body.data).toMatchObject({ received: 1, approved: 1, shipped: 0, oldestReceivedAt: expect.any(String) });
  });

  it("lets a member run orders without seeing a cost, a money number or the shoppers; another workspace sees nothing", async () => {
    const s = await live();
    const o = await placed(s, { cost: 4000 });
    expect((await s.browser.get(o.at).expect(200)).body.data.lines[0].unitCost).toBe(4000);

    const member = await fx.member(s.accountId, [s.workspaceId]);
    const read = (await member.browser.get(o.at).expect(200)).body.data;
    expect(read.lines[0].unitCost).toBeNull();
    await member.browser.post(`${o.at}/move`, { to: "approved" }).expect(204);
    await member.browser.put(`${o.at}/note`, { note: "Call before noon" }).expect(204);
    expect((await member.browser.get(`/v1/workspaces/${s.workspaceId}/sales`).query({ period: "7d" }).expect(200)).body.data.money).toBeNull();
    await member.browser.get(`/v1/workspaces/${s.workspaceId}/shoppers`).expect(403);

    const other = await live("owner-2@example.test", "test-store-2");
    await other.browser.get(`/v1/workspaces/${other.workspaceId}/orders/${o.id}`).expect(404);
    await other.browser.post(`/v1/workspaces/${other.workspaceId}/orders/${o.id}/move`, { to: "shipped" }).expect(404);
    // Not in that workspace: it is not there for them.
    await other.browser.get(o.at).expect(404);
  });

  it("lists the store's shoppers from its orders", async () => {
    const s = await live();
    const o = await placed(s);
    await placed(s, { bag: o.bag, ip: "203.0.113.8" });
    const shoppers = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/shoppers`).expect(200)).body.data;
    expect(shoppers.items).toEqual([{ name: SHOPPER.name, phone: "+201012345678", email: "shopper-1@example.test", orders: 2, total: 30000, firstAt: expect.any(String), lastAt: expect.any(String) }]);
  });

  it("lists the words shoppers searched several times and did not find: never one person's, never a phone, never another store's", async () => {
    const s = await live();
    const other = await live("owner-2@example.test", "test-store-2");
    const from = (n: number, store = s) => shop(store.storeId, `203.0.113.${String(n)}`);
    const read = async (store = s, query: object = { period: "7d" }) => (await store.browser.get(`/v1/workspaces/${store.workspaceId}/sales`).query(query).expect(200)).body.data.visits.missedSearches;
    // One person asking again within the hour is one search.
    for (let i = 0; i < 4; i += 1) await from(1).missed("Leather  belt").expect(204);
    await from(2).missed("leather belt").expect(204);
    expect(await read()).toEqual([]);
    await from(3).missed("LEATHER BELT").expect(204);
    for (const n of [1, 2, 3, 4]) await from(n).missed("حزام جلد").expect(204);
    // What may be about a person is not kept at all.
    for (const n of [1, 2, 3]) for (const words of ["010 1234 5678", "shopper-1@example.test", "a gift for my friend test shopper"]) await from(n).missed(words).expect(204);
    expect(await read()).toEqual([{ words: "حزام جلد", times: 4 }, { words: "leather belt", times: 3 }]);
    expect(await t.prisma.storeMissedSearch.count()).toBe(2);
    expect(await read(other)).toEqual([]);

    // Days of the period add up, and what is before it is not in it.
    t.clock.advance(24 * 60 * 60 * 1000);
    await from(9).missed("leather belt").expect(204);
    expect(await read()).toEqual([{ words: "leather belt", times: 4 }, { words: "حزام جلد", times: 4 }]);
    expect(await read(s, { period: "today" })).toEqual([]);
    await from(1).missed("x".repeat(81)).expect(400);
  });

  it("counts the period's sales and visits, beside the period before, in the store's days", async () => {
    const s = await live();
    const o = await placed(s, { quantity: 2, cost: 4000 });
    await s.browser.post(`${o.at}/move`, { to: "approved" }).expect(204);
    await s.browser.post(`${o.at}/move`, { to: "shipped" }).expect(204);
    await s.browser.post(`${o.at}/move`, { to: "delivered" }).expect(204);
    const lost = await placed(s, { bag: o.bag, ip: "203.0.113.8" });
    await s.browser.post(`${lost.at}/move`, { to: "declined" }).expect(204);

    const store = shop(s.storeId);
    await store.visit({ page: "product", entry: true }).expect(204);
    await store.visit({ page: "products", entry: false }).expect(204);
    await store.visit({ page: "home", entry: true }).expect(204);
    await store.visit({ page: "nowhere", entry: true }).expect(400);
    // The hour rolled into its day by the worker, and the hour after still in Redis.
    t.clock.advance(60 * 60 * 1000);
    await t.app.get(StoreVisits).rollUp();
    await store.visit({ page: "home", entry: true }).expect(204);

    const sales = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/sales`).query({ period: "7d" }).expect(200)).body.data;
    expect(sales.period).toMatchObject({ timeZone: "Africa/Cairo" });
    expect(sales.money).toMatchObject({ received: { now: 25000, before: 0 }, delivered: { now: 25000 }, paid: { now: 25000 }, averageOrder: { now: 25000 }, kept: { now: 20000 - 8000 }, linesWithoutCost: 0 });
    expect(sales.orders.count).toEqual({ now: 2, before: 0 });
    expect(sales.orders.byDay).toHaveLength(7);
    expect(sales.ends.find((end: { status: string }) => end.status === "declined")).toMatchObject({ orders: 1, share: 0.5 });
    expect(sales.products.byPieces[0]).toMatchObject({ variantId: o.bag.variantId, pieces: 2 });
    expect(sales.visits).toMatchObject({ visits: { now: 3, before: 0 }, views: { now: 4 }, ordered: { now: 2 / 3 } });
    expect(sales.visits.landings).toEqual([
      { page: "home", visits: 2 },
      { page: "product", visits: 1 },
    ]);
    expect(await t.prisma.storeVisitDay.count({ where: { storeId: s.storeId } })).toBe(1);

    await s.browser.get(`/v1/workspaces/${s.workspaceId}/sales`).query({ period: "range", first: "2027-03-10", last: "2027-03-01" }).expect(400);
  });
});
