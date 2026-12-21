import { writeTouch } from "@orvistra/templates";
import { StoreVisits } from "@/modules/core/commerce/commerce.module";
import { accountsFixtures } from "./accounts-fixtures";
import { ADDRESS, commerceFixtures, type Live, SHOPPER } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
interface Numbers { orders: number; received: number; delivered: number; paid: number; visits: number | null; refused: number }
interface Line { origin: string; channel: string | null; numbers: Numbers; posts: Array<{ postId: string | null; caption: string | null; url: string | null; numbers: Numbers }> }
interface Report {
  totals: Record<"received" | "delivered" | "paid", { now: number; before: number }>;
  sources: Array<{ source: string; numbers: Numbers }>;
  campaigns: Array<{ campaignId: string | null; title: string; measured: Numbers; lines: Line[]; cost: number | null; receivedSinceStart: number | null; returned: number | null }>;
  others: Line[];
}
const DAY = 24 * 60 * 60 * 1000;
/** A bag at 100.00 and its delivery at 50.00: every order of these tests. */
const TOTAL = 15000;

/** docs/features/commerce/revenue.md */
describe("The revenue report (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront", "agents", "social_publishing"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const { live, product, ways, shop, placing } = commerceFixtures(() => t, fx, () => admin);
  const at = (s: Live) => `/v1/workspaces/${s.workspaceId}/revenue`;
  /** A period ends now, so what was just done is read a second later. */
  const read = async (s: Live, query = "period=30d") => {
    t.clock.advance(1000);
    return (await s.browser.get(`${at(s)}?${query}`).expect(200)).body.data as Report;
  };
  const byLink = (code: string) => writeTouch({ kind: "link", code, at: t.clock.now() });
  const campaign = (s: Live, title: string) => t.prisma.campaign.create({ data: { workspaceId: s.workspaceId, goal: title, title, createdAt: t.clock.now(), updatedAt: t.clock.now() } });
  const codeFor = async (s: Live, channel: string, campaignId?: string) => {
    const { links } = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/store-links${campaignId ? `?campaignId=${campaignId}` : ""}`).expect(200)).body.data as { links: Array<{ channel: string; url: string }> };
    return new URL(links.find((link) => link.channel === channel)!.url).searchParams.get("via")!;
  };

  /** A store with one way and one bag, and what a shopper and the merchant do in it. */
  async function selling(email?: string, slug?: string) {
    const s = await live(email, slug);
    const [way] = await ways(s);
    const bag = await product(s, "Test bag", { price: 10000, stock: 50 });
    const store = shop(s.storeId);
    let shoppers = 0;
    /** Each by another shopper: one may place only so many a day. */
    const order = async (touch?: string) => {
      shoppers += 1;
      const shopper = { ...SHOPPER, phone: `0101234500${shoppers}`, email: `shopper-${shoppers}@example.test` };
      const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }, touch).expect(201)).body.data.token as string;
      const { reference } = (await store.place(token, placing(way!.id, TOTAL, { shopper }), touch).expect(200)).body.data;
      return (await t.prisma.order.findFirstOrThrow({ where: { storeId: s.storeId, reference } })).id;
    };
    const move = async (id: string, ...steps: string[]) => {
      for (const to of steps) await s.browser.post(`/v1/workspaces/${s.workspaceId}/orders/${id}/move`, to === "returned" || to === "refused_at_delivery" ? { to, restock: true } : { to }).expect(204);
    };
    const type = (more: object) => s.browser.post(`/v1/workspaces/${s.workspaceId}/orders`, { shopper: { name: "Test Caller", phone: "010 9999 0000" }, way: way!.id, address: ADDRESS, language: "en", lines: [{ variantId: bag.variantId, quantity: 1 }], ...more });
    return { s, store, order, move, type };
  }
  const sum = (report: Report, key: "orders" | "received" | "delivered" | "paid") => [...report.campaigns.flatMap((each) => each.lines), ...report.others].reduce((total, line) => total + line.numbers[key], 0);

  it("shows each channel of a campaign with what it received, delivered and was paid, adding up to the store's sales", async () => {
    const { s, store, order, move } = await selling();
    const winter = await campaign(s, "Winter sets");
    const [facebook, instagram, bio] = [await codeFor(s, "facebook", winter.id), await codeFor(s, "instagram", winter.id), await codeFor(s, "tiktok")];
    // A cash order delivered is a cash order paid.
    await move(await order(byLink(facebook)), "approved", "shipped", "delivered");
    await order(byLink(facebook));
    await move(await order(byLink(instagram)), "approved", "shipped", "refused_at_delivery");
    await order(byLink(bio));
    await order(writeTouch({ kind: "search", at: t.clock.now() }));
    await order();
    // One hour already rolled into its day, one still counted.
    for (const touch of [facebook, facebook, instagram]) await store.visit({ page: "home", entry: true }, byLink(touch)).expect(204);
    t.clock.advance(60 * 60 * 1000);
    await t.app.get(StoreVisits).rollUp();
    await store.visit({ page: "home", entry: true }, byLink(facebook)).expect(204);

    const report = await read(s);
    expect(report.campaigns).toHaveLength(1);
    const [group] = report.campaigns;
    expect(group).toMatchObject({ campaignId: winter.id, title: "Winter sets", cost: null, returned: null, measured: { orders: 3, received: 2 * TOTAL } });
    expect(group!.lines).toEqual([
      expect.objectContaining({ origin: "link", channel: "facebook", numbers: { orders: 2, received: 2 * TOTAL, delivered: TOTAL, paid: TOTAL, averageOrder: TOTAL, visits: 3, conversion: 2 / 3, refused: 0, refusedShare: 0 } }),
      expect.objectContaining({ origin: "link", channel: "instagram", numbers: { orders: 1, received: 0, delivered: 0, paid: 0, averageOrder: null, visits: 1, conversion: 1, refused: 1, refusedShare: 1 } }),
    ]);
    expect(report.others.map((line) => [line.origin, line.channel, line.numbers.received]).sort()).toEqual([["direct", null, TOTAL], ["link", "tiktok", TOTAL], ["search", null, TOTAL]]);

    const sales = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/sales?period=30d`).expect(200)).body.data;
    expect(sum(report, "orders")).toBe(sales.orders.count.now);
    for (const key of ["received", "delivered", "paid"] as const) {
      expect(sum(report, key)).toBe(sales.money[key].now);
      expect(report.totals[key]).toEqual(sales.money[key]);
    }
  });

  it("takes a returned order out of the sales", async () => {
    const { s, order, move } = await selling();
    const winter = await campaign(s, "Winter sets");
    const id = await order(byLink(await codeFor(s, "facebook", winter.id)));
    await move(id, "approved", "shipped", "delivered");
    expect((await read(s)).campaigns[0]!.measured).toMatchObject({ received: TOTAL, delivered: TOTAL });
    await move(id, "returned");
    expect((await read(s)).campaigns[0]!.measured).toMatchObject({ orders: 1, received: 0, delivered: 0, refused: 0 });
  });

  it("shows a typed sale as typed, apart from what was measured, until it is cancelled", async () => {
    const { s, move, type } = await selling();
    const winter = await campaign(s, "Winter sets");
    const { id } = (await type({ campaignId: winter.id, cameFrom: "instagram" }).expect(201)).body.data as { id: string };
    expect((await s.browser.get(`/v1/workspaces/${s.workspaceId}/orders/${id}`).expect(200)).body.data.source).toEqual({ kind: "typed", channel: "instagram", campaignId: winter.id, campaignTitle: "Winter sets", postId: null });
    let report = await read(s);
    expect(report.campaigns[0]).toMatchObject({ measured: { orders: 0, received: 0 }, lines: [{ origin: "typed", channel: "instagram", numbers: { orders: 1, received: TOTAL, visits: null, conversion: null }, posts: [] }] });
    expect(report.sources.map((row) => [row.source, row.numbers.received])).toEqual([["website", 0], ["chat", 0], ["typed", TOTAL]]);
    // The name stays once the campaign is gone.
    await t.prisma.campaign.delete({ where: { id: winter.id } });
    expect((await read(s)).campaigns[0]).toMatchObject({ campaignId: null, title: "Winter sets" });
    await move(id, "cancelled");
    report = await read(s);
    expect(report.totals.received.now).toBe(0);
    // Nothing said: a line of its own, in no campaign.
    await type({}).expect(201);
    expect((await read(s)).others).toMatchObject([{ origin: "typed", channel: null, numbers: { orders: 1 } }]);
  });

  it("refuses a typed order for a campaign that is not the workspace's, or a channel that does not exist", async () => {
    const { s, type } = await selling();
    const other = await live("owner-2@example.test", "test-store-2");
    const theirs = await campaign(other, "Not yours");
    expect((await type({ campaignId: theirs.id }).expect(400)).body.details).toEqual([{ field: "campaignId", rule: "unknown" }]);
    await type({ cameFrom: "carrier-pigeon" }).expect(400);
    expect(await t.prisma.order.count({ where: { storeId: s.storeId } })).toBe(0);
  });

  it("splits a channel by post, and leaves a sale of no known post as not known", async () => {
    const { s, order } = await selling();
    const winter = await campaign(s, "Winter sets");
    const code = await codeFor(s, "instagram", winter.id);
    const now = t.clock.now();
    const post = await t.prisma.post.create({ data: { workspaceId: s.workspaceId, campaignId: winter.id, position: 0, channel: "instagram", caption: "Warm sets. ".repeat(20), callToAction: null, hashtags: [], scheduledAt: now, publishUrl: "https://social.example.test/p/1", createdAt: now, updatedAt: now } });
    await t.prisma.trackedLink.create({ data: { storeId: s.storeId, code: "bbbbbbbbbb", key: `post:${post.id}`, channel: "instagram", campaignId: winter.id, campaignTitle: "Winter sets", postId: post.id, createdAt: now } });
    await order(byLink("bbbbbbbbbb"));
    await order(byLink("bbbbbbbbbb"));
    await order(byLink(code));
    const [line] = (await read(s)).campaigns[0]!.lines;
    expect(line!.numbers.orders).toBe(3);
    expect(line!.posts).toEqual([
      { postId: post.id, caption: expect.stringMatching(/^Warm sets\. .{1,69}…$/), url: "https://social.example.test/p/1", numbers: expect.objectContaining({ orders: 2 }) },
      { postId: null, caption: null, url: null, numbers: expect.objectContaining({ orders: 1 }) },
    ]);
  });

  it("gives a return only where a cost was typed, on all the campaign brought since it started; each change is audited", async () => {
    const { s, order } = await selling();
    const [winter, quiet] = [await campaign(s, "Winter sets"), await campaign(s, "Quiet one")];
    await order(byLink(await codeFor(s, "facebook", winter.id)));
    t.clock.advance(40 * DAY);
    await s.browser.signInCustomer(s.owner.email);
    const cost = (campaignId: string, amount: unknown) => s.browser.put(`${at(s)}/campaigns/${campaignId}/cost`, { cost: amount });
    await cost(winter.id, 5000).expect(204);
    await cost(winter.id, 6000).expect(204);
    await cost(winter.id, 6000).expect(204);
    await cost(quiet.id, 1000).expect(204);
    // The order is older than the period; the return is the whole campaign's.
    expect((await read(s)).campaigns).toEqual([
      expect.objectContaining({ campaignId: winter.id, cost: 6000, receivedSinceStart: TOTAL, returned: 2.5, lines: [], measured: expect.objectContaining({ received: 0 }) }),
      expect.objectContaining({ campaignId: quiet.id, cost: 1000, receivedSinceStart: 0, returned: 0 }),
    ]);
    await admin.signIn("test-admin-1");
    expect((await admin.get("/v1/admin/catalog/checkout/numbers").expect(200)).body.data).toMatchObject({ campaignsWithCost: 2 });
    await cost(winter.id, null).expect(204);
    expect((await read(s)).campaigns.map((row) => row.campaignId)).toEqual([quiet.id]);
    expect(await t.prisma.auditEvent.count({ where: { action: "campaign.cost_set", targetId: winter.id } })).toBe(3);
    for (const wrong of [0, -5, 1.5, "10", undefined]) await cost(quiet.id, wrong).expect(400);
  });

  it("is the owner's and admins' alone, and another account's never", async () => {
    const { s } = await selling();
    const winter = await campaign(s, "Winter sets");
    const other = await live("owner-2@example.test", "test-store-2");
    const theirs = await campaign(other, "Not yours");
    const member = await fx.member(s.accountId, [s.workspaceId]);
    await member.browser.get(`${at(s)}?period=30d`).expect(403);
    await member.browser.put(`${at(s)}/campaigns/${winter.id}/cost`, { cost: 100 }).expect(403);
    await other.browser.get(`${at(s)}?period=30d`).expect(404);
    await s.browser.put(`${at(s)}/campaigns/${theirs.id}/cost`, { cost: 100 }).expect(404);
    expect(await t.prisma.campaignCost.count()).toBe(0);
    await t.setFlag("sites", false);
    expect((await s.browser.get(`${at(s)}?period=30d`).expect(403)).body.errorCode).toBe("sites_closed");
  });

  it("answers an empty period, and refuses a range that ends before it starts", async () => {
    const { s } = await selling();
    expect(await read(s, "period=today")).toMatchObject({ totals: { received: { now: 0, before: 0 } }, campaigns: [], others: [] });
    expect((await s.browser.get(`${at(s)}?period=range&first=2027-01-10&last=2027-01-01`).expect(400)).body.details).toEqual([{ field: "last", rule: "invalid_range" }]);
  });

  it("tells the sales page the steps to an order, the carts left and the orders paid in cash", async () => {
    const { s, store, order } = await selling();
    const bag = await t.prisma.productVariant.findFirstOrThrow({ where: { product: { storeId: s.storeId } } });
    await store.visit({ page: "product", entry: true }).expect(204);
    await store.visit({ page: "checkout", entry: false }).expect(204);
    await order();
    await t.prisma.order.update({ where: { id: await order() }, data: { paymentMethod: "online" } });
    await store.add(undefined, { variantId: bag.id, quantity: 1 }).expect(201);
    const sales = async () => {
      t.clock.advance(1000);
      return (await s.browser.get(`/v1/workspaces/${s.workspaceId}/sales?period=30d`).expect(200)).body.data;
    };
    expect(await sales()).toMatchObject({ orders: { count: { now: 2 }, cash: 1 }, visits: { steps: { productViews: 1, cartAdds: 3, checkouts: 1 }, cartsLeft: 0 } });
    t.clock.advance(DAY + 60_000);
    await s.browser.signInCustomer(s.owner.email);
    expect((await sales()).visits.cartsLeft).toBe(1);
  });
});
