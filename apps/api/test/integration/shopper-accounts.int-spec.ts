import { accountsFixtures } from "./accounts-fixtures";
import { ADDRESS, commerceFixtures, type Live, SHOPPER, STOREFRONT_KEY } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const MINUTE = 60 * 1000;

/** docs/features/commerce/shopper-accounts.md */
describe("A shopper's account in a store (integration)", () => {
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

  /** Storefront calls for one store, as the sites app makes them, with the shopper's session when given. */
  const front = (storeId: string, ip = "203.0.113.7") => {
    const call = (method: "get" | "post" | "delete", path: string, session?: string) => {
      const request = t.http()[method](`/v1/storefront/account${path}`).set("x-orvistra-internal-key", STOREFRONT_KEY).set("x-orvistra-store-id", storeId).set("x-orvistra-shopper-ip", ip);
      return session ? request.set("x-orvistra-shopper", session) : request;
    };
    return {
      ask: (email: string, language: "en" | "ar" = "en") => call("post", "/code").send({ email, language }),
      signIn: (email: string, code: string, cart?: string) => {
        const request = call("post", "/session").send({ email, code });
        return cart ? request.set("x-orvistra-cart", cart) : request;
      },
      view: (session?: string) => call("get", "", session),
      save: (session: string, address: object) => call("post", "/addresses", session).send({ address }),
      unsave: (session: string, id: string) => call("delete", `/addresses/${id}`, session),
      exportOf: (session: string) => call("get", "/export", session),
      remove: (session: string) => call("delete", "", session),
      signOut: (session: string) => call("delete", "/session", session),
    };
  };

  /** The code in the last sign-in email to `to`. */
  const codeFor = async (to: string) => {
    const email = (await t.emails()).filter((each) => each.template === "store_sign_in_code" && each.to === to).at(-1);
    if (!email) throw new Error(`No code sent to ${to}`);
    return (email.params as { code: string }).code;
  };

  /** Asks for a code and signs in with it; answers the session. */
  const signedIn = async (storeId: string, email: string, cart?: string) => {
    const account = front(storeId);
    await account.ask(email).expect(204);
    return (await account.signIn(email, await codeFor(email.toLowerCase()), cart).expect(201)).body.data.session as string;
  };

  /** A guest order in `s` placed with SHOPPER's email. */
  async function guestOrder(s: Live) {
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000, stock: 20 });
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    return (await store.place(token, placing(courier!.id, 15000)).expect(200)).body.data as { reference: string; token: string };
  }

  it("signs in with a code sent as the store's message, shows the orders placed as a guest, and saves an address", async () => {
    const s = await live();
    const placed = await guestOrder(s);
    const account = front(s.storeId);

    await account.ask("  SHOPPER-1@example.test ", "ar").expect(204);
    const [mail] = (await t.emails()).filter((each) => each.template === "store_sign_in_code");
    expect(mail).toMatchObject({ to: "shopper-1@example.test", locale: "ar", sender: { name: expect.any(String) }, params: { code: expect.stringMatching(/^\d{6}$/), minutes: 10 } });

    const code = (mail!.params as { code: string }).code;
    const session = (await account.signIn("shopper-1@example.test", code).expect(201)).body.data.session as string;
    // The code works once.
    await account.signIn("shopper-1@example.test", code).expect(400).expect((res) => expect(res.body.errorCode).toBe("shopper_code_invalid"));

    const view = (await account.view(session).expect(200)).body.data;
    expect(view).toMatchObject({ email: "shopper-1@example.test", addresses: [], orders: [{ reference: placed.reference, status: "received", total: 15000, currency: "EGP", token: placed.token }] });
    expect(SHOPPER.email.toLowerCase()).toBe("shopper-1@example.test");

    const saved = (await account.save(session, ADDRESS).expect(201)).body.data;
    expect(saved.addresses).toEqual([expect.objectContaining({ address: expect.objectContaining({ governorate: expect.objectContaining({ key: "CAI" }), line: ADDRESS.line }), input: ADDRESS })]);
    await account.save(session, { line: "No place" }).expect(400);
    expect((await account.unsave(session, saved.addresses[0].id).expect(200)).body.data.addresses).toEqual([]);

    // Signed out, the same token opens nothing.
    await account.signOut(session).expect(204);
    await account.view(session).expect(401).expect((res) => expect(res.body.errorCode).toBe("shopper_signed_out"));
  });

  it("ends a code after 10 minutes or 5 wrong tries, and a new code replaces the last", async () => {
    const s = await live();
    const account = front(s.storeId);
    const email = "shopper-2@example.test";

    await account.ask(email).expect(204);
    const first = await codeFor(email);
    t.clock.advance(10 * MINUTE + 1000);
    await account.signIn(email, first).expect(400);

    await account.ask(email).expect(204);
    const second = await codeFor(email);
    await account.ask(email).expect(204);
    const third = await codeFor(email);
    if (second !== third) await account.signIn(email, second).expect(400);

    const wrong = third === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i += 1) await account.signIn(email, wrong).expect(400);
    // The fifth wrong try ended it: the right code no longer works.
    await account.signIn(email, third).expect(400);
  });

  it("limits codes per email by the hour, and per shopper's address across stores", async () => {
    const [a, b, c] = [await live(), await live("owner-2@example.test", "test-store-2"), await live("owner-3@example.test", "test-store-3")];
    const email = "shopper-3@example.test";
    for (let i = 0; i < 5; i += 1) await front(a.storeId, "203.0.113.20").ask(email).expect(204);
    await front(a.storeId, "203.0.113.21").ask(email).expect(429).expect((res) => expect(res.body.errorCode).toBe("rate_limited"));
    // The same email in another store is another account, counted apart.
    await front(b.storeId, "203.0.113.22").ask(email).expect(204);
    t.clock.advance(60 * MINUTE);
    await front(a.storeId, "203.0.113.23").ask(email).expect(204);

    // One address asks for many emails: 20 in the hour, whatever the store.
    const ip = "203.0.113.30";
    for (let i = 0; i < 10; i += 1) await front(a.storeId, ip).ask(`many-${String(i)}@example.test`).expect(204);
    for (let i = 10; i < 20; i += 1) await front(b.storeId, ip).ask(`many-${String(i)}@example.test`).expect(204);
    await front(c.storeId, ip).ask("many-20@example.test").expect(429);
  });

  it("joins the guest cart to the account's, adding the same lines up to the stock", async () => {
    const s = await live();
    await ways(s);
    const bag = await product(s, "Test bag", { price: 10000, stock: 5 });
    const hat = await product(s, "Test hat", { price: 5000, stock: 5 });
    const store = shop(s.storeId);
    const email = "shopper-4@example.test";

    // A first visit: signed in, three bags in the account's cart.
    const session = await signedIn(s.storeId, email);
    const own = t.http().post("/v1/storefront/cart/lines").set("x-orvistra-internal-key", STOREFRONT_KEY).set("x-orvistra-store-id", s.storeId).set("x-orvistra-shopper", session);
    expect((await own.send({ variantId: bag.variantId, quantity: 3 }).expect(201)).body.data.token).toBeNull();
    await front(s.storeId).signOut(session).expect(204);

    // As a guest: four bags and a hat; signing in joins them.
    const guest = (await store.add(undefined, { variantId: bag.variantId, quantity: 4 }).expect(201)).body.data.token as string;
    await store.add(guest, { variantId: hat.variantId, quantity: 1 }).expect(201);
    const again = await signedIn(s.storeId, email, guest);
    const cart = (await t.http().get("/v1/storefront/cart").set("x-orvistra-internal-key", STOREFRONT_KEY).set("x-orvistra-store-id", s.storeId).set("x-orvistra-shopper", again).expect(200)).body.data;
    const lines = (cart.lines as Array<{ quantity: number; unitPrice: number }>).map((line) => [line.unitPrice, line.quantity]).sort((x, y) => y[0]! - x[0]!);
    expect(lines).toEqual([[10000, 5], [5000, 1]]);
    // The guest cart is gone.
    expect((await store.cart(guest).expect(200)).body.data.lines).toEqual([]);
  });

  it("deletes the account and leaves the orders; a shopper of one store is nobody in another", async () => {
    const s = await live();
    const other = await live("owner-2@example.test", "test-store-2");
    const placed = await guestOrder(s);
    const email = SHOPPER.email.toLowerCase();
    const session = await signedIn(s.storeId, email);
    await front(s.storeId).save(session, ADDRESS).expect(201);

    // The session of an account in one store opens nothing in another, nor its orders.
    await front(other.storeId).view(session).expect(401);
    const elsewhere = await signedIn(other.storeId, email);
    expect((await front(other.storeId).view(elsewhere).expect(200)).body.data.orders).toEqual([]);
    expect(await t.prisma.shopperAccount.count({ where: { email } })).toBe(2);

    const data = (await front(s.storeId).exportOf(session).expect(200)).body.data;
    expect(data).toMatchObject({ account: { email }, addresses: [expect.any(Object)], orders: [expect.objectContaining({ reference: placed.reference, shopperEmail: email })] });

    await front(s.storeId).remove(session).expect(204);
    await front(s.storeId).view(session).expect(401);
    expect(await t.prisma.shopperAccount.count({ where: { storeId: s.storeId } })).toBe(0);
    expect(await t.prisma.shopperAddress.count()).toBe(0);
    expect(await t.prisma.order.count({ where: { reference: placed.reference } })).toBe(1);
    // The other store's account is untouched.
    await front(other.storeId).view(elsewhere).expect(200);
  });

  it("lets staff find, export and delete a shopper on request, audited", async () => {
    const s = await live();
    await guestOrder(s);
    const email = SHOPPER.email.toLowerCase();
    const session = await signedIn(s.storeId, email);
    const base = `/v1/admin/stores/${s.storeId}/shoppers`;

    await admin.get(`${base}?email=nobody@example.test`).expect(404);
    const found = (await admin.get(`${base}?email=${encodeURIComponent(SHOPPER.email)}`).expect(200)).body.data;
    expect(found).toMatchObject({ email, addresses: 0, orders: 1 });
    expect((await admin.get(`${base}/${found.id as string}/export`).expect(200)).body.data.orders).toHaveLength(1);
    await admin.delete(`${base}/${found.id as string}`).expect(204);
    await front(s.storeId).view(session).expect(401);
    await admin.delete(`${base}/${found.id as string}`).expect(404);

    const actions = (await t.prisma.auditEvent.findMany({ where: { targetId: found.id }, orderBy: { occurredAt: "asc" } })).map((event) => event.action);
    expect(actions).toEqual(["shopper.exported", "shopper.deleted"]);
  });
});
