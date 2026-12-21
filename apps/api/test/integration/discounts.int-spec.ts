import { Discounts, StoreCatalog } from "@/modules/core/commerce/commerce.module";
import { accountsFixtures } from "./accounts-fixtures";
import { commerceFixtures, type Live, SHOPPER, STOREFRONT_KEY, text } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const DAY = 24 * 60 * 60 * 1000;

/** docs/features/commerce/discounts.md */
describe("A store's discounts (integration)", () => {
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
  const discounts = (s: Live) => `/v1/workspaces/${s.workspaceId}/discounts`;
  const add = async (s: Live, body: object) => (await s.browser.post(discounts(s), body).expect(201)).body.data as { id: string; state: string };
  const page = async (s: Live, path: string) => (await t.http().get(`/v1/storefront/catalog${path}`).set("x-orvistra-internal-key", STOREFRONT_KEY).set("x-orvistra-store-id", s.storeId).expect(200)).body.data;

  /** A store with a courier (50 EGP, free over 500), a bag at 100 EGP and a cart with `quantity` of them. */
  async function cart(s: Live, quantity = 2, ip?: string) {
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000, stock: 20 });
    const store = shop(s.storeId, ip);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity }).expect(201)).body.data.token as string;
    return { courier: courier!, bag, store, token };
  }

  it("applies the discount that saves the most, measures free shipping after it, and keeps its copy on the order", async () => {
    const s = await live();
    const c = await cart(s, 5);
    await add(s, { kind: "automatic", name: text("Summer", "صيف"), valueKind: "percent", value: 10, target: "order" });
    await add(s, { kind: "code", code: "save60", name: text(""), valueKind: "fixed", value: 6000, target: "order" });

    let view = (await c.store.cart(c.token).expect(200)).body.data;
    expect(view).toMatchObject({ subtotal: 50000, discount: { kind: "automatic", amount: 5000 }, code: null, shipping: 5000, total: 50000 });

    // The code saves more (60 vs 50): it wins, and the shipping is still charged under 500 after it.
    view = (await c.store.code(c.token, " save60 ").expect(200)).body.data;
    expect(view).toMatchObject({ discount: { kind: "code", code: "SAVE60", amount: 6000 }, code: { code: "SAVE60", state: "applied" }, shipping: 5000, total: 49000 });

    await c.store.code(c.token, "NOPE").expect(409).expect((res) => expect(res.body.errorCode).toBe("discount_code_unknown"));
    const placed = (await c.store.place(c.token, placing(c.courier.id, 49000)).expect(200)).body.data as { reference: string; token: string };
    const order = await t.prisma.order.findFirstOrThrow({ where: { reference: placed.reference } });
    expect(order).toMatchObject({ subtotal: 50000, discount: 6000, shipping: 5000, total: 49000, discountCopy: expect.objectContaining({ code: "SAVE60", value: 6000 }) });
    expect((await c.store.order(placed.reference, placed.token).expect(200)).body.data.discount).toMatchObject({ kind: "code", code: "SAVE60", amount: 6000 });
    const merchant = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/orders/${order.id}`).expect(200)).body.data;
    expect(merchant).toMatchObject({ discount: { code: "SAVE60", amount: 6000 }, total: 49000 });
    expect(await t.prisma.discount.findFirstOrThrow({ where: { code: "SAVE60" } })).toMatchObject({ used: 1 });
  });

  it("says why a code does not apply: beaten, under its minimum", async () => {
    const s = await live();
    const c = await cart(s, 2);
    await add(s, { kind: "automatic", name: text("Big"), valueKind: "percent", value: 50, target: "order" });
    await add(s, { kind: "code", code: "SMALL", name: text(""), valueKind: "percent", value: 5, target: "order" });
    await add(s, { kind: "code", code: "OVER", name: text(""), valueKind: "percent", value: 90, target: "order", minimumSubtotal: 100000 });
    expect((await c.store.code(c.token, "SMALL").expect(200)).body.data).toMatchObject({ code: { state: "beaten" }, discount: { kind: "automatic", amount: 10000 } });
    expect((await c.store.code(c.token, "OVER").expect(200)).body.data).toMatchObject({ code: { state: "minimum", minimumSubtotal: 100000 } });
    expect((await c.store.uncode(c.token).expect(200)).body.data.code).toBeNull();
  });

  it("gives the last use of a code to one order when two place at once, and takes the use back when an order ends", async () => {
    const s = await live();
    await add(s, { kind: "code", code: "LAST", name: text(""), valueKind: "fixed", value: 1000, target: "order", usageLimit: 1 });
    const first = await cart(s, 1, "203.0.113.11");
    const store2 = shop(s.storeId, "203.0.113.12");
    const token2 = (await store2.add(undefined, { variantId: first.bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    await first.store.code(first.token, "LAST").expect(200);
    await store2.code(token2, "LAST").expect(200);

    const total = 10000 - 1000 + 5000;
    const [a, b] = await Promise.all([first.store.place(first.token, placing(first.courier.id, total)), store2.place(token2, placing(first.courier.id, total))]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((a.status === 409 ? a : b).body.errorCode).toBe("discount_used_up");
    expect(await t.prisma.discount.findFirstOrThrow({ where: { code: "LAST" } })).toMatchObject({ used: 1 });
    // A code with no uses left is refused when it is typed.
    await shop(s.storeId, "203.0.113.13").cart().expect(200);
    // Either may win: the cart that lost is the one still there.
    const [left, leftToken] = a.status === 409 ? [first.store, first.token] : [store2, token2];
    await left.code(leftToken, "LAST").expect(409).expect((res) => expect(res.body.errorCode).toBe("discount_used_up"));

    const won = await t.prisma.order.findFirstOrThrow({ where: { discount: 1000 } });
    await s.browser.post(`/v1/workspaces/${s.workspaceId}/orders/${won.id}/move`, { to: "declined" }).expect(204);
    expect(await t.prisma.discount.findFirstOrThrow({ where: { code: "LAST" } })).toMatchObject({ used: 0 });
    expect(await t.prisma.discountUse.count()).toBe(0);
    await left.code(leftToken, "LAST").expect(200);
  });

  it("takes a code once per phone when it says so", async () => {
    const s = await live();
    await add(s, { kind: "code", code: "ONCE", name: text(""), valueKind: "percent", value: 10, target: "order", oncePerShopper: true });
    const first = await cart(s, 1);
    await first.store.code(first.token, "ONCE").expect(200);
    await first.store.place(first.token, placing(first.courier.id, 9000 + 5000)).expect(200);

    const again = (await first.store.add(undefined, { variantId: first.bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    await first.store.code(again, "ONCE").expect(200);
    const refused = await first.store.place(again, placing(first.courier.id, 9000 + 5000, { shopper: { ...SHOPPER, phone: "0101 234 5678" } })).expect(409);
    expect(refused.body.errorCode).toBe("discount_already_used");
    await first.store.place(again, placing(first.courier.id, 9000 + 5000, { shopper: { ...SHOPPER, phone: "011 1111 2222" } })).expect(200);
  });

  it("shows an automatic product discount on the product's page, and the sweep tells the pages when it ends", async () => {
    const s = await live();
    const bag = await product(s, "Test bag", { price: 10000 });
    const changed = jest.spyOn(t.app.get(StoreCatalog), "changed");
    const made = await add(s, { kind: "automatic", name: text("Bags"), valueKind: "fixed", value: 2500, target: "products", productIds: [bag.id], days: 1 });
    expect(made.state).toBe("active");
    expect(changed).toHaveBeenCalledWith(s.workspaceId);
    expect((await page(s, "/products")).items[0]).toMatchObject({ price: 7500, compareAt: 10000 });
    expect((await page(s, `/products/${bag.id.slice(0, 8)}`)).variants[0]).toMatchObject({ price: 7500, compareAt: 10000 });

    changed.mockClear();
    const sweep = t.app.get(Discounts);
    expect(await sweep.sweep()).toBe(1); // its start, now seen
    expect(await sweep.sweep()).toBe(0);
    t.clock.advance(2 * DAY);
    expect(await sweep.sweep()).toBe(1);
    expect(changed).toHaveBeenCalledTimes(2);
    expect((await s.browser.get(discounts(s)).expect(200)).body.data.items[0]).toMatchObject({ state: "ended" });
    changed.mockRestore();
  });

  it("checks a discount: its code, its value, its products; a code taken twice; ending one; audited", async () => {
    const s = await live();
    // No name at all is refused like any other field, never an error of the server's.
    await s.browser.post(discounts(s), { kind: "code", code: "NAMED", valueKind: "percent", value: 10, target: "order" }).expect(400);
    const bad = await s.browser.post(discounts(s), { kind: "code", code: "a!", name: text(""), valueKind: "percent", value: 120, target: "products", productIds: [], oncePerShopper: true }).expect(400);
    expect(bad.body.details).toEqual(expect.arrayContaining([{ field: "code", rule: "invalid" }, { field: "value", rule: "too_large" }, { field: "productIds", rule: "required" }]));
    await s.browser.post(discounts(s), { kind: "automatic", name: text(""), valueKind: "percent", value: 10, target: "order", oncePerShopper: true }).expect(400);
    await s.browser.post(discounts(s), { kind: "automatic", name: text("Old"), valueKind: "percent", value: 10, target: "order", startsOn: "2000-01-01" }).expect(400);

    const one = await add(s, { kind: "code", code: "TWICE", name: text(""), valueKind: "percent", value: 10, target: "order" });
    const taken = await s.browser.post(discounts(s), { kind: "code", code: "twice", name: text(""), valueKind: "percent", value: 20, target: "order" }).expect(409);
    expect(taken.body).toMatchObject({ errorCode: "discount_code_taken", details: [{ field: "code", rule: "taken" }] });

    const saved = (await s.browser.put(`${discounts(s)}/${one.id}`, { kind: "code", code: "TWICE", name: text(""), valueKind: "percent", value: 15, target: "order", days: 7 }).expect(200)).body.data;
    expect(saved).toMatchObject({ value: 15, days: 7, state: "active" });
    expect((await s.browser.post(`${discounts(s)}/${one.id}/end`).expect(201)).body.data.state).toBe("ended");
    await s.browser.put(`${discounts(s)}/${one.id}`, { kind: "code", code: "TWICE", name: text(""), valueKind: "percent", value: 15, target: "order" }).expect(409);
    const actions = (await t.prisma.auditEvent.findMany({ where: { targetId: one.id }, orderBy: { occurredAt: "asc" } })).map((event) => event.action);
    expect(actions).toEqual(["discount.created", "discount.saved", "discount.ended"]);
  });
});
