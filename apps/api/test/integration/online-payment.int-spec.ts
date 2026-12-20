import { sealSecret } from "@/common/security/secret-box";
import type { SimulatedStorePayments } from "@/infra/providers/store-payments/adapters/simulated-store-payments.adapter";
import { STORE_GATEWAYS, type GatewayPayment, type StoreGateways } from "@/infra/providers/store-payments/store-payments.port";
import { OnlinePayments } from "@/modules/core/commerce/commerce.module";
import { accountsFixtures } from "./accounts-fixtures";
import { commerceFixtures, type Live } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const MINUTE = 60 * 1000;
const KEY = "sim_sk_test-store-key-not-real";

/** docs/features/commerce/online-payment.md */
describe("Paying a store online on its own gateway (integration)", () => {
  let t: TestApp;
  let gateway: SimulatedStorePayments;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
    gateway = t.app.get<StoreGateways>(STORE_GATEWAYS).byName("simulated") as SimulatedStorePayments;
  });
  beforeEach(async () => {
    await t.reset();
    gateway.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront", "store_payments"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const { live, product, ways, shop, placing } = commerceFixtures(() => t, fx, () => admin);
  const payments = (s: Live) => `/v1/workspaces/${s.workspaceId}/catalog/payments`;
  const stockOf = async (variantId: string) => (await t.prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock;
  const storeEmails = async () => (await t.emails()).filter((mail) => mail.template.startsWith("store_"));
  const send = (storeId: string, message: { rawBody: Buffer; headers: Record<string, string | undefined> }, name = "simulated") =>
    t.http().post(`/v1/store-payments/${storeId}/${name}/messages`).set(message.headers as Record<string, string>).set("content-type", "application/json").send(message.rawBody.toString());

  /** A live store with a courier (50 EGP), a bag at 100 EGP (5 in stock) and its gateway connected. */
  async function connected() {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000, stock: 5 });
    await s.browser.put(payments(s), { gateway: "simulated", keys: { secretKey: KEY } }).expect(200);
    return { s, courier: courier!, bag };
  }

  /** A guest's cart with one bag, placed to be paid online. */
  async function placeOnline(c: Awaited<ReturnType<typeof connected>>, status = 200, more: object = {}) {
    const store = shop(c.s.storeId);
    const token = (await store.add(undefined, { variantId: c.bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    const body = placing(c.courier.id, 15000, { payment: "online", ...more });
    const res = await store.place(token, body).expect(status);
    const order = await t.prisma.order.findFirst({ where: { storeId: c.s.storeId }, orderBy: { placedAt: "desc" }, include: { payment: true } });
    return { res, token, body, store, order: order! };
  }

  /** The gateway's payment for an order, as its message would carry it. */
  const told = (paymentId: string): GatewayPayment => gateway.paymentFor(paymentId)!;

  it("offers cash only until a gateway is connected; the keys are tested, sealed and never answered back", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000, stock: 5 });
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    expect((await store.cart(token).expect(200)).body.data.onlinePayment).toBeNull();
    await store.place(token, placing(courier!.id, 15000, { payment: "online" })).expect(400).expect((res) => expect(res.body.details).toEqual([{ field: "payment", rule: "not_offered" }]));

    const empty = (await s.browser.get(payments(s)).expect(200)).body.data;
    expect(empty).toMatchObject({ open: true, gateways: [{ name: "simulated", simulated: true, keyFields: [{ name: "secretKey", secret: true }] }], connected: null });

    await s.browser.put(payments(s), { gateway: "simulated", keys: { secretKey: "sim_sk_refuse-this" } }).expect(400).expect((res) => expect(res.body.errorCode).toBe("store_gateway_keys_refused"));
    await s.browser.put(payments(s), { gateway: "simulated", keys: { secretKey: KEY, extra: "x" } }).expect(400).expect((res) => expect(res.body.details).toEqual([{ field: "keys", rule: "invalid" }]));
    await s.browser.put(payments(s), { gateway: "other", keys: { secretKey: KEY } }).expect(400);

    const saved = await s.browser.put(payments(s), { gateway: "simulated", keys: { secretKey: KEY } }).expect(200);
    expect(saved.body.data.connected).toMatchObject({ gateway: "simulated", simulated: true, state: "working", shown: {} });
    const read = await s.browser.get(payments(s)).expect(200);
    for (const answer of [saved.text, read.text, (await store.cart(token).expect(200)).text]) expect(answer).not.toContain(KEY);
    const row = await t.prisma.storeGatewayAccount.findUniqueOrThrow({ where: { storeId: s.storeId } });
    expect(row.keys).not.toContain("sim_sk");
    expect(await t.prisma.auditEvent.findFirst({ where: { action: "store.gateway_connected", targetId: s.storeId } })).toMatchObject({ after: { gateway: "simulated", simulated: true } });
    expect(JSON.stringify(await t.prisma.auditEvent.findMany())).not.toContain(KEY);
    expect((await store.cart(token).expect(200)).body.data.onlinePayment).toEqual({ simulated: true });

    // The kill switch: checkout offers cash only and connecting is closed.
    await t.setFlag("store_payments", false);
    expect((await store.cart(token).expect(200)).body.data.onlinePayment).toBeNull();
    await s.browser.put(payments(s), { gateway: "simulated", keys: { secretKey: KEY } }).expect(403).expect((res) => expect(res.body.errorCode).toBe("store_payments_closed"));
    await t.setFlag("store_payments", true);

    await s.browser.delete(payments(s)).expect(204);
    expect((await s.browser.get(payments(s)).expect(200)).body.data.connected).toBeNull();
    expect(await t.prisma.auditEvent.count({ where: { action: "store.gateway_disconnected", targetId: s.storeId } })).toBe(1);
  });

  it("holds the stock while the shopper pays; the signed message sends the order to the merchant, once", async () => {
    const c = await connected();
    gateway.willAnswer("pending");
    const { res, token, store, order } = await placeOnline(c);
    expect(res.body.data).toMatchObject({ reference: order.reference, payUrl: expect.stringContaining("/order?") });
    expect(order).toMatchObject({ status: "awaiting_payment", paymentMethod: "online", paymentStatus: "unpaid", heldAtPlacing: true, payment: { state: "pending", amount: 15000, currency: "EGP" } });
    expect(await stockOf(c.bag.variantId)).toBe(4);
    // Nobody is told yet, the merchant's list does not show it, and the cart stays.
    expect(await storeEmails()).toEqual([]);
    expect((await c.s.browser.get(`/v1/workspaces/${c.s.workspaceId}/orders`).expect(200)).body.data.items).toEqual([]);
    expect((await store.cart(token).expect(200)).body.data.lines).toHaveLength(1);
    expect((await store.order(order.reference, res.body.data.token).expect(200)).body.data).toMatchObject({ status: "awaiting_payment", paymentMethod: "online", payment: { state: "pending", payUrl: expect.any(String) }, steps: [] });

    const paid = gateway.settle(told(order.payment!.id).gatewayPaymentId, "paid");
    const message = gateway.message(KEY, paid);
    await send(c.s.storeId, message).expect(204);
    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: "received", paymentStatus: "paid", paidAt: expect.any(Date) });
    expect((await storeEmails()).map((mail) => mail.template).sort()).toEqual(["store_order_new", "store_order_received"]);
    expect((await store.cart(token).expect(200)).body.data.lines).toEqual([]);
    expect(await stockOf(c.bag.variantId)).toBe(4);

    // The same message again changes nothing.
    const events = await t.prisma.orderEvent.count({ where: { orderId: order.id } });
    await send(c.s.storeId, message).expect(204);
    expect(await t.prisma.orderEvent.count({ where: { orderId: order.id } })).toBe(events);
    expect(await storeEmails()).toHaveLength(2);

    // Approving confirms: the stock was taken when it was placed.
    const at = `/v1/workspaces/${c.s.workspaceId}/orders/${order.id}`;
    const read = (await c.s.browser.get(at).expect(200)).body.data;
    expect(read).toMatchObject({ paymentMethod: "online", paymentStatus: "paid", paymentNext: [], editable: false });
    await c.s.browser.post(`${at}/move`, { to: "approved" }).expect(204);
    expect(await stockOf(c.bag.variantId)).toBe(4);
    // Paid online: never edited, never marked by hand.
    await c.s.browser.put(at, { lines: [{ id: (await t.prisma.orderLine.findFirstOrThrow({ where: { orderId: order.id } })).id, quantity: 2 }] }).expect(409).expect((res) => expect(res.body.errorCode).toBe("order_not_editable"));
    await c.s.browser.put(`${at}/payment`, { to: "refunded" }).expect(409);

    // The merchant refunds in their gateway; its message says so.
    await send(c.s.storeId, gateway.message(KEY, gateway.settle(paid.gatewayPaymentId, "refunded"))).expect(204);
    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: "approved", paymentStatus: "refunded" });
  });

  it("marks nothing for a wrong signature, another store's message, or another amount", async () => {
    const c = await connected();
    gateway.willAnswer("pending");
    const { order } = await placeOnline(c);
    const paid = gateway.settle(told(order.payment!.id).gatewayPaymentId, "paid");

    await send(c.s.storeId, gateway.message("sim_sk_another-key", paid)).expect(401);
    await send(c.s.storeId, gateway.message(KEY, { ...paid, amount: paid.amount + 100 })).expect(204);
    await send(c.s.storeId, gateway.message(KEY, { ...paid, currency: "USD" })).expect(204);
    await send(c.s.storeId, gateway.message(KEY, paid), "unknown").expect(404);
    const other = await live("owner-2@example.test", "test-store-2");
    await send(other.storeId, gateway.message(KEY, paid)).expect(404);

    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: "awaiting_payment", paymentStatus: "unpaid" });
    expect(await t.prisma.storeGatewayMessage.count({ where: { outcome: "mismatch" } })).toBe(2);
    expect((await admin.get("/v1/admin/catalog/payments/numbers").expect(200)).body.data).toMatchObject({ storesConnected: 1, awaiting: 1, mismatchesLast7Days: 2 });
  });

  it("ends an unpaid order after its 30 minutes with its stock back, and marks money that came too late", async () => {
    const c = await connected();
    gateway.willAnswer("pending");
    const { order, res, store } = await placeOnline(c);
    expect(await stockOf(c.bag.variantId)).toBe(4);
    const sweep = () => t.app.get(OnlinePayments).sweep();

    t.clock.advance(29 * MINUTE);
    await sweep();
    expect((await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("awaiting_payment");

    t.clock.advance(2 * MINUTE);
    await sweep();
    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { payment: true } })).toMatchObject({ status: "cancelled", paymentStatus: "unpaid", endedAt: expect.any(Date), payment: { state: "expired" } });
    expect(await stockOf(c.bag.variantId)).toBe(5);
    expect(await storeEmails()).toEqual([]);
    expect((await store.order(order.reference, res.body.data.token).expect(200)).body.data).toMatchObject({ status: "cancelled", payment: { state: "expired", payUrl: null } });

    // Paid after all, too late: the money is marked so the merchant gives it back.
    await send(c.s.storeId, gateway.message(KEY, gateway.settle(told(order.payment!.id).gatewayPaymentId, "paid"))).expect(204);
    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: "cancelled", paymentStatus: "paid" });
  });

  it("asks the gateway when the shopper comes back, and the hold asks once more before it ends", async () => {
    const c = await connected();
    // The simulator pays at once, as a shopper who paid on the gateway's page; no message came.
    const { order, res } = await placeOnline(c);
    const check = (reference: string, token: string) => t.http().post(`/v1/storefront/orders/${reference}/payment-check`).set("x-orvistra-internal-key", "test-storefront-internal-key-current-not-real").set("x-orvistra-store-id", c.s.storeId).query({ token });
    expect((await check(order.reference, "x".repeat(43)).expect(404)).body.errorCode).toBe("not_found");
    expect((await check(order.reference, res.body.data.token).expect(200)).body.data).toMatchObject({ status: "received", paymentStatus: "paid", steps: [{ status: "received" }] });

    gateway.willAnswer("pending");
    const second = await placeOnline(c);
    gateway.settle(told(second.order.payment!.id).gatewayPaymentId, "paid");
    t.clock.advance(31 * MINUTE);
    await t.app.get(OnlinePayments).sweep();
    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: second.order.id } })).toMatchObject({ status: "received", paymentStatus: "paid" });
  });

  it("tells a shopper whose paid order is declined that the store refunds it, and gives the held stock back", async () => {
    const c = await connected();
    const { order, res } = await placeOnline(c);
    await t.http().post(`/v1/storefront/orders/${order.reference}/payment-check`).set("x-orvistra-internal-key", "test-storefront-internal-key-current-not-real").set("x-orvistra-store-id", c.s.storeId).query({ token: res.body.data.token }).expect(200);
    await c.s.browser.post(`/v1/workspaces/${c.s.workspaceId}/orders/${order.id}/move`, { to: "declined" }).expect(204);
    expect(await stockOf(c.bag.variantId)).toBe(5);
    const ended = (await storeEmails()).find((mail) => mail.template === "store_order_ended")!;
    expect(ended.params).toMatchObject({ how: "declined", refund: true });
    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: "declined", paymentStatus: "paid" });
  });

  it("ends the order at once when the gateway cannot start, keeps the cart, and lets the same checkout pay cash", async () => {
    const c = await connected();
    gateway.willAnswer("unavailable");
    const { order, token, body, store } = await placeOnline(c, 503);
    expect(order).toMatchObject({ status: "cancelled", payment: { state: "failed" } });
    expect(await stockOf(c.bag.variantId)).toBe(5);
    expect((await store.cart(token).expect(200)).body.data.lines).toHaveLength(1);
    const cash = await store.place(token, { ...body, payment: "cash" }).expect(200);
    expect(await t.prisma.order.findFirstOrThrow({ where: { reference: cash.body.data.reference } })).toMatchObject({ status: "received", paymentMethod: "cash" });
  });

  it("stops online payment when the gateway refuses the store's keys, tells the owner, and cash still works", async () => {
    const c = await connected();
    const sealed = sealSecret(JSON.stringify({ secretKey: "sim_sk_refuse-now" }), Buffer.from(process.env.STORE_SECRETS_KEY!, "base64"));
    await t.prisma.storeGatewayAccount.update({ where: { storeId: c.s.storeId }, data: { keys: sealed } });
    const { token, body, store } = await placeOnline(c, 503);
    expect(await t.prisma.storeGatewayAccount.findUniqueOrThrow({ where: { storeId: c.s.storeId } })).toMatchObject({ state: "stopped", stoppedAt: expect.any(Date) });
    const told = (await t.emails()).filter((mail) => mail.template === "store_gateway_stopped");
    expect(told).toEqual([expect.objectContaining({ to: "owner-1@example.test", params: expect.objectContaining({ link: expect.stringContaining("/products/payments") }) })]);
    expect((await store.cart(token).expect(200)).body.data.onlinePayment).toBeNull();
    await store.place(token, { ...body, payment: "cash" }).expect(200);
  });
});
