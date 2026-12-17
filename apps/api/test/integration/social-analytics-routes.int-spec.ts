import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "@/infra/providers/provider-error";
import type { SimulatedSocialProvider } from "@/infra/providers/social/adapters/simulated-social.adapter";
import { SOCIAL_PROVIDER, type SocialChannel, SocialErrorCode } from "@/infra/providers/social/social.port";
import { SocialAnalytics } from "@/modules/core/social/social.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

jest.setTimeout(60_000);

type Tile = { metric: string; value: number | null; previous: number | null; difference: number | null; change: number | null; leftOut: string[] };
type Row = Record<string, number | null>;

/** docs/features/social-analytics.md, Routes: what the dashboard reads (step 3). The worker does not run here: the test calls its sweep. */
describe("Social analytics: the routes (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["agents", "social_publishing", "brand_assets"]) await t.setFlag(flag, true);
    jest.restoreAllMocks();
    // Pictures are the worker's business (social-analytics.int-spec.ts): none is copied here.
    jest.spyOn(simulator(), "picture").mockResolvedValue(null);
  });

  afterAll(() => t.app.close());

  const simulator = () => t.app.get<SimulatedSocialProvider>(SOCIAL_PROVIDER, { strict: false });
  const sweep = () => t.app.get(SocialAnalytics, { strict: false }).sweep();
  const dayAgo = (ago: number) => new Date(t.clock.now().getTime() - ago * DAY).toISOString().slice(0, 10);
  const startOf = (ago: number) => new Date(`${dayAgo(ago)}T00:00:00.000Z`);
  const sum = (rows: Row[], key: string) => rows.reduce((total, row) => total + (row[key] ?? 0), 0);

  async function setUp(email = "owner-1@example.test") {
    const a = await fx.account(email);
    const workspaceId = a.workspaces[0]!.id;
    return { ...a, workspaceId, social: `/v1/workspaces/${workspaceId}/social/accounts`, analytics: `/v1/workspaces/${workspaceId}/analytics` };
  }
  type SetUp = Awaited<ReturnType<typeof setUp>>;

  /** Connected, with its history brought in. */
  async function ready(a: SetUp, channel: SocialChannel, optionId?: string) {
    await a.browser.post(`${a.social}/${channel}/connect`).expect(200);
    await a.browser.get(`${a.social}/${channel}/connection`).expect(200);
    if (optionId) await a.browser.post(`${a.social}/${channel}/connection/choose`, { optionId }).expect(200);
    await sweep();
    await sweep();
    return t.prisma.socialAccount.findFirstOrThrow({ where: { workspaceId: a.workspaceId, channel } });
  }
  const read = async (a: SetUp, path: string) => (await a.browser.get(`${a.analytics}/${path}`).expect(200)).body.data;
  /** The days a history covers: the 90 before today, and today. */
  const history = () => `from=${dayAgo(90)}&to=${dayAgo(0)}`;
  const tileOf = (tiles: Tile[], metric: string) => tiles.find((tile) => tile.metric === metric)!;
  const daysOfAccount = (accountId: string, from: number, to: number) => t.prisma.channelDay.findMany({ where: { accountId, day: { gte: startOf(from), lte: startOf(to) } }, orderBy: { day: "asc" } }) as unknown as Promise<Row[]>;

  describe("the overview", () => {
    it("answers a period's numbers against the period before, its days, followers, today's readings and the best posts", async () => {
      const a = await setUp();
      const account = await ready(a, "instagram");
      const overview = await read(a, "overview");

      expect(overview.range).toEqual({ from: dayAgo(29), to: dayAgo(0), previousFrom: dayAgo(59), previousTo: dayAgo(30), days: 30 });
      expect(overview.channels).toEqual([expect.objectContaining({ channel: "instagram", state: "connected", historyState: "ready", numbersReadAt: t.clock.now().toISOString() })]);
      expect(overview.refreshAt).toBeNull();

      const [now, before] = [await daysOfAccount(account.id, 29, 0), await daysOfAccount(account.id, 59, 30)];
      const reach = tileOf(overview.tiles, "reach");
      expect(reach).toMatchObject({ value: sum(now, "reach"), previous: sum(before, "reach"), difference: sum(now, "reach") - sum(before, "reach"), leftOut: [] });
      expect(reach.change).toBeCloseTo((sum(now, "reach") - sum(before, "reach")) / sum(before, "reach"));
      const engagements = sum(now, "likes") + sum(now, "comments") + sum(now, "shares") + sum(now, "saves");
      expect(tileOf(overview.tiles, "engagements").value).toBe(engagements);
      expect(tileOf(overview.tiles, "engagementRate").value).toBeCloseTo(engagements / sum(now, "reach"));
      expect(tileOf(overview.tiles, "followers")).toMatchObject({ value: now.at(-1)!.followers, previous: before.at(-1)!.followers });
      // Instagram gives no link clicks: not a 0, and the tile says who is left out.
      expect(tileOf(overview.tiles, "clicks")).toEqual({ metric: "clicks", value: null, previous: null, difference: null, change: null, leftOut: ["instagram"] });
      expect(tileOf(overview.tiles, "posts").value).toBe(await t.prisma.channelPost.count({ where: { publishedAt: { gte: startOf(29) } } }));
      // This workspace has one channel: its own tiles are the same.
      expect(overview.channels[0].tiles).toEqual(overview.tiles);

      expect(overview.days).toHaveLength(30);
      expect(overview.days[0]).toMatchObject({ day: dayAgo(29), reach: now[0]!.reach, followers: now[0]!.followers, rateBase: "reach" });
      expect(sum(overview.days, "posts")).toBe(tileOf(overview.tiles, "posts").value);
      expect(overview.followers).toEqual([{ channel: "instagram", points: now.map((row, index) => ({ day: dayAgo(29 - index), followers: row.followers })) }]);
      expect(overview.readings).toEqual([expect.objectContaining({ channel: "instagram", at: t.clock.now().toISOString(), reach: now.at(-1)!.reach })]);

      expect(overview.bestPosts.length).toBeGreaterThan(0);
      expect(overview.bestPosts.length).toBeLessThanOrEqual(5);
      const rates = overview.bestPosts.map((post: Row) => post.engagementRate);
      expect(rates).toEqual([...rates].sort((x, y) => y - x));
      expect(overview.bestPosts[0]).toMatchObject({ channel: "instagram", postId: null, campaignId: null, clicks: null, rateBase: "reach" });
    });

    it("takes a named period, or two days of the person's own; a range that is not one is refused", async () => {
      const a = await setUp();
      const account = await ready(a, "instagram");
      expect((await read(a, "overview?period=today")).range).toEqual({ from: dayAgo(0), to: dayAgo(0), previousFrom: dayAgo(1), previousTo: dayAgo(1), days: 1 });
      expect((await read(a, "overview?period=90d")).days).toHaveLength(90);

      const past = await read(a, `overview?from=${dayAgo(20)}&to=${dayAgo(11)}`);
      expect(past.range).toMatchObject({ from: dayAgo(20), to: dayAgo(11), previousFrom: dayAgo(30), previousTo: dayAgo(21), days: 10 });
      expect(tileOf(past.tiles, "reach").value).toBe(sum(await daysOfAccount(account.id, 20, 11), "reach"));
      // It does not end today: there is no reading to draw.
      expect(past.readings).toEqual([]);

      // Before the history: nothing was kept, which is not 0.
      const old = await read(a, `overview?from=${dayAgo(300)}&to=${dayAgo(200)}`);
      expect(tileOf(old.tiles, "reach")).toMatchObject({ value: null, previous: null, change: null });
      expect(old.days.every((day: Row) => day.reach === null && day.followers === null && day.posts === 0)).toBe(true);

      for (const query of [`from=${dayAgo(5)}`, `to=${dayAgo(5)}`, `from=${dayAgo(5)}&to=${dayAgo(6)}`, `from=${dayAgo(400)}&to=${dayAgo(1)}`, "from=2026-02-30&to=2026-03-02"]) {
        expect((await a.browser.get(`${a.analytics}/overview?${query}`).expect(400)).body.errorCode).toBe("analytics_range");
      }
      expect((await a.browser.get(`${a.analytics}/overview?period=3d`).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.get(`${a.analytics}/overview?channel=threads`).expect(400)).body.errorCode).toBe("validation_failed");
    });

    it("adds channels up, says which a number leaves out, and narrows to one channel", async () => {
      const a = await setUp();
      const instagram = await ready(a, "instagram");
      const tiktok = await ready(a, "tiktok");
      const [mine, theirs] = [await daysOfAccount(instagram.id, 29, 0), await daysOfAccount(tiktok.id, 29, 0)];

      const all = await read(a, "overview");
      expect(all.channels.map((channel: { channel: string }) => channel.channel)).toEqual(["instagram", "tiktok"]);
      expect(tileOf(all.tiles, "likes")).toMatchObject({ value: sum(mine, "likes") + sum(theirs, "likes"), leftOut: [] });
      // TikTok gives no reach: the total is Instagram's, and says so; the rate divides each by what it gives.
      expect(tileOf(all.tiles, "reach")).toMatchObject({ value: sum(mine, "reach"), leftOut: ["tiktok"] });
      expect(all.days[0].rateBase).toBe("mixed");
      expect(all.days.at(-1).followers).toBe(mine.at(-1)!.followers! + theirs.at(-1)!.followers!);
      expect(all.followers).toHaveLength(2);

      const one = await read(a, "overview?channel=tiktok");
      expect(one.channels).toHaveLength(2);
      expect(tileOf(one.tiles, "views").value).toBe(sum(theirs, "views"));
      expect(tileOf(one.tiles, "reach")).toMatchObject({ value: null, leftOut: ["tiktok"] });
      expect(one.days[0].rateBase).toBe("views");
      expect(one.followers.map((line: { channel: string }) => line.channel)).toEqual(["tiktok"]);
      expect(one.bestPosts.every((post: { channel: string }) => post.channel === "tiktok")).toBe(true);
      expect(one.readings.every((reading: { channel: string }) => reading.channel === "tiktok")).toBe(true);

      // A channel that is not connected: nothing, and no failure.
      const none = await read(a, "overview?channel=facebook");
      expect(tileOf(none.tiles, "reach").value).toBeNull();
      expect(none.bestPosts).toEqual([]);
    });

    it("answers what is there while a history is still coming in, and nothing connected at all", async () => {
      const a = await setUp();
      const empty = await read(a, "overview");
      expect(empty).toMatchObject({ channels: [], followers: [], bestPosts: [], readings: [] });
      expect(tileOf(empty.tiles, "posts").value).toBe(0);

      await a.browser.post(`${a.social}/instagram/connect`).expect(200);
      await a.browser.get(`${a.social}/instagram/connection`).expect(200);
      expect((await read(a, "overview")).channels).toEqual([expect.objectContaining({ channel: "instagram", historyState: "waiting", numbersReadAt: null })]);
      await sweep();
      expect((await read(a, "overview")).channels[0].historyState).toBe("importing");
    });
  });

  it("patterns: when posts do best, in the person's time, and what kind", async () => {
    const a = await setUp();
    await ready(a, "instagram");
    const total = await t.prisma.channelPost.count();
    const patterns = await read(a, `patterns?${history()}`);
    expect(patterns).toMatchObject({ posts: total, timesMinPosts: 10 });
    expect(patterns.times.reduce((count: number, cell: { posts: number }) => count + cell.posts, 0)).toBe(total);
    expect(patterns.times.every((cell: { weekday: number; hour: number }) => cell.weekday >= 1 && cell.weekday <= 7 && cell.hour >= 0 && cell.hour <= 23)).toBe(true);
    expect(patterns.kinds.reduce((count: number, kind: { posts: number }) => count + kind.posts, 0)).toBe(total);
    expect(patterns.kinds[0]).toEqual({ kind: expect.any(String), posts: expect.any(Number), averageReach: expect.any(Number), engagementRate: expect.any(Number) });

    const shifted = await read(a, `patterns?${history()}&utcOffsetMinutes=180`);
    const hours = (cells: { hour: number }[]) => cells.map((cell) => cell.hour).sort((x, y) => x - y);
    expect(hours(shifted.times)).toEqual(hours(patterns.times.map((cell: { hour: number }) => ({ hour: (cell.hour + 3) % 24 }))));

    // Too few posts to say when.
    expect((await read(a, "patterns?period=today")).times).toEqual([]);
    expect((await a.browser.get(`${a.analytics}/patterns?utcOffsetMinutes=900`).expect(400)).body.errorCode).toBe("validation_failed");
  });

  describe("posts", () => {
    it("lists a period's posts a page at a time, sorted by any number, a post without it last", async () => {
      const a = await setUp();
      await ready(a, "instagram");
      await ready(a, "tiktok");
      const total = await t.prisma.channelPost.count();
      expect(total).toBeGreaterThan(30);

      const first = await read(a, `posts?${history()}`);
      expect(first).toMatchObject({ total, range: { days: 91 } });
      expect(first.items).toHaveLength(30);
      const times = first.items.map((post: { publishedAt: string }) => post.publishedAt);
      expect(times).toEqual([...times].sort().reverse());
      const second = await read(a, `posts?${history()}&cursor=${first.nextCursor}`);
      expect(second.items.some((post: { id: string }) => first.items.some((seen: { id: string }) => seen.id === post.id))).toBe(false);

      // TikTok gives no reach: its posts come after every Instagram post.
      const seen: (Row & { channel: string })[] = [];
      for (let cursor: string | null = "0"; cursor !== null; ) {
        const page = await read(a, `posts?${history()}&sort=reach&cursor=${cursor}`);
        seen.push(...page.items);
        cursor = page.nextCursor;
      }
      expect(seen).toHaveLength(total);
      const given = seen.filter((post) => post.reach !== null).map((post) => post.reach!);
      expect(given).toEqual([...given].sort((x, y) => y - x));
      expect(seen.slice(given.length).every((post) => post.reach === null && post.channel === "tiktok")).toBe(true);
      const rising = (await read(a, `posts?${history()}&sort=engagementRate&order=asc`)).items.map((post: Row) => post.engagementRate);
      expect(rising).toEqual([...rising].sort((x, y) => x - y));

      expect((await read(a, `posts?${history()}&channel=tiktok`)).total).toBe(await t.prisma.channelPost.count({ where: { channel: "tiktok" } }));
      expect((await read(a, "posts?period=today")).total).toBe(await t.prisma.channelPost.count({ where: { publishedAt: { gte: startOf(0) } } }));
      expect((await a.browser.get(`${a.analytics}/posts?sort=text`).expect(400)).body.errorCode).toBe("validation_failed");
    });

    it("one post: its numbers, how they grew, and how it stands against its channel's usual", async () => {
      const a = await setUp();
      const account = await ready(a, "instagram");
      const row = await t.prisma.channelPost.findFirstOrThrow({ orderBy: { reach: "desc" } });
      // Yesterday it stood lower.
      await t.prisma.channelPostDay.create({ data: { channelPostId: row.id, day: startOf(1), reach: 1, likes: 0 } });

      const detail = await read(a, `posts/${row.id}`);
      expect(detail.post).toMatchObject({ id: row.id, channel: "instagram", kind: row.kind, text: row.text, url: row.url, reach: row.reach, likes: row.likes, fileId: null, postId: null });
      expect(detail.post.engagementRate).toBeCloseTo(((row.likes ?? 0) + (row.comments ?? 0) + (row.shares ?? 0) + (row.saves ?? 0)) / row.reach!);
      expect(detail.days).toEqual([expect.objectContaining({ day: dayAgo(1), reach: 1, engagements: 0, engagementRate: 0 }), expect.objectContaining({ day: dayAgo(0), reach: row.reach })]);

      const others = await t.prisma.channelPost.findMany({ where: { accountId: account.id, id: { not: row.id } } });
      const mean = others.reduce((total, post) => total + post.reach!, 0) / others.length;
      expect(detail.usual.posts).toBe(others.length);
      expect(detail.usual.reach).toBeCloseTo(mean);
      expect(detail.usual.reachChange).toBeCloseTo((row.reach! - mean) / mean);
      expect(detail.usual.reachChange).toBeGreaterThan(0);

      await a.browser.get(`${a.analytics}/posts/${a.workspaceId}`).expect(404);
      await a.browser.get(`${a.analytics}/posts/not-an-id`).expect(400);
    });

    it("comments are read from the channel when asked, held for ten minutes and never kept; a channel that gives none says so", async () => {
      const a = await setUp();
      await ready(a, "instagram");
      const rows = await t.prisma.channelPost.findMany({ where: { channelPostId: { not: null } } });
      const asked = jest.spyOn(simulator(), "comments");
      let post = rows[0]!;
      let first: { state: string; items: Record<string, unknown>[]; nextCursor: string | null } | null = null;
      // The simulator gives each post its own count: one with more than a page.
      const opened = new Set<string>();
      for (const row of rows) {
        opened.add(row.id);
        const page = await read(a, `posts/${row.id}/comments`);
        if (page.nextCursor) [post, first] = [row, page];
        if (first) break;
      }
      expect(first).toMatchObject({ state: "given" });
      expect(first!.items).toHaveLength(5);
      expect(first!.items[0]).toEqual({ id: expect.any(String), author: "Simulated Person 1", fromOwner: false, text: "Simulated comment 1", at: expect.any(String), likes: expect.any(Number), replyCount: 1, replies: [{ id: expect.any(String), author: "Simulated account", fromOwner: true, text: "Simulated reply", at: expect.any(String), likes: 0 }] });

      const calls = asked.mock.calls.length;
      expect(await read(a, `posts/${post.id}/comments`)).toEqual(first);
      expect(asked).toHaveBeenCalledTimes(calls);
      const more = await read(a, `posts/${post.id}/comments?cursor=${first!.nextCursor!}`);
      expect(more.items[0].author).toBe("Simulated Person 6");
      expect(asked).toHaveBeenCalledTimes(calls + 1);
      // Nothing of them is in the database.
      expect(JSON.stringify(await t.prisma.channelPost.findUniqueOrThrow({ where: { id: post.id } }))).not.toContain("Simulated Person");

      const other = rows.find((row) => !opened.has(row.id))!;
      await t.prisma.channelPost.update({ where: { id: other.id }, data: { channelPostId: `fresh-${other.id}` } });
      asked.mockRejectedValueOnce(new ProviderUnavailable(ProviderErrorCode.timeout));
      expect((await a.browser.get(`${a.analytics}/posts/${other.id}/comments`).expect(503)).body.errorCode).toBe("comments_unavailable");
      // A failure is not held: the next asking reads the channel.
      asked.mockRejectedValueOnce(new ProviderRejected(SocialErrorCode.notGiven));
      expect(await read(a, `posts/${other.id}/comments`)).toEqual({ state: "not_given", items: [], nextCursor: null });

      // A post the channel gave no id for: nothing to ask by.
      const third = rows.find((row) => !opened.has(row.id) && row.id !== other.id)!;
      await t.prisma.channelPost.update({ where: { id: third.id }, data: { channelPostId: null } });
      const before = asked.mock.calls.length;
      expect((await read(a, `posts/${third.id}/comments`)).state).toBe("not_given");
      expect(asked).toHaveBeenCalledTimes(before);
      await a.browser.get(`${a.analytics}/posts/${a.workspaceId}/comments`).expect(404);
    });
  });

  it("the audience: the latest reading by kind, largest first, and why there is none", async () => {
    const a = await setUp();
    expect(await read(a, "audience?channel=instagram")).toEqual({ channel: "instagram", state: "not_connected", readOn: null, kinds: [] });
    await a.browser.post(`${a.social}/instagram/connect`).expect(200);
    await a.browser.get(`${a.social}/instagram/connection`).expect(200);
    expect(await read(a, "audience?channel=instagram")).toMatchObject({ state: "not_read", kinds: [] });

    await sweep();
    const audience = await read(a, "audience?channel=instagram");
    expect(audience).toMatchObject({ channel: "instagram", state: "given", readOn: dayAgo(0) });
    expect(audience.kinds.map((kind: { kind: string }) => kind.kind)).toEqual(["age", "gender", "country", "city"]);
    for (const kind of audience.kinds) {
      const shares = kind.segments.map((segment: { share: number }) => segment.share);
      expect(shares).toEqual([...shares].sort((x, y) => y - x));
      expect(shares.reduce((total: number, share: number) => total + share, 0)).toBeLessThanOrEqual(1.0001);
    }

    // An older reading stays kept; the latest is the one answered.
    const account = await t.prisma.socialAccount.findFirstOrThrow();
    await t.prisma.channelAudience.create({ data: { accountId: account.id, readOn: startOf(7), kind: "age", segment: "13-17", share: 0.9 } });
    expect(await read(a, "audience?channel=instagram")).toEqual(audience);

    await ready(a, "linkedin", "member");
    expect(await read(a, "audience?channel=linkedin")).toEqual({ channel: "linkedin", state: "not_given", readOn: null, kinds: [] });
    expect((await a.browser.get(`${a.analytics}/audience`).expect(400)).body.errorCode).toBe("validation_failed");
  });

  it("campaigns: the sum of their own published posts, by channel and by day, and their posts ranked", async () => {
    const a = await setUp();
    const now = t.clock.now();
    const campaign = (title: string) => t.prisma.campaign.create({ data: { workspaceId: a.workspaceId, goal: title, title, createdAt: now, updatedAt: now } });
    const [winter, quiet] = [await campaign("Sell the winter gift sets"), await campaign("Open the new shop")];
    await campaign("Nothing planned yet");
    let position = 0;
    const post = (campaignId: string, channel: SocialChannel, daysAgo: number | null, ref: string) => {
      position += 1;
      const sent = daysAgo === null ? {} : { publishState: "published" as const, publishedAt: new Date(now.getTime() - daysAgo * DAY), providerPostRef: `sim_post_ok_${channel}_0123456789abcde${String(position)}_${Buffer.from(ref).toString("hex")}` };
      return t.prisma.post.create({ data: { workspaceId: a.workspaceId, campaignId, position, channel, caption: "Gift sets are back", scheduledAt: now, createdAt: now, updatedAt: now, ...sent } });
    };
    const recent = await post(winter.id, "facebook", 2, "test-post-1");
    const older = await post(winter.id, "facebook", 40, "test-post-2");
    const elsewhere = await post(winter.id, "tiktok", 3, "test-post-3");
    await post(winter.id, "facebook", null, "test-post-4");
    await post(quiet.id, "facebook", null, "test-post-5");
    await ready(a, "facebook", "page-1");
    await ready(a, "tiktok");
    const numbers = async (ids: string[]) => (await t.prisma.channelPost.findMany({ where: { postId: { in: ids } } })) as unknown as Row[];
    const found = (list: { campaigns: (Row & { campaignId: string })[] }, id: string) => list.campaigns.find((each) => each.campaignId === id)!;

    const list = await read(a, "campaigns");
    expect(list.campaigns.map((each: { title: string }) => each.title).sort()).toEqual(["Open the new shop", "Sell the winter gift sets"]);
    const inRange = await numbers([recent.id, elsewhere.id]);
    expect(found(list, winter.id)).toMatchObject({ title: "Sell the winter gift sets", postsPlanned: 4, postsPublished: 2, likes: sum(inRange, "likes"), reach: sum(inRange, "reach"), rateBase: "mixed" });
    expect(found(list, quiet.id)).toMatchObject({ postsPlanned: 1, postsPublished: 0, likes: null, engagementRate: null });
    expect(found(await read(a, "campaigns?period=90d"), winter.id).postsPublished).toBe(3);
    expect(found(await read(a, "campaigns?channel=tiktok"), winter.id)).toMatchObject({ postsPublished: 1, likes: sum(await numbers([elsewhere.id]), "likes") });

    const all = await numbers([recent.id, older.id, elsewhere.id]);
    const one = await read(a, `campaigns/${winter.id}`);
    expect(one.campaign).toMatchObject({ campaignId: winter.id, postsPlanned: 4, postsPublished: 3, likes: sum(all, "likes") });
    expect(one.channels.map((each: { channel: string; posts: number }) => [each.channel, each.posts]).sort()).toEqual([["facebook", 2], ["tiktok", 1]]);
    expect(one.days).toEqual([expect.objectContaining({ day: dayAgo(0), likes: sum(all, "likes") })]);
    expect(one.posts).toHaveLength(3);
    expect(one.posts[0]).toMatchObject({ campaignId: winter.id, campaignTitle: "Sell the winter gift sets", postId: expect.any(String) });
    expect((await read(a, `posts?period=90d&campaignId=${winter.id}`)).total).toBe(3);
    // The calendar asks by our own post's id.
    expect(await read(a, `own-posts/${recent.id}`)).toEqual(one.posts.find((each: { postId: string }) => each.postId === recent.id));
    await a.browser.get(`${a.analytics}/own-posts/${quiet.id}`).expect(404);

    // A day later one post gained: the campaign's line carries the others forward.
    const moved = await t.prisma.channelPost.findFirstOrThrow({ where: { postId: recent.id } });
    t.clock.advance(DAY);
    await t.prisma.channelPostDay.create({ data: { channelPostId: moved.id, day: startOf(0), likes: moved.likes! + 10 } });
    const next = (await read(a, `campaigns/${winter.id}`)).days;
    expect(next.map((day: Row) => [day.day, day.likes])).toEqual([[dayAgo(1), sum(all, "likes")], [dayAgo(0), sum(all, "likes") + 10]]);

    expect((await read(a, `campaigns/${quiet.id}`)).days).toEqual([]);
    await a.browser.get(`${a.analytics}/campaigns/${a.workspaceId}`).expect(404);
  });

  describe("what a person asks for", () => {
    it("a refresh makes the next sweep read the channels, once every 15 minutes, and is recorded", async () => {
      const a = await setUp();
      const account = await ready(a, "instagram");
      t.clock.advance(20 * MINUTE);
      expect((await sweep()).reads).toBe(0);

      const answer = (await a.browser.post(`${a.analytics}/refresh`).expect(200)).body.data;
      expect(new Date(answer.refreshAt).getTime()).toBe(t.clock.now().getTime() + 15 * MINUTE);
      expect((await t.prisma.socialAccount.findUniqueOrThrow({ where: { id: account.id } })).numbersDueAt).toEqual(t.clock.now());
      expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "analytics.refreshed" } })).toMatchObject({ actorType: "user", actorId: a.owner.id, targetType: "workspace", targetId: a.workspaceId, after: { channels: 1 } });
      expect((await read(a, "overview")).refreshAt).not.toBeNull();
      expect((await sweep()).reads).toBe(1);

      const again = await a.browser.post(`${a.analytics}/refresh`).expect(429);
      expect(again.body).toMatchObject({ errorCode: "analytics_refreshed_recently", details: [{ field: "retryAfter", rule: expect.stringMatching(/^\d+$/) }] });
      expect(await t.prisma.auditEvent.count({ where: { action: "analytics.refreshed" } })).toBe(1);
      // Another workspace waits for nobody.
      const other = await setUp("owner-2@example.test");
      await other.browser.post(`${other.analytics}/refresh`).expect(200);
    });

    it("a failed history is brought in again from the first try, and recorded; one that did not fail is left as it is", async () => {
      const a = await setUp();
      const account = await ready(a, "instagram");
      await a.browser.post(`${a.analytics}/channels/instagram/import`).expect(204);
      expect(await t.prisma.socialAccount.findUniqueOrThrow({ where: { id: account.id } })).toMatchObject({ historyState: "ready" });
      expect(await t.prisma.auditEvent.count({ where: { action: "analytics.import_requested" } })).toBe(0);

      await t.prisma.socialAccount.update({ where: { id: account.id }, data: { historyState: "failed", historyAttempts: 3, historyEndedAt: t.clock.now() } });
      await a.browser.post(`${a.analytics}/channels/instagram/import`).expect(204);
      expect(await t.prisma.socialAccount.findUniqueOrThrow({ where: { id: account.id } })).toMatchObject({ historyState: "waiting", historyAttempts: 0, historyRetryAt: null, historyEndedAt: null });
      const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "analytics.import_requested" } });
      expect(event).toMatchObject({ actorId: a.owner.id, targetType: "social_account", targetId: account.id, after: { workspaceId: a.workspaceId, channel: "instagram" } });
      expect(JSON.stringify(event)).not.toContain("simulated_instagram");
      await sweep();
      await sweep();
      expect((await t.prisma.socialAccount.findUniqueOrThrow({ where: { id: account.id } })).historyState).toBe("ready");

      await a.browser.post(`${a.analytics}/channels/facebook/import`).expect(404);
      await a.browser.post(`${a.analytics}/channels/threads/import`).expect(404);
    });
  });

  it("who may: members read and do not ask; another account sees nothing; signed out is refused; off answers social_closed", async () => {
    const a = await setUp();
    await ready(a, "instagram");
    const post = await t.prisma.channelPost.findFirstOrThrow();
    const campaign = await t.prisma.campaign.create({ data: { workspaceId: a.workspaceId, goal: "Test goal 1", title: "Test goal 1", createdAt: t.clock.now(), updatedAt: t.clock.now() } });
    const mine = await t.prisma.post.create({ data: { workspaceId: a.workspaceId, campaignId: campaign.id, position: 0, channel: "instagram", caption: "Test caption 1", scheduledAt: t.clock.now(), createdAt: t.clock.now(), updatedAt: t.clock.now() } });
    await t.prisma.channelPost.update({ where: { id: post.id }, data: { postId: mine.id } });
    const reads = ["overview", "patterns", "posts", `posts/${post.id}`, `own-posts/${mine.id}`, `posts/${post.id}/comments`, "audience?channel=instagram", "campaigns", `campaigns/${campaign.id}`];
    const asks = ["refresh", "channels/instagram/import"];

    const member = await fx.member(a.accountId, [a.workspaceId]);
    for (const path of reads) await member.browser.get(`${a.analytics}/${path}`).expect(200);
    for (const path of asks) expect((await member.browser.post(`${a.analytics}/${path}`).expect(403)).body.errorCode).toBe("forbidden");
    const admin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
    await admin.browser.post(`${a.analytics}/channels/instagram/import`).expect(204);
    // A member without this workspace, and another account's owner.
    const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id], "member-2@example.test");
    const other = await setUp("owner-2@example.test");
    for (const path of reads) {
      await outsider.browser.get(`${a.analytics}/${path}`).expect(404);
      await other.browser.get(`${a.analytics}/${path}`).expect(404);
      await t.http().get(`${a.analytics}/${path}`).expect(401);
    }
    // Their own workspace answers nothing of this one's.
    expect((await read(other, "posts?period=90d")).total).toBe(0);
    await other.browser.get(`${other.analytics}/posts/${post.id}`).expect(404);
    await other.browser.get(`${other.analytics}/posts/${post.id}/comments`).expect(404);
    await other.browser.get(`${other.analytics}/campaigns/${campaign.id}`).expect(404);

    await t.setFlag("social_publishing", false);
    for (const path of reads) expect((await a.browser.get(`${a.analytics}/${path}`).expect(403)).body.errorCode).toBe("social_closed");
    for (const path of asks) expect((await a.browser.post(`${a.analytics}/${path}`).expect(403)).body.errorCode).toBe("social_closed");
  });

  describe("staff (docs/features/social-analytics.md, Admin monitoring and controls)", () => {
    const staff = async (username: string, role: "admin" | "editor" = "admin") => {
      await t.createStaff({ username, role });
      const browser = await newBrowser(t);
      await browser.signIn(username);
      return browser;
    };

    it("see where the histories stand, channels read late, the reads counted and what is stored, never a post's text or a handle", async () => {
      const admin = await staff("test-admin-1");
      const a = await setUp();
      const account = await ready(a, "instagram");
      const late = await ready(a, "linkedin", "member");
      await t.prisma.socialAccount.update({ where: { id: late.id }, data: { historyState: "failed", historyAttempts: 3, historyEndedAt: t.clock.now(), numbersReadAt: new Date(t.clock.now().getTime() - 25 * 60 * MINUTE) } });

      const response = await admin.get("/v1/admin/social/analytics").expect(200);
      const numbers = response.body.data;
      expect(Object.fromEntries(numbers.byHistory.map((row: { state: string; accounts: number }) => [row.state, row.accounts]))).toEqual({ waiting: 0, importing: 0, ready: 1, failed: 1 });
      expect(numbers).toMatchObject({ notRead: 1, notReadHours: 24, readsFailed: 0, picturesCopied: 0, pictures: 0, pictureBytes: 0 });
      expect(numbers.readsDone).toBeGreaterThanOrEqual(2);
      expect(numbers.posts).toBe(await t.prisma.channelPost.count());
      expect(numbers.posts).toBeGreaterThan(0);
      expect(numbers.dailyRows).toBe((await t.prisma.channelDay.count()) + (await t.prisma.channelPostDay.count()));
      expect(numbers.failed).toEqual([{ socialAccountId: late.id, accountId: a.accountId, workspaceId: a.workspaceId, workspaceName: "Test Business 1", channel: "linkedin", attempts: 3, endedAt: t.clock.now().toISOString() }]);
      // Nothing a person wrote, and no account's own name.
      const post = await t.prisma.channelPost.findFirstOrThrow({ where: { accountId: account.id, text: { not: null } } });
      expect(JSON.stringify(response.body)).not.toContain(post.text);
      for (const stored of [account, late]) for (const own of [stored.handle, stored.name]) if (own) expect(JSON.stringify(response.body)).not.toContain(own);
    });

    it("bring a failed history in again, audited as staff; one that did not fail is left as it is; off is refused", async () => {
      const admin = await staff("test-admin-1");
      const a = await setUp();
      const account = await ready(a, "instagram");
      const before = (await admin.post(`/v1/admin/social/analytics/accounts/${account.id}/import`).expect(200)).body.data;
      expect(before.failed).toEqual([]);
      expect(await t.prisma.auditEvent.count({ where: { action: "analytics.import_retried" } })).toBe(0);

      await t.prisma.socialAccount.update({ where: { id: account.id }, data: { historyState: "failed", historyAttempts: 3, historyEndedAt: t.clock.now() } });
      expect((await admin.get("/v1/admin/social/analytics").expect(200)).body.data.failed).toHaveLength(1);
      const after = (await admin.post(`/v1/admin/social/analytics/accounts/${account.id}/import`).expect(200)).body.data;
      expect(after.failed).toEqual([]);
      expect(after.byHistory).toContainEqual({ state: "waiting", accounts: 1 });
      expect(await t.prisma.socialAccount.findUniqueOrThrow({ where: { id: account.id } })).toMatchObject({ historyState: "waiting", historyAttempts: 0, historyEndedAt: null });
      const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "analytics.import_retried" } });
      expect(event).toMatchObject({ actorType: "staff", targetType: "social_account", targetId: account.id, before: { historyState: "failed" }, after: { historyState: "waiting", workspaceId: a.workspaceId, channel: "instagram" } });
      expect(await t.prisma.auditEvent.count({ where: { action: "analytics.import_requested" } })).toBe(0);
      // The worker takes it from there.
      await sweep();
      await sweep();
      expect((await t.prisma.socialAccount.findUniqueOrThrow({ where: { id: account.id } })).historyState).toBe("ready");

      await admin.post("/v1/admin/social/analytics/accounts/00000000-0000-4000-8000-000000000000/import").expect(404);
      await admin.post("/v1/admin/social/analytics/accounts/not-an-id/import").expect(400);
      await t.setFlag("social_publishing", false);
      expect((await admin.post(`/v1/admin/social/analytics/accounts/${account.id}/import`).expect(403)).body.errorCode).toBe("social_closed");
      // The numbers are still read with the flag off: what is stored stays.
      await admin.get("/v1/admin/social/analytics").expect(200);
    });

    it("only staff admins: editors, customers and the signed out are refused", async () => {
      const a = await setUp();
      const account = await ready(a, "instagram");
      const editor = await staff("test-editor-1", "editor");
      expect((await editor.get("/v1/admin/social/analytics").expect(403)).body.errorCode).toBe("forbidden");
      expect((await editor.post(`/v1/admin/social/analytics/accounts/${account.id}/import`).expect(403)).body.errorCode).toBe("forbidden");
      await a.browser.get("/v1/admin/social/analytics").expect(401);
      await a.browser.post(`/v1/admin/social/analytics/accounts/${account.id}/import`).expect(401);
      await t.http().get("/v1/admin/social/analytics").expect(401);
    });
  });
});
