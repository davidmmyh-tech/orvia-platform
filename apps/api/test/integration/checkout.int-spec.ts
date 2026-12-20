import { randomUUID } from "node:crypto";
import { EGYPT_GOVERNORATES } from "@orvistra/templates";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const KEY = "test-storefront-internal-key-current-not-real";
const STARTER = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const FACTS = { country: "EG", languages: ["en", "ar"], defaultLanguage: "en" };
const text = (en: string, ar = "") => ({ en, ar });
const CAIRO = EGYPT_GOVERNORATES.find((place) => place.key === "CAI")!;
const ALEX = EGYPT_GOVERNORATES.find((place) => place.key === "ALX")!;
const SHOPPER = { name: "Test Shopper", phone: "010 1234 5678", email: "Shopper-1@example.test" };
const ADDRESS = { governorate: "CAI", area: CAIRO.areas[0]!.key, line: "5 Test Street, floor 2" };

/** docs/features/commerce/checkout.md */
describe("Cart and checkout (integration)", () => {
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

  /** A subscribed account whose first workspace has a published store selling in EGP. */
  async function live(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const now = t.clock.now();
    const pkg = await t.prisma.package.create({
      data: {
        key: `starter-${slug}`,
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: now,
        publishedAt: now,
        versions: { create: { version: 1, name: { en: "Test Starter", ar: "باقة الاختبار" }, description: { en: "A test package.", ar: "باقة اختبار." }, limits: STARTER, createdAt: now, prices: { create: [{ region: "egypt", period: "month_1", amount: 34900, currency: "EGP" }] } } },
      },
    });
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: randomUUID() }).expect(201);
    const workspaceId = a.workspaces[0]!.id;
    const storeId = (await a.browser.put(`/v1/workspaces/${workspaceId}/store`, { ...FACTS, slug }).expect(200)).body.data.id as string;
    await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${workspaceId}`, { given: true, reason: "Testing a store before launch" }).expect(200);
    await writePolicies(t.prisma, storeId);
    await a.browser.post(`/v1/workspaces/${workspaceId}/store/publish`, {}).expect(200);
    const base = `/v1/workspaces/${workspaceId}/catalog`;
    await a.browser.put(base, { currency: "EGP" }).expect(200);
    return { ...a, workspaceId, storeId, base };
  }
  type Live = Awaited<ReturnType<typeof live>>;

  async function product(s: Live, title: string, more: { price?: number; stock?: number; fields?: object[] } = {}) {
    const made = (await s.browser.post(`${s.base}/products`, { title: text(title) }).expect(201)).body.data;
    const at = `${s.base}/products/${made.id as string}`;
    await s.browser.patch(`${at}/variants/${made.variants[0].id as string}`, { price: more.price ?? 10000, stock: more.stock ?? 5 }).expect(200);
    const fields = more.fields ? (await s.browser.put(`${at}/buyer-fields`, { fields: more.fields }).expect(200)).body.data.buyerFields : [];
    await s.browser.post(`${at}/publish`).expect(200);
    return { id: made.id as string, at, variantId: made.variants[0].id as string, fields: fields as Array<{ id: string }> };
  }

  async function ways(s: Live, list: object[] = [{ kind: "delivery", name: text("Courier", "مندوب"), price: 5000, freeOver: 50000, deliveryTime: text("2 to 4 days") }]) {
    return (await s.browser.put(`${s.base}/shipping`, { ways: list }).expect(200)).body.data.ways as Array<{ id: string; kind: string }>;
  }

  const shop = (storeId: string, ip = "203.0.113.7") => ({
    cart: (token?: string, query = "") => {
      const call = t.http().get(`/v1/storefront/cart${query}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip);
      return token ? call.set("x-orvistra-cart", token) : call;
    },
    add: (token: string | undefined, body: object) => {
      const call = t.http().post("/v1/storefront/cart/lines").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip).send(body);
      return token ? call.set("x-orvistra-cart", token) : call;
    },
    change: (token: string, lineId: string, quantity: number) =>
      t.http().patch(`/v1/storefront/cart/lines/${lineId}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip).set("x-orvistra-cart", token).send({ quantity }),
    place: (token: string | undefined, body: object) => {
      const call = t.http().post("/v1/storefront/orders").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip).send(body);
      return token ? call.set("x-orvistra-cart", token) : call;
    },
    order: (reference: string, token: string) => t.http().get(`/v1/storefront/orders/${reference}`).query({ token }).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId),
  });
  const placing = (way: string, expectedTotal: number, more: object = {}) => ({ key: randomUUID().replaceAll("-", ""), way, expectedTotal, shopper: SHOPPER, address: ADDRESS, channel: "website", language: "en", ...more });

  it("takes a guest's cash order: two products, the total the API worked out, name, phone and email", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000 });
    const mug = await product(s, "Test mug", { price: 2500, stock: 10 });
    const store = shop(s.storeId);

    const first = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data;
    expect(first.token).toEqual(expect.any(String));
    const token = first.token as string;
    const cart = (await store.add(token, { variantId: mug.variantId, quantity: 2 }).expect(201)).body.data;
    expect(cart).toMatchObject({ token: null, currency: "EGP", minorUnits: 2, count: 3, subtotal: 15000, way: courier!.id, shipping: 5000, total: 20000, blocked: null, chatOffered: false });
    expect(cart.lines.map((line: { title: { en: string }; state: string; lineTotal: number }) => [line.title.en, line.state, line.lineTotal])).toEqual([
      ["Test bag", "available", 10000],
      ["Test mug", "available", 5000],
    ]);

    const placed = (await store.place(token, placing(courier!.id, 20000)).expect(200)).body.data;
    expect(placed).toEqual({ reference: expect.stringMatching(/^[A-HJ-NP-Z2-9]{8}$/), token: expect.any(String), chatPhone: null });
    const order = await t.prisma.order.findFirstOrThrow({ include: { lines: { orderBy: { position: "asc" } } } });
    expect(order).toMatchObject({ storeId: s.storeId, status: "received", paymentStatus: "unpaid", paymentMethod: "cash", channel: "website", currency: "EGP", subtotal: 15000, shipping: 5000, total: 20000, shopperName: "Test Shopper", shopperPhone: "+201012345678", shopperEmail: "shopper-1@example.test" });
    expect(order.address).toEqual({ governorate: { key: "CAI", name: CAIRO.name }, area: CAIRO.areas[0], city: null, line: "5 Test Street, floor 2" });
    expect(order.lines.map((line) => [line.quantity, line.unitPrice, line.lineTotal, (line.title as { en: string }).en])).toEqual([
      [1, 10000, 10000, "Test bag"],
      [2, 2500, 5000, "Test mug"],
    ]);
    // Nothing reserved; the cart is gone.
    expect((await t.prisma.productVariant.findUniqueOrThrow({ where: { id: bag.variantId } })).stock).toBe(5);
    expect((await store.cart(token).expect(200)).body.data).toMatchObject({ lines: [], blocked: "empty" });

    // The confirmation page opens with the link's secret only.
    const seen = (await store.order(placed.reference, placed.token).expect(200)).body.data;
    expect(seen).toMatchObject({ reference: placed.reference, status: "received", total: 20000, shipping: 5000, way: { id: courier!.id, cost: 5000 }, shopperName: "Test Shopper", lines: [{ quantity: 1 }, { quantity: 2 }] });
    expect(JSON.stringify(seen)).not.toMatch(/shopper-1@example.test|\+201012345678/);
    await store.order(placed.reference, "x".repeat(43)).expect(404);
    await store.order(placed.reference, "short").expect(404);
  });

  it("makes one order of the same key pressed twice, also at once", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag");
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    const body = placing(courier!.id, 15000);
    const [a, b] = await Promise.all([store.place(token, body), store.place(token, body)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.data).toEqual(b.body.data);
    const again = (await store.place(token, body).expect(200)).body.data;
    expect(again).toEqual(a.body.data);
    expect(await t.prisma.order.count()).toBe(1);
  });

  it("refuses a total that changed after the cart was read, and takes the new one", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000 });
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    await s.browser.patch(`${bag.at}/variants/${bag.variantId}`, { price: 12500 }).expect(200);

    const refused = await store.place(token, placing(courier!.id, 15000)).expect(409);
    expect(refused.body.errorCode).toBe("order_total_changed");
    expect(await t.prisma.order.count()).toBe(0);
    const now = (await store.cart(token).expect(200)).body.data;
    expect(now).toMatchObject({ subtotal: 12500, total: 17500 });
    await store.place(token, placing(courier!.id, 17500)).expect(200);
  });

  it("keeps the shopper's answers to a product's questions on the order line", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const ring = await product(s, "Test ring", { fields: [{ label: text("Engraving", "النقش"), required: true, maxLength: 20 }, { label: text("Gift note"), required: false }] });
    const [engraving] = ring.fields;
    const store = shop(s.storeId);
    expect((await store.add(undefined, { variantId: ring.variantId, quantity: 1 }).expect(400)).body.details).toEqual([{ field: `answers.${engraving!.id}`, rule: "required" }]);
    await store.add(undefined, { variantId: ring.variantId, quantity: 1, answers: { [engraving!.id]: "x".repeat(21) } }).expect(400);
    const cart = (await store.add(undefined, { variantId: ring.variantId, quantity: 1, answers: { [engraving!.id]: "  Test  A " } }).expect(201)).body.data;
    expect(cart.lines[0].answers).toEqual([{ label: text("Engraving", "النقش"), answer: "Test A" }]);
    // The same answers add to the line; others make another.
    await store.add(cart.token, { variantId: ring.variantId, quantity: 1, answers: { [engraving!.id]: "Test A" } }).expect(201);
    const both = (await store.add(cart.token, { variantId: ring.variantId, quantity: 1, answers: { [engraving!.id]: "Test B" } }).expect(201)).body.data;
    expect(both.lines.map((line: { quantity: number }) => line.quantity)).toEqual([2, 1]);

    await store.place(cart.token, placing(courier!.id, both.total)).expect(200);
    const lines = await t.prisma.orderLine.findMany({ orderBy: { position: "asc" } });
    expect(lines.map((line) => [line.quantity, line.answers])).toEqual([
      [2, [{ label: text("Engraving", "النقش"), answer: "Test A" }]],
      [1, [{ label: text("Engraving", "النقش"), answer: "Test B" }]],
    ]);
  });

  it("shows a line that can no longer be bought and leaves it out; fewer left counts what is left", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000, stock: 5 });
    const mug = await product(s, "Test mug", { price: 2000, stock: 5 });
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    await store.add(token, { variantId: mug.variantId, quantity: 4 }).expect(201);
    expect((await store.add(token, { variantId: mug.variantId, quantity: 2 }).expect(409)).body.errorCode).toBe("not_enough_stock");

    await s.browser.post(`${bag.at}/unpublish`).expect(200);
    await s.browser.patch(`${mug.at}/variants/${mug.variantId}`, { stock: 3 }).expect(200);
    const cart = (await store.cart(token).expect(200)).body.data;
    expect(cart.lines.map((line: { state: string; counted: number; lineTotal: number }) => [line.state, line.counted, line.lineTotal])).toEqual([
      ["unavailable", 0, 0],
      ["fewer_left", 3, 6000],
    ]);
    expect(cart).toMatchObject({ count: 3, subtotal: 6000 });
    expect((await store.add(token, { variantId: bag.variantId, quantity: 1 }).expect(409)).body.errorCode).toBe("product_unavailable");

    await store.place(token, placing(courier!.id, cart.total)).expect(200);
    expect((await t.prisma.orderLine.findMany()).map((line) => line.quantity)).toEqual([3]);

    // A cart with nothing that can be bought is not ordered.
    const other = (await store.add(undefined, { variantId: mug.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    await s.browser.patch(`${mug.at}/variants/${mug.variantId}`, { stock: 0 }).expect(200);
    expect((await store.cart(other).expect(200)).body.data.blocked).toBe("nothing_available");
    expect((await store.place(other, placing(courier!.id, 5000)).expect(409)).body).toMatchObject({ errorCode: "checkout_blocked", details: [{ field: "cart", rule: "nothing_available" }] });
  });

  it("offers the ways that reach the shopper, free over an amount, a pick-up anywhere, and the shopper's choice", async () => {
    const s = await live();
    const [courier, cairo, pickup] = await ways(s, [
      { kind: "delivery", name: text("Courier"), price: 6000, freeOver: 20000 },
      { kind: "delivery", name: text("Cairo courier"), price: 3000, zones: ["CAI", "GIZ"], deliveryTime: text("Next day") },
      { kind: "pickup", name: text("Pick up"), price: 0, pickupAddress: text("Test shop, 1 Test Street") },
    ]);
    const bag = await product(s, "Test bag", { price: 10000, stock: 9 });
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    const at = async (query: string) => (await store.cart(token, query).expect(200)).body.data;

    expect((await at("?zone=ALX")).ways.map((way: { id: string; cost: number }) => [way.id, way.cost])).toEqual([
      [courier!.id, 6000],
      [pickup!.id, 0],
    ]);
    expect(await at("?zone=CAI")).toMatchObject({ way: pickup!.id, shipping: 0, total: 10000 });
    expect(await at(`?zone=CAI&way=${cairo!.id}`)).toMatchObject({ way: cairo!.id, shipping: 3000, total: 13000 });
    await store.add(token, { variantId: bag.variantId, quantity: 1 }).expect(201);
    expect(await at(`?zone=ALX&way=${courier!.id}`)).toMatchObject({ shipping: 0, total: 20000 });

    // A way that does not reach the address is refused; a pick-up needs no address.
    const alexAddress = { governorate: "ALX", area: ALEX.areas[0]!.key, line: "1 Test Road" };
    expect((await store.place(token, placing(cairo!.id, 23000, { address: alexAddress })).expect(409)).body.errorCode).toBe("shipping_way_unavailable");
    expect((await store.place(token, placing(courier!.id, 20000, { address: { governorate: "CAI", area: "other", line: "x" } })).expect(400)).body.details).toEqual([{ field: "address.areaText", rule: "required" }]);
    await store.place(token, placing(pickup!.id, 20000, { address: undefined })).expect(200);
    const order = await t.prisma.order.findFirstOrThrow();
    expect(order.address).toBeNull();
    expect(order.shippingWay).toMatchObject({ id: pickup!.id, kind: "pickup", cost: 0, pickupAddress: text("Test shop, 1 Test Street") });
  });

  it("checks the shopper's details, and takes an order through chat only where the store has a number for it", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag");
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    const bad = await store.place(token, placing(courier!.id, 15000, { shopper: { name: " ", phone: "0221234567", email: "nope" }, channel: "chat" })).expect(400);
    expect(bad.body.details).toEqual(expect.arrayContaining([{ field: "shopper.name", rule: "required" }, { field: "shopper.phone", rule: "invalid" }, { field: "shopper.email", rule: "invalid" }, { field: "channel", rule: "not_offered" }]));

    expect((await s.browser.put(`${s.base}/shipping/order-chat`, { phone: "12345" }).expect(400)).body.details).toEqual([{ field: "phone", rule: "invalid" }]);
    await s.browser.put(`${s.base}/shipping/order-chat`, { phone: "0100 000 0001" }).expect(200);
    expect((await store.cart(token).expect(200)).body.data.chatOffered).toBe(true);
    const placed = (await store.place(token, placing(courier!.id, 15000, { channel: "chat" })).expect(200)).body.data;
    expect(placed.chatPhone).toBe("+201000000001");
    expect((await t.prisma.order.findFirstOrThrow()).channel).toBe("chat");
  });

  it("limits orders per phone and email in a store, and opens no cart of another store", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { stock: 50 });
    for (let n = 0; n < 6; n += 1) {
      const store = shop(s.storeId, `203.0.113.${String(10 + n)}`);
      const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
      await store.place(token, placing(courier!.id, 15000)).expect(n < 5 ? 200 : 429);
    }
    expect(await t.prisma.order.count()).toBe(5);

    const other = await live("owner-2@example.test", "test-store-2");
    const token = (await shop(s.storeId).add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    expect((await shop(other.storeId).cart(token).expect(200)).body.data).toMatchObject({ lines: [], blocked: "empty" });
    // A variant of another store is not on this one.
    expect((await shop(other.storeId).add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(409)).body.errorCode).toBe("product_unavailable");
  });

  it("takes no cart change and no order while the store is not public", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag");
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    await t.setFlag("storefront", false);
    expect((await store.add(token, { variantId: bag.variantId, quantity: 1 }).expect(409)).body.errorCode).toBe("store_not_open");
    expect((await store.place(token, placing(courier!.id, 15000)).expect(409)).body.errorCode).toBe("store_not_open");
    await t.setFlag("storefront", true);
    await s.browser.delete(`/v1/workspaces/${s.workspaceId}/store/publish`).expect(200);
    expect((await store.place(token, placing(courier!.id, 15000)).expect(409)).body.errorCode).toBe("store_not_open");
    expect(await t.prisma.order.count()).toBe(0);
  });

  describe("the merchant's shipping", () => {
    it("saves the whole list in order, checks it, and writes an audit event; a member reads it and changes nothing", async () => {
      const s = await live();
      const saved = await ways(s, [
        { kind: "delivery", name: text("Courier"), price: 5000 },
        { kind: "pickup", name: text("Pick up"), price: 0, pickupAddress: text("Test shop") },
      ]);
      const read = (await s.browser.get(`${s.base}/shipping`).expect(200)).body.data;
      expect(read).toMatchObject({ country: "EG", currency: "EGP", minorUnits: 2, orderChatPhone: null, canManage: true });
      expect(read.ways.map((way: { kind: string }) => way.kind)).toEqual(["delivery", "pickup"]);

      // Kept by id, reordered, one removed.
      const after = await ways(s, [{ id: saved[1]!.id, kind: "pickup", name: text("Pick up"), price: 0, pickupAddress: text("Test shop") }]);
      expect(after.map((way) => way.id)).toEqual([saved[1]!.id]);
      expect(await t.prisma.auditEvent.count({ where: { action: "shipping.saved", targetId: s.storeId } })).toBe(2);

      const refused = await s.browser
        .put(`${s.base}/shipping`, {
          ways: [
            { kind: "delivery", name: text(""), price: 100, zones: ["XXX"] },
            { kind: "pickup", name: text("Pick up"), price: 0, zones: ["CAI"] },
            { id: randomUUID(), kind: "pickup", name: text("Pick up"), price: 0, pickupAddress: text("x") },
          ],
        })
        .expect(400);
      expect(refused.body.details).toEqual(expect.arrayContaining([{ field: "ways.0.name", rule: "required" }, { field: "ways.0.zones", rule: "unknown" }, { field: "ways.1.zones", rule: "not_taken" }, { field: "ways.1.pickupAddress", rule: "required" }]));

      const member = await fx.member(s.accountId, [s.workspaceId]);
      expect((await member.browser.get(`${s.base}/shipping`).expect(200)).body.data.canManage).toBe(false);
      await member.browser.put(`${s.base}/shipping`, { ways: [] }).expect(403);
      await member.browser.put(`${s.base}/shipping/order-chat`, { phone: null }).expect(403);
    });
  });

  it("counts carts and orders for staff, and only for staff admins", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag");
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201);
    await store.place(token, placing(courier!.id, 15000)).expect(200);
    expect((await admin.get("/v1/admin/catalog/checkout/numbers").expect(200)).body.data).toEqual({ storesTakingOrders: 1, carts: 1, ordersLast7Days: 1, chatOrdersLast7Days: 0 });
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    const editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    await editor.get("/v1/admin/catalog/checkout/numbers").expect(403);
  });
});
