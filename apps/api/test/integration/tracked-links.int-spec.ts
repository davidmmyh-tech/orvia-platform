import { writeTouch } from "@orvistra/templates";
import type { SimulatedSocialProvider } from "@/infra/providers/social/adapters/simulated-social.adapter";
import { SOCIAL_PROVIDER, type SocialChannel } from "@/infra/providers/social/social.port";
import { StoreVisits } from "@/modules/core/commerce/commerce.module";
import { PostPublisher } from "@/modules/core/social/social.module";
import { accountsFixtures } from "./accounts-fixtures";
import { commerceFixtures, type Live } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** docs/features/commerce/tracked-links.md */
describe("Tracked links (integration)", () => {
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
    simulator().published.length = 0;
  });
  afterAll(() => t.app.close());

  const { live, product, ways, shop, placing } = commerceFixtures(() => t, fx, () => admin);
  const simulator = () => t.app.get<SimulatedSocialProvider>(SOCIAL_PROVIDER, { strict: false });
  const codeIn = (text: string) => /[?&]via=([a-z2-7]{10})/.exec(text)?.[1] ?? "none";
  const byLink = (code: string) => writeTouch({ kind: "link", code, at: t.clock.now() });
  const campaign = (s: Live, title = "Sell the winter gift sets") => t.prisma.campaign.create({ data: { workspaceId: s.workspaceId, goal: title, title, createdAt: t.clock.now(), updatedAt: t.clock.now() } });
  const linksOf = async (s: Live, campaignId?: string) =>
    (await s.browser.get(`/v1/workspaces/${s.workspaceId}/store-links${campaignId ? `?campaignId=${campaignId}` : ""}`).expect(200)).body.data as { public: boolean; links: Array<{ channel: string; url: string }> };
  const codeFor = async (s: Live, channel: string, campaignId?: string) => codeIn((await linksOf(s, campaignId)).links.find((link) => link.channel === channel)!.url);

  /** A cart with one bag in it, then its order; each with the source the browser has then. */
  async function order(s: Live, touch: { adding?: string; placing?: string } = {}, wait = 0) {
    const [way] = await ways(s);
    const bag = await product(s, "Test bag");
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }, touch.adding).expect(201)).body.data.token as string;
    t.clock.advance(wait);
    const { reference } = (await store.place(token, placing(way!.id, 15000), touch.placing).expect(200)).body.data;
    const { id } = await t.prisma.order.findFirstOrThrow({ where: { storeId: s.storeId, reference } });
    // Days may have passed: the merchant signs in again.
    await s.browser.signInCustomer(s.owner.email);
    return (await s.browser.get(`/v1/workspaces/${s.workspaceId}/orders/${id}`).expect(200)).body.data.source;
  }

  it("gives one link per channel, the same each time, for a campaign or for none", async () => {
    const s = await live();
    const winter = await campaign(s);
    const bio = await linksOf(s);
    expect(bio.public).toBe(true);
    expect(bio.links.map((link) => link.channel).sort()).toEqual(["facebook", "instagram", "linkedin", "tiktok"]);
    for (const link of bio.links) expect(new URL(link.url).hostname).toMatch(/^test-store-1\./);
    expect(await linksOf(s)).toEqual(bio);
    const forCampaign = await linksOf(s, winter.id);
    expect(new Set([...bio.links, ...forCampaign.links].map((link) => codeIn(link.url))).size).toBe(8);
    expect(await t.prisma.trackedLink.count()).toBe(8);
  });

  it("gives them to members, never for another workspace's campaign, and none while the store is not public", async () => {
    const s = await live();
    const other = await live("owner-2@example.test", "test-store-2");
    const theirs = await campaign(other);
    const at = `/v1/workspaces/${s.workspaceId}/store-links`;
    const member = await fx.member(s.accountId, [s.workspaceId]);
    await member.browser.get(at).expect(200);
    await other.browser.get(at).expect(404);
    await s.browser.get(`${at}?campaignId=${theirs.id}`).expect(404);
    await s.browser.get(`${at}?campaignId=nonsense`).expect(400);
    await t.setFlag("storefront", false);
    expect(await linksOf(s)).toEqual({ public: false, links: [] });
  });

  it("credits an order to the link its shopper came by, and keeps the campaign's name once it is deleted", async () => {
    const s = await live();
    const winter = await campaign(s);
    const source = await order(s, { placing: byLink(await codeFor(s, "instagram", winter.id)) });
    expect(source).toEqual({ kind: "link", channel: "instagram", campaignId: winter.id, campaignTitle: "Sell the winter gift sets", postId: null });
    await t.prisma.campaign.delete({ where: { id: winter.id } });
    const { id } = await t.prisma.order.findFirstOrThrow();
    expect((await s.browser.get(`/v1/workspaces/${s.workspaceId}/orders/${id}`).expect(200)).body.data.source).toMatchObject({ kind: "link", campaignId: null, campaignTitle: "Sell the winter gift sets" });
    expect((await admin.get("/v1/admin/catalog/checkout/numbers").expect(200)).body.data).toMatchObject({ ordersLast7Days: 1, linkOrdersLast7Days: 1 });
  });

  it("falls back to what the cart was filled from, for 7 days", async () => {
    const s = await live();
    const code = await codeFor(s, "tiktok");
    expect(await order(s, { adding: byLink(code) }, 6 * DAY)).toMatchObject({ kind: "link", channel: "tiktok", campaignId: null });
    expect(await order(s, { adding: byLink(code) }, 8 * DAY)).toMatchObject({ kind: "direct", channel: null });
  });

  it("knows a search engine, and takes nothing it cannot check for a source", async () => {
    const s = await live();
    const other = await live("owner-2@example.test", "test-store-2");
    expect(await order(s, { placing: writeTouch({ kind: "search", at: t.clock.now() }) })).toMatchObject({ kind: "search", channel: null });
    expect(await order(s)).toMatchObject({ kind: "direct" });
    // Made up, nonsense, or another store's own link.
    expect(await order(s, { placing: byLink("aaaaaaaaaa") })).toMatchObject({ kind: "direct" });
    expect(await order(s, { placing: "nonsense" })).toMatchObject({ kind: "direct" });
    expect(await order(s, { placing: byLink(await codeFor(other, "facebook")) })).toMatchObject({ kind: "direct" });
  });

  it("counts what each source's visitors did, by the store's day, and nothing for a code no store has", async () => {
    const s = await live();
    const code = await codeFor(s, "facebook");
    const { id: linkId } = await t.prisma.trackedLink.findUniqueOrThrow({ where: { code } });
    const [bag, store] = [await product(s, "Test bag"), shop(s.storeId)];
    const seen = async () => {
      await store.visit({ page: "product", entry: true }, byLink(code)).expect(204);
      await store.add(undefined, { variantId: bag.variantId, quantity: 1 }, byLink(code)).expect(201);
      await store.visit({ page: "checkout", entry: false }, byLink(code)).expect(204);
      await store.visit({ page: "home", entry: true }).expect(204);
      await store.visit({ page: "home", entry: true }, byLink("aaaaaaaaaa")).expect(204);
    };
    // Two hours of one day add up.
    for (let hour = 0; hour < 2; hour += 1) {
      await seen();
      t.clock.advance(HOUR);
      await t.app.get(StoreVisits).rollUp();
    }
    const rows = await t.prisma.storeSourceDay.findMany({ where: { storeId: s.storeId }, orderBy: { visits: "asc" } });
    expect(rows).toHaveLength(2);
    expect(rows).toEqual([
      expect.objectContaining({ source: linkId, visits: 2, productViews: 2, cartAdds: 2, checkouts: 2 }),
      expect.objectContaining({ source: "direct", visits: 4, productViews: 0, cartAdds: 0, checkouts: 0 }),
    ]);
  });

  describe("posts", () => {
    let position = 0;
    async function post(s: Live, channel: SocialChannel, caption: string, minutes = -1) {
      const now = t.clock.now();
      const { id: campaignId } = await campaign(s);
      return t.prisma.post.create({ data: { workspaceId: s.workspaceId, campaignId, position: position++, channel, caption, callToAction: null, hashtags: ["gifts"], scheduledAt: new Date(now.getTime() + minutes * 60_000), createdAt: now, updatedAt: now } });
    }
    /** Through the channel's own sign-in; Facebook and LinkedIn then ask which place. */
    async function connect(s: Live, channel: SocialChannel) {
      const at = `/v1/workspaces/${s.workspaceId}/social/accounts/${channel}`;
      await s.browser.post(`${at}/connect`).expect(200);
      const { options } = (await s.browser.get(`${at}/connection`).expect(200)).body.data as { options: Array<{ id: string }> };
      if (options[0]) await s.browser.post(`${at}/connection/choose`, { optionId: options[0].id }).expect(200);
    }
    const standing = async (s: Live, id: string) => {
      const at = t.clock.now().getTime();
      const posts = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/posts?from=${new Date(at - DAY).toISOString()}&to=${new Date(at + DAY).toISOString()}`).expect(200)).body.data.posts as Array<{ id: string; publish: { reason: string | null; storeLink: boolean } }>;
      return posts.find((each) => each.id === id)!.publish;
    };

    it("go out on Facebook and LinkedIn with a link of their own, and an order says which post", async () => {
      const s = await live();
      await connect(s, "facebook");
      const sent = await post(s, "facebook", "Gift sets are back");
      await t.app.get(PostPublisher, { strict: false }).sweep();
      const [out] = simulator().published;
      expect(out!.text).toMatch(/^Gift sets are back\n\nhttps?:\/\/test-store-1\.[^\s]+\?via=[a-z2-7]{10}\n\n#gifts$/);
      expect(await order(s, { placing: byLink(codeIn(out!.text)) })).toMatchObject({ kind: "link", channel: "facebook", campaignId: sent.campaignId, postId: sent.id });
    });

    it("say beforehand that the link goes with them, and its length counts", async () => {
      const s = await live();
      await connect(s, "linkedin");
      await connect(s, "instagram");
      const fits = await post(s, "linkedin", "Gift sets are back", 60);
      // 3,000 characters is LinkedIn's most: the text alone fits, not with the link.
      const long = await post(s, "linkedin", "x".repeat(2985), 60);
      const picture = await post(s, "instagram", "Gift sets are back", 60);
      expect(await standing(s, fits.id)).toMatchObject({ reason: null, storeLink: true });
      expect(await standing(s, long.id)).toMatchObject({ reason: "text_too_long", storeLink: true });
      expect(await standing(s, picture.id)).toMatchObject({ storeLink: false });
      // Looking makes no link.
      expect(await t.prisma.trackedLink.count()).toBe(0);
    });

    it("go out as they are while the store is not public", async () => {
      const s = await live();
      await connect(s, "facebook");
      await post(s, "facebook", "Gift sets are back");
      await t.setFlag("storefront", false);
      await t.app.get(PostPublisher, { strict: false }).sweep();
      expect(simulator().published[0]!.text).toBe("Gift sets are back\n\n#gifts");
    });
  });
});
