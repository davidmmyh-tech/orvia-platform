import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "@/infra/providers/provider-error";
import type { SimulatedSocialProvider, SimulatedSocialWebhookBody } from "@/infra/providers/social/adapters/simulated-social.adapter";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { SOCIAL_PROVIDER, type SocialChannel, SocialErrorCode } from "@/infra/providers/social/social.port";
import { SocialAnalytics, socialRules } from "@/modules/core/social/social.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// A history copies a picture per post, each encoded again: slower than the default allows.
jest.setTimeout(60_000);

/** docs/features/social-analytics.md: the worker's side (step 2). The worker does not run here: the test calls its sweep. */
describe("Social analytics: bringing in and keeping up (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["agents", "social_publishing", "brand_assets"]) await t.setFlag(flag, true);
    jest.restoreAllMocks();
  });

  afterAll(() => t.app.close());

  const simulator = () => t.app.get<SimulatedSocialProvider>(SOCIAL_PROVIDER, { strict: false });
  const sweep = () => t.app.get(SocialAnalytics, { strict: false }).sweep();
  const day = (ago: number) => new Date(`${new Date(t.clock.now().getTime() - ago * DAY).toISOString().slice(0, 10)}T00:00:00.000Z`);

  async function setUp(email = "owner-1@example.test") {
    const a = await fx.account(email);
    const workspaceId = a.workspaces[0]!.id;
    return { ...a, workspaceId, social: `/v1/workspaces/${workspaceId}/social/accounts`, files: `/v1/workspaces/${workspaceId}/files` };
  }
  type SetUp = Awaited<ReturnType<typeof setUp>>;

  async function connect(a: SetUp, channel: SocialChannel, optionId?: string) {
    await a.browser.post(`${a.social}/${channel}/connect`).expect(200);
    await a.browser.get(`${a.social}/${channel}/connection`).expect(200);
    if (optionId) await a.browser.post(`${a.social}/${channel}/connection/choose`, { optionId }).expect(200);
    return t.prisma.socialAccount.findFirstOrThrow({ where: { workspaceId: a.workspaceId, channel } });
  }
  const account = (id: string) => t.prisma.socialAccount.findUniqueOrThrow({ where: { id } });
  /** Connected, with its history brought in: asked for by one sweep, read by the next. */
  async function ready(a: SetUp, channel: SocialChannel, optionId?: string) {
    const connected = await connect(a, channel, optionId);
    await sweep();
    await sweep();
    return account(connected.id);
  }

  it("a connected channel's past is asked for, then brought in: its posts with today's numbers, its days, a reading, and its audience", async () => {
    const a = await setUp();
    const connected = await connect(a, "instagram");
    expect(connected).toMatchObject({ historyState: "waiting", numbersReadAt: null });

    expect(await sweep()).toEqual({ histories: 1, reads: 0, audiences: 1 });
    expect(await account(connected.id)).toMatchObject({ historyState: "importing", historyStartedAt: t.clock.now(), audienceState: "given" });
    expect(await t.prisma.channelPost.count()).toBe(0);

    await sweep();
    const after = await account(connected.id);
    expect(after).toMatchObject({ historyState: "ready", historyAttempts: 0, historyImportRef: null, numbersReadAt: t.clock.now(), numbersFailures: 0 });
    expect(after.numbersDueAt!.getTime()).toBe(t.clock.now().getTime() + 6 * 60 * MINUTE);

    const posts = await t.prisma.channelPost.findMany({ include: { days: true } });
    expect(posts.length).toBeGreaterThan(5);
    expect(posts.length).toBeLessThanOrEqual(200);
    for (const post of posts) {
      expect(post).toMatchObject({ workspaceId: a.workspaceId, accountId: connected.id, channel: "instagram", postId: null });
      expect(post.publishedAt.getTime()).toBeGreaterThanOrEqual(day(90).getTime());
      // Instagram gives no link clicks: kept as nothing, never as 0.
      expect(post.clicks).toBeNull();
      expect(post.reach).not.toBeNull();
      expect(post.days).toEqual([expect.objectContaining({ day: day(0), reach: post.reach, likes: post.likes })]);
    }

    const days = await t.prisma.channelDay.findMany({ orderBy: { day: "asc" } });
    expect(days).toHaveLength(91);
    expect(days[0]!.day).toEqual(day(90));
    expect(days.at(-1)).toMatchObject({ day: day(0), workspaceId: a.workspaceId, channel: "instagram" });
    expect(await t.prisma.channelReading.findMany()).toEqual([expect.objectContaining({ accountId: connected.id, at: t.clock.now(), reach: days.at(-1)!.reach })]);

    const audience = await t.prisma.channelAudience.findMany();
    expect(new Set(audience.map((row) => row.kind))).toEqual(new Set(["age", "gender", "country", "city"]));
    expect(audience.every((row) => row.readOn.getTime() === day(0).getTime() && row.share > 0 && row.share <= 1)).toBe(true);
  });

  it("a brought-in post's picture is copied to our storage: served by the files route, never listed, never counted, not a person's to delete", async () => {
    const a = await setUp();
    await ready(a, "instagram");
    const posts = await t.prisma.channelPost.findMany();
    expect(posts.every((post) => post.fileId !== null && post.pictureTries === 0)).toBe(true);

    const file = await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: posts[0]!.fileId! }, include: { variants: true } });
    expect(file).toMatchObject({ kind: "channel_picture", status: "ready", mimeType: "image/webp", expiresAt: null, uploadedById: null });
    expect(file.variants).toHaveLength(1);
    expect(Number((await t.prisma.workspace.findUniqueOrThrow({ where: { id: a.workspaceId } })).storageBytes)).toBe(0);

    const served = await a.browser.get(`${a.files}/${file.id}/content`).expect(200);
    expect(served.headers["content-type"]).toContain("image/webp");
    await a.browser.get(`${a.files}/${file.id}/content?variant=thumbnail`).expect(200);
    expect((await a.browser.get(a.files).expect(200)).body.data).toMatchObject({ items: [], total: 0 });
    await a.browser.delete(`${a.files}/${file.id}`).expect(404);
    await a.browser.post(`${a.files}/${file.id}/keep`).expect(404);
    await a.browser.get(`${a.files}?kind=channel_picture`).expect(400);
    // Another account's person cannot read it.
    const other = await setUp("owner-2@example.test");
    await other.browser.get(`${a.files}/${file.id}/content`).expect(404);
  });

  it("a picture the channel no longer serves is tried three times, then the post is left without one", async () => {
    const a = await setUp();
    jest.spyOn(simulator(), "picture").mockResolvedValue(null);
    const connected = await ready(a, "instagram");
    expect((await t.prisma.channelPost.findMany()).every((post) => post.fileId === null && post.pictureTries === 1)).toBe(true);
    for (let read = 0; read < 3; read += 1) {
      await t.prisma.socialAccount.update({ where: { id: connected.id }, data: { numbersDueAt: null } });
      await sweep();
    }
    expect((await t.prisma.channelPost.findMany()).every((post) => post.fileId === null && post.pictureTries === 3)).toBe(true);
    expect(simulator().picture).toHaveBeenCalledTimes(3 * (await t.prisma.channelPost.count()));
    expect(await t.prisma.workspaceFile.count()).toBe(0);
  });

  it("bytes that are not a picture are not stored", async () => {
    const a = await setUp();
    jest.spyOn(simulator(), "picture").mockResolvedValue(Buffer.from("<html><script>alert(1)</script></html>"));
    await ready(a, "instagram");
    expect(await t.prisma.workspaceFile.count()).toBe(0);
    expect((await t.prisma.channelPost.findMany()).every((post) => post.fileId === null && post.pictureTries === 1)).toBe(true);
  });

  it("a channel is read again only when it is due; a read writes the same rows, leaves settled days alone and writes the last days again", async () => {
    const a = await setUp();
    const connected = await ready(a, "facebook", "page-1");
    const counts = async () => ({ posts: await t.prisma.channelPost.count(), postDays: await t.prisma.channelPostDay.count(), days: await t.prisma.channelDay.count(), files: await t.prisma.workspaceFile.count() });
    const before = await counts();

    t.clock.advance(60 * MINUTE);
    expect((await sweep()).reads).toBe(0);

    const key = (ago: number) => ({ accountId_day: { accountId: connected.id, day: day(ago) } });
    await t.prisma.channelDay.update({ where: key(10), data: { reach: 1 } });
    await t.prisma.channelDay.update({ where: key(1), data: { reach: 1 } });
    t.clock.advance(5 * 60 * MINUTE);
    expect((await sweep()).reads).toBe(1);

    // Same day, same numbers: no new post, no new day row, no picture copied twice.
    expect(await counts()).toEqual(before);
    expect((await t.prisma.channelDay.findUniqueOrThrow({ where: key(10) })).reach).toBe(1);
    expect((await t.prisma.channelDay.findUniqueOrThrow({ where: key(1) })).reach).not.toBe(1);
    expect(await t.prisma.channelReading.count()).toBe(2);
  });

  it("a post's numbers get a row for a day only when they moved", async () => {
    const a = await setUp();
    const connected = await ready(a, "facebook", "page-1");
    const [moved, still] = await t.prisma.channelPost.findMany({ where: { likes: { not: null } }, take: 2 });
    // Yesterday's read saw fewer likes on one post; the other has not moved since.
    const yesterday = day(1);
    await t.prisma.channelPostDay.updateMany({ data: { day: yesterday } });
    await t.prisma.channelPost.update({ where: { id: moved!.id }, data: { likes: moved!.likes! - 1 } });
    await t.prisma.socialAccount.update({ where: { id: connected.id }, data: { numbersDueAt: null } });
    await sweep();

    expect(await t.prisma.channelPostDay.findMany({ where: { channelPostId: moved!.id }, orderBy: { day: "asc" } })).toEqual([expect.objectContaining({ day: yesterday }), expect.objectContaining({ day: day(0), likes: moved!.likes })]);
    expect(await t.prisma.channelPostDay.findMany({ where: { channelPostId: still!.id } })).toEqual([expect.objectContaining({ day: yesterday })]);
    expect((await t.prisma.channelPost.findUniqueOrThrow({ where: { id: moved!.id } })).likes).toBe(moved!.likes);
  });

  it("a post we published is read by its own id, linked to ours, with our publish time and no copied picture", async () => {
    const a = await setUp();
    const now = t.clock.now();
    const campaign = await t.prisma.campaign.create({ data: { workspaceId: a.workspaceId, goal: "Sell the winter gift sets", title: "Sell the winter gift sets", createdAt: now, updatedAt: now } });
    const post = (position: number, over: object) => t.prisma.post.create({ data: { workspaceId: a.workspaceId, campaignId: campaign.id, position, channel: "facebook", caption: "Gift sets are back", scheduledAt: now, createdAt: now, updatedAt: now, ...over } });
    const publishedAt = new Date(now.getTime() - 2 * DAY);
    const ours = await post(0, { publishState: "published", publishedAt, providerPostRef: `sim_post_ok_facebook_0123456789abcdef_${Buffer.from("test-post-1").toString("hex")}` });
    // Not published, or on another channel: not asked about.
    await post(1, { publishState: "failed", providerPostRef: `sim_post_refused_facebook_0123456789abcde0_${Buffer.from("test-post-2").toString("hex")}` });
    await post(2, { channel: "instagram", publishState: "published", publishedAt, providerPostRef: `sim_post_ok_instagram_0123456789abcde1_${Buffer.from("test-post-3").toString("hex")}` });

    const connected = await ready(a, "facebook", "page-1");
    const linked = await t.prisma.channelPost.findMany({ where: { postId: { not: null } } });
    expect(linked).toEqual([expect.objectContaining({ postId: ours.id, accountId: connected.id, providerRef: ours.providerPostRef, publishedAt, fileId: null })]);
    expect(linked[0]!.likes).toBeGreaterThan(0);

    // Read again: still one row for it.
    await t.prisma.socialAccount.update({ where: { id: connected.id }, data: { numbersDueAt: null } });
    await sweep();
    expect(await t.prisma.channelPost.count({ where: { postId: ours.id } })).toBe(1);
    // Our post removed from the calendar: what was read of it stays, without it.
    await t.prisma.post.delete({ where: { id: ours.id } });
    expect(await t.prisma.channelPost.count({ where: { id: linked[0]!.id, postId: null } })).toBe(1);
  });

  it("a LinkedIn profile, which gives no list of past posts and no audience, is read as it is", async () => {
    const a = await setUp();
    const connected = await connect(a, "linkedin", "member");
    await sweep();
    expect(await account(connected.id)).toMatchObject({ historyState: "ready", audienceState: "not_given" });
    expect(await t.prisma.channelDay.count()).toBe(91);
    expect(await t.prisma.channelAudience.count()).toBe(0);
    expect((await account(connected.id)).audienceDueAt!.getTime()).toBe(t.clock.now().getTime() + 30 * DAY);
  });

  it("the audience is read once a week, each reading kept", async () => {
    const a = await setUp();
    const connected = await ready(a, "instagram");
    const first = await t.prisma.channelAudience.count();
    t.clock.advance(6 * DAY);
    expect((await sweep()).audiences).toBe(0);
    t.clock.advance(DAY);
    expect((await sweep()).audiences).toBe(1);
    expect(await t.prisma.channelAudience.count()).toBe(first * 2);
    expect((await account(connected.id)).audienceReadAt).toEqual(t.clock.now());
  });

  it("the provider saying an account's numbers changed makes the next sweep read it; an unknown account changes nothing", async () => {
    const a = await setUp();
    const connected = await ready(a, "instagram");
    const webhook = (body: SimulatedSocialWebhookBody) => {
      const request = simulator().webhook(body);
      return t.http().post("/v1/webhooks/social").set({ ...(request.headers as Record<string, string>) }).send(request.rawBody.toString());
    };
    t.clock.advance(40 * MINUTE);
    expect((await sweep()).reads).toBe(0);
    await webhook({ type: "numbers_changed", accountRef: "sim_acc_instagram_unknown_only" }).expect(204);
    expect((await sweep()).reads).toBe(0);
    await webhook({ type: "numbers_changed", accountRef: connected.accountRef }).expect(204);
    expect((await account(connected.id)).numbersDueAt).toEqual(t.clock.now());
    expect((await sweep()).reads).toBe(1);
    expect(await t.prisma.channelReading.count()).toBe(2);
  });

  it("a history the provider cannot give is tried three times, an hour apart, then failed; the channel is still read afterwards", async () => {
    const a = await setUp();
    const down = jest.spyOn(simulator(), "accountDays").mockRejectedValue(new ProviderUnavailable(ProviderErrorCode.timeout));
    const connected = await connect(a, "instagram");
    for (const attempt of [1, 2]) {
      await sweep();
      await sweep();
      const waiting = await account(connected.id);
      expect(waiting).toMatchObject({ historyState: "waiting", historyAttempts: attempt });
      expect(waiting.historyRetryAt!.getTime()).toBe(t.clock.now().getTime() + 60 * MINUTE);
      expect((await sweep()).histories).toBe(0);
      t.clock.advance(60 * MINUTE);
    }
    await sweep();
    await sweep();
    expect(await account(connected.id)).toMatchObject({ historyState: "failed", historyAttempts: 3, historyRetryAt: null, historyEndedAt: t.clock.now() });

    // The same sweep went on to read the channel as it is. A read that fails is counted and tried again in 15 minutes; one that works clears the count.
    const failing = await account(connected.id);
    expect(failing.numbersFailures).toBe(1);
    expect(failing.numbersDueAt!.getTime()).toBe(t.clock.now().getTime() + 15 * MINUTE);
    down.mockRestore();
    t.clock.advance(15 * MINUTE);
    await sweep();
    expect(await account(connected.id)).toMatchObject({ historyState: "failed", numbersFailures: 0, numbersReadAt: t.clock.now() });
    expect(await t.prisma.channelPost.count()).toBeGreaterThan(0);
  });

  it("a fetch of past posts that never finishes is a failed try after 30 minutes", async () => {
    const a = await setUp();
    jest.spyOn(simulator(), "postsImport").mockResolvedValue("running");
    const connected = await connect(a, "instagram");
    await sweep();
    t.clock.advance(29 * MINUTE);
    await sweep();
    expect((await account(connected.id)).historyState).toBe("importing");
    t.clock.advance(MINUTE);
    await sweep();
    expect(await account(connected.id)).toMatchObject({ historyState: "waiting", historyAttempts: 1, historyImportRef: null });
  });

  it("an account whose sign-in the channel no longer takes is marked, and left alone", async () => {
    const a = await setUp();
    const connected = await ready(a, "instagram");
    jest.spyOn(simulator(), "accountDays").mockRejectedValue(new ProviderRejected(SocialErrorCode.reconnectNeeded));
    await t.prisma.socialAccount.update({ where: { id: connected.id }, data: { numbersDueAt: null } });
    await sweep();
    expect(await account(connected.id)).toMatchObject({ state: "reconnect_needed", numbersFailures: 0 });
    expect(await sweep()).toEqual({ histories: 0, reads: 0, audiences: 0 });
    // What was read stays.
    expect(await t.prisma.channelPost.count()).toBeGreaterThan(0);
  });

  it("nothing is read while publishing is off, or through another provider than the one in use", async () => {
    const a = await setUp();
    const connected = await connect(a, "instagram");
    await t.setFlag("social_publishing", false);
    expect(await sweep()).toEqual({ histories: 0, reads: 0, audiences: 0 });
    await t.setFlag("social_publishing", true);
    await t.prisma.socialAccount.update({ where: { id: connected.id }, data: { provider: "another" } });
    expect(await sweep()).toEqual({ histories: 0, reads: 0, audiences: 0 });
    expect(await account(connected.id)).toMatchObject({ historyState: "waiting" });
  });

  it("disconnecting a channel removes everything read of it, its copied pictures included; another channel's stays", async () => {
    const a = await setUp();
    await ready(a, "instagram");
    const other = await ready(a, "tiktok");
    const pictures = await t.prisma.workspaceFile.count({ where: { kind: "channel_picture" } });
    const kept = await t.prisma.channelPost.count({ where: { accountId: other.id, fileId: { not: null } } });
    expect(pictures).toBeGreaterThan(kept);

    await a.browser.delete(`${a.social}/instagram`).expect(204);
    for (const rows of [await t.prisma.channelPost.findMany(), await t.prisma.channelDay.findMany(), await t.prisma.channelReading.findMany(), await t.prisma.channelAudience.findMany()]) {
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.accountId === other.id)).toBe(true);
    }
    expect(await t.prisma.workspaceFile.count({ where: { kind: "channel_picture" } })).toBe(kept);
    // Every file left is a kept picture or its thumbnail, and each removed blob is queued for removal.
    expect(await t.prisma.workspaceFile.count()).toBe(kept * 2);
    expect(await t.prisma.storageDeletion.count()).toBe((pictures - kept) * 2);
  });

  it("connecting another account in a channel's place removes what was read of the one before, and starts its history over", async () => {
    const a = await setUp();
    const first = await ready(a, "facebook", "page-1");
    expect(await t.prisma.channelPost.count()).toBeGreaterThan(0);

    const second = await connect(a, "facebook", "page-2");
    expect(second.id).toBe(first.id);
    expect(second).toMatchObject({ historyState: "waiting", numbersReadAt: null, numbersDueAt: null, audienceState: null, audienceDueAt: null });
    expect(await t.prisma.channelPost.count()).toBe(0);
    expect(await t.prisma.channelDay.count()).toBe(0);
    expect(await t.prisma.channelAudience.count()).toBe(0);
    expect(await t.prisma.workspaceFile.count()).toBe(0);

  });

  it("rows by day and audience readings older than 24 months are deleted, readings after 8 days; a dry run only counts", async () => {
    const a = await setUp();
    const connected = await ready(a, "instagram");
    const post = await t.prisma.channelPost.findFirstOrThrow();
    const old = day(731);
    await t.prisma.channelDay.create({ data: { accountId: connected.id, workspaceId: a.workspaceId, channel: "instagram", day: old, reach: 5 } });
    await t.prisma.channelPostDay.create({ data: { channelPostId: post.id, day: old, reach: 5 } });
    await t.prisma.channelAudience.create({ data: { accountId: connected.id, readOn: old, kind: "age", segment: "18-24", share: 0.5 } });
    await t.prisma.channelReading.create({ data: { accountId: connected.id, at: new Date(t.clock.now().getTime() - 9 * DAY), reach: 5 } });
    const counts = async () => [await t.prisma.channelDay.count(), await t.prisma.channelPostDay.count(), await t.prisma.channelAudience.count(), await t.prisma.channelReading.count()];
    const before = await counts();

    const runner = t.app.get(RetentionRunner, { strict: false });
    const rules = ["social.channel_days", "social.channel_post_days", "social.channel_audience", "social.channel_readings"].map((id) => socialRules.find((rule) => rule.id === id)!);
    for (const rule of rules) expect(await runner.run(rule, { mode: "dry" })).toMatchObject({ status: "ok", rowsDeleted: 1 });
    expect(await counts()).toEqual(before);
    for (const rule of rules) expect(await runner.run(rule, { mode: "live" })).toMatchObject({ status: "ok", rowsDeleted: 1 });
    expect(await counts()).toEqual(before.map((count) => count - 1));
  });
});
