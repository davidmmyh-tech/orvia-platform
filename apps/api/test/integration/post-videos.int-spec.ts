import sharp from "sharp";
import { SIMULATED_SOCIAL_MARKERS, type SimulatedSocialProvider } from "@/infra/providers/social/adapters/simulated-social.adapter";
import { SOCIAL_PROVIDER, type SocialChannel } from "@/infra/providers/social/social.port";
import type { SimulatedStorage } from "@/infra/providers/storage/adapters/simulated-storage.adapter";
import { FILE_STORAGE } from "@/infra/providers/storage/file-storage.port";
import { Files } from "@/modules/core/files/files.module";
import { PostPublisher } from "@/modules/core/social/social.module";
import { Posts } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const MINUTE = 60_000;
/** Bytes that start as an MP4 does, then 4,000 bytes that count up. Nothing here plays a video. */
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom", "latin1"), Buffer.from(Array.from({ length: 4000 }, (_, at) => at % 251))]);
/** Four posts: two on video-first channels, then Facebook and LinkedIn. */
const DRAFT = ["instagram", "tiktok", "facebook", "linkedin"].map((channel, index) => `### Post: ${channel} | day ${String(index + 1)} | 10:00\n**Caption:** Gift sets are back, post ${String(index + 1)}.`).join("\n\n");

interface Listed {
  id: string;
  channel: SocialChannel | null;
  fileId: string | null;
  video: { fileId: string; width: number; height: number; durationMs: number } | null;
  videoAvailable: boolean;
  publish: { state: string; reason: string | null };
}

/** docs/features/videos.md, In a post; docs/features/posts-and-calendar.md, A post's video */
describe("A post's video (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["agents", "social_publishing"]) await t.setFlag(flag, true);
    simulator().published.length = 0;
  });

  afterAll(() => t.app.close());

  const simulator = () => t.app.get<SimulatedSocialProvider>(SOCIAL_PROVIDER, { strict: false });
  const publisher = () => t.app.get(PostPublisher, { strict: false });
  const posts = () => t.app.get(Posts, { strict: false });
  const files = () => t.app.get(Files, { strict: false });

  async function setUp(email = "owner-1@example.test") {
    const a = await fx.account(email);
    const workspaceId = a.workspaces[0]!.id;
    return { ...a, workspaceId, social: `/v1/workspaces/${workspaceId}/social/accounts`, posts: `/v1/workspaces/${workspaceId}/posts` };
  }
  type SetUp = Awaited<ReturnType<typeof setUp>>;

  const png = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#3355ff" } }).png().toBuffer();
  const picture = async (a: SetUp, width = 1024, height = 1024) => (await files().storeMade({ workspaceId: a.workspaceId, userId: a.owner.id, bytes: await png(width, height), type: "image/png" })).id;
  const video = async (a: SetUp, width = 720, height = 1280, durationMs = 10_000) => (await files().storeMade({ workspaceId: a.workspaceId, userId: a.owner.id, bytes: MP4, type: "video/mp4", poster: await png(width, height), width, height, durationMs })).id;

  interface Line {
    role: "social" | "designer" | "video";
    /** The line it waits for, from 1. */
    waitsFor?: number;
    text?: string;
    fileId?: string;
    pictures?: Array<{ fileId: string; forPosts: number[] }>;
  }

  /** A campaign whose plan is approved and whose tasks all ended approved, each with its last draft. Its posts are not stored yet. */
  async function campaign(a: SetUp, lines: Line[]) {
    const now = t.clock.now();
    const { workspaceId } = a;
    const made = await t.prisma.campaign.create({ data: { workspaceId, goal: "Sell the winter gift sets", title: "Sell the winter gift sets", createdAt: now, updatedAt: now } });
    const plan = await t.prisma.campaignPlan.create({ data: { campaignId: made.id, workspaceId, status: "approved", lines: [], createdAt: now, approvedAt: now } });
    const ids: string[] = [];
    for (const [position, line] of lines.entries()) ids.push(await task(a, { campaignId: made.id, planId: plan.id }, line, position, ids));
    return { campaignId: made.id, planId: plan.id, ids };
  }

  async function task(a: SetUp, of: { campaignId: string; planId: string }, line: Line, position: number, ids: string[]) {
    const now = t.clock.now();
    const { workspaceId } = a;
    const row = await t.prisma.campaignTask.create({
      data: { ...of, workspaceId, role: line.role, make: line.role === "video" ? "video" : null, what: "Test work", productIds: [], waitsForId: line.waitsFor ? ids[line.waitsFor - 1]! : null, position, status: "approved", createdAt: now, updatedAt: now },
    });
    const draft = await t.prisma.taskDraft.create({ data: { taskId: row.id, workspaceId, version: 1, text: line.text ?? "", fileId: line.fileId ?? line.pictures?.[0]?.fileId ?? null, createdAt: now } });
    for (const [at, each] of (line.pictures ?? []).entries()) await t.prisma.taskDraftPicture.create({ data: { draftId: draft.id, workspaceId, position: at, format: "square", forPosts: each.forPosts, prompt: "Test picture", fileId: each.fileId, createdAt: now } });
    return row.id;
  }

  const listed = async (a: SetUp): Promise<Listed[]> => {
    const now = t.clock.now().getTime();
    const from = new Date(now - 20 * 24 * 60 * MINUTE).toISOString();
    const to = new Date(now + 20 * 24 * 60 * MINUTE).toISOString();
    return (await a.browser.get(`${a.posts}?from=${from}&to=${to}`).expect(200)).body.data.posts as Listed[];
  };
  const byChannel = async (a: SetUp) => new Map((await listed(a)).map((post) => [post.channel, post]));
  const stored = (id: string) => t.prisma.post.findUniqueOrThrow({ where: { id } });
  const change = (post: { channel: SocialChannel | null }, more: object = {}) => ({ channel: post.channel, caption: "Gift sets are back", callToAction: null, hashtags: [], scheduledAt: new Date(t.clock.now().getTime() + 60 * MINUTE).toISOString(), ...more });

  async function connect(a: SetUp, channel: SocialChannel, optionId?: string) {
    await a.browser.post(`${a.social}/${channel}/connect`).expect(200);
    await a.browser.get(`${a.social}/${channel}/connection`).expect(200);
    if (optionId) await a.browser.post(`${a.social}/${channel}/connection/choose`, { optionId }).expect(200);
    if (channel === "tiktok") await a.browser.put(`${a.social}/tiktok/choices`, { audience: "SELF_ONLY", allowComments: false, agreed: true }).expect(200);
  }

  let position = 0;
  /** A post of a campaign with no tasks, due `minutes` from now (negative: already due). */
  async function post(a: SetUp, input: { channel: SocialChannel; fileId?: string; videoFileId?: string; caption?: string; minutes?: number }) {
    const now = t.clock.now();
    const made = await t.prisma.campaign.create({ data: { workspaceId: a.workspaceId, goal: "Test goal", title: "Test campaign", createdAt: now, updatedAt: now } });
    const row = await t.prisma.post.create({
      data: { workspaceId: a.workspaceId, campaignId: made.id, position: position++, channel: input.channel, caption: input.caption ?? "Gift sets are back", hashtags: [], fileId: input.fileId ?? null, videoFileId: input.videoFileId ?? null, scheduledAt: new Date(now.getTime() + (input.minutes ?? -1) * MINUTE), createdAt: now, updatedAt: now },
    });
    return row.id;
  }

  describe("which posts carry it", () => {
    it("a campaign's video goes on every post of Instagram and TikTok, and elsewhere only on a post with no picture; it is kept", async () => {
      const a = await setUp();
      const [first, second, third, clip] = [await picture(a), await picture(a), await picture(a), await video(a)];
      expect((await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: clip } })).expiresAt).not.toBeNull();
      // Posts, then their pictures (none for the fourth), then the video of those pictures.
      const made = await campaign(a, [
        { role: "social", text: DRAFT },
        { role: "designer", waitsFor: 1, pictures: [{ fileId: first, forPosts: [1] }, { fileId: second, forPosts: [2] }, { fileId: third, forPosts: [3] }] },
        { role: "video", waitsFor: 2, fileId: clip },
      ]);
      expect(await posts().storeForCampaign(a.workspaceId, made.campaignId)).toBe(4);

      const shown = await byChannel(a);
      const facts = { fileId: clip, width: 720, height: 1280, durationMs: 10_000 };
      expect([...shown.values()].map((each) => [each.channel, each.fileId, each.video, each.videoAvailable])).toEqual([
        ["instagram", first, facts, true],
        ["tiktok", second, facts, true],
        ["facebook", third, null, true],
        ["linkedin", null, facts, true],
      ]);
      const kept = await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: clip }, select: { expiresAt: true, variants: { select: { expiresAt: true } } } });
      expect(kept).toEqual({ expiresAt: null, variants: [{ expiresAt: null }] });
    });

    it("a campaign with no video, one whose video was not approved, and one whose video file is no video carry none", async () => {
      const a = await setUp();
      const plain = await campaign(a, [{ role: "social", text: DRAFT }]);
      const open = await campaign(a, [{ role: "social", text: DRAFT }, { role: "video", fileId: await video(a) }]);
      const wrong = await campaign(a, [{ role: "social", text: DRAFT }, { role: "video", fileId: await picture(a) }]);
      // A cancelled task stands in nobody's way, and its video is no video of the campaign.
      await t.prisma.campaignTask.update({ where: { id: open.ids[1]! }, data: { status: "cancelled" } });
      for (const each of [plain, open, wrong]) expect(await posts().storeForCampaign(a.workspaceId, each.campaignId)).toBe(4);
      expect((await listed(a)).map((each) => [each.video, each.videoAvailable])).toEqual(Array.from({ length: 12 }, () => [null, false]));
    });

    it("a video approved after the posts were stored is put on them then; a post that went out is never changed", async () => {
      const a = await setUp();
      const made = await campaign(a, [{ role: "social", text: DRAFT }]);
      await posts().storeForCampaign(a.workspaceId, made.campaignId);
      const before = await byChannel(a);
      expect([...before.values()].map((each) => each.videoAvailable)).toEqual([false, false, false, false]);
      await t.prisma.post.update({ where: { id: before.get("tiktok")!.id }, data: { publishState: "published", publishedAt: t.clock.now() } });
      await t.prisma.post.update({ where: { id: before.get("facebook")!.id }, data: { fileId: await picture(a) } });

      const clip = await video(a);
      await task(a, { campaignId: made.campaignId, planId: made.planId }, { role: "video", fileId: clip }, 1, made.ids);
      expect(await posts().attachVideo(a.workspaceId, made.campaignId, clip)).toBe(2);
      const after = await byChannel(a);
      expect([...after.values()].map((each) => [each.channel, each.video?.fileId ?? null])).toEqual([["instagram", clip], ["tiktok", null], ["facebook", null], ["linkedin", clip]]);
      expect((await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: clip } })).expiresAt).toBeNull();
      // Nothing left to put it on, and a file that is not the campaign's video goes on nothing.
      expect(await posts().attachVideo(a.workspaceId, made.campaignId, clip)).toBe(0);
      expect(await posts().attachVideo(a.workspaceId, made.campaignId, await video(a))).toBe(0);
    });

    it("approving a campaign's video after its posts were stored puts it on them, through the approval itself", async () => {
      const a = await setUp();
      const made = await campaign(a, [{ role: "social", text: DRAFT }]);
      await posts().storeForCampaign(a.workspaceId, made.campaignId);
      const before = await byChannel(a);
      await t.prisma.post.update({ where: { id: before.get("tiktok")!.id }, data: { publishState: "published", publishedAt: t.clock.now() } });
      await t.prisma.post.update({ where: { id: before.get("facebook")!.id }, data: { fileId: await picture(a) } });

      // The Videographer's draft waits for a person: nothing is on the posts yet.
      const clip = await video(a);
      const videoTask = await task(a, { campaignId: made.campaignId, planId: made.planId }, { role: "video", fileId: clip }, 1, made.ids);
      await t.prisma.campaignTask.update({ where: { id: videoTask }, data: { status: "in_review" } });
      expect([...(await byChannel(a)).values()].map((each) => each.video)).toEqual([null, null, null, null]);

      const approved = (await a.browser.post(`/v1/workspaces/${a.workspaceId}/team/tasks/${videoTask}/approve`, {}).expect(200)).body.data;
      expect(approved).toMatchObject({ status: "approved", draft: { fileId: clip } });
      const after = await byChannel(a);
      expect([...after.values()].map((each) => [each.channel, each.video?.fileId ?? null])).toEqual([["instagram", clip], ["tiktok", null], ["facebook", null], ["linkedin", clip]]);
      expect((await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: clip } })).expiresAt).toBeNull();
    });
  });

  describe("on the calendar", () => {
    it("a person takes the video off a post and puts it back; saving without saying leaves it; a campaign with none has none to put on", async () => {
      const a = await setUp();
      const clip = await video(a);
      const made = await campaign(a, [{ role: "social", text: DRAFT }, { role: "video", waitsFor: 1, fileId: clip }]);
      await posts().storeForCampaign(a.workspaceId, made.campaignId);
      const instagram = (await byChannel(a)).get("instagram")!;
      const path = `${a.posts}/${instagram.id}`;

      const off = (await a.browser.put(path, change(instagram, { video: false })).expect(200)).body.data as Listed;
      expect([off.video, off.videoAvailable]).toEqual([null, true]);
      expect((await a.browser.put(path, change(instagram)).expect(200)).body.data.video).toBeNull();
      const on = (await a.browser.put(path, change(instagram, { video: true })).expect(200)).body.data as Listed;
      expect(on.video).toEqual({ fileId: clip, width: 720, height: 1280, durationMs: 10_000 });
      expect((await a.browser.put(path, change(instagram)).expect(200)).body.data.video.fileId).toBe(clip);
      expect((await a.browser.put(path, change(instagram, { video: "yes" })).expect(400)).body.details).toEqual([{ field: "video", rule: "isBoolean" }]);

      const bare = await post(a, { channel: "instagram", minutes: 60 });
      const refused = (await a.browser.put(`${a.posts}/${bare}`, change({ channel: "instagram" }, { video: true })).expect(400)).body;
      expect([refused.errorCode, refused.details]).toEqual(["validation_failed", [{ field: "video", rule: "exists" }]]);
    });

    it("is for the workspace's people only, closed with the flag, and a post that went out keeps what it went out with", async () => {
      const a = await setUp();
      const clip = await video(a);
      const made = await campaign(a, [{ role: "social", text: DRAFT }, { role: "video", waitsFor: 1, fileId: clip }]);
      await posts().storeForCampaign(a.workspaceId, made.campaignId);
      const shown = await byChannel(a);
      const instagram = shown.get("instagram")!;
      const path = `${a.posts}/${instagram.id}`;

      const member = await fx.member(a.accountId, [a.workspaceId]);
      expect((await member.browser.put(path, change(instagram, { video: false })).expect(200)).body.data.video).toBeNull();
      const other = await setUp("owner-2@example.test");
      await other.browser.put(path, change(instagram, { video: true })).expect(404);
      await other.browser.put(`${other.posts}/${instagram.id}`, change(instagram, { video: true })).expect(404);
      expect((await stored(instagram.id)).videoFileId).toBeNull();

      const tiktok = shown.get("tiktok")!;
      await t.prisma.post.update({ where: { id: tiktok.id }, data: { publishState: "published", publishedAt: t.clock.now() } });
      expect((await a.browser.put(`${a.posts}/${tiktok.id}`, change(tiktok, { video: false })).expect(409)).body.errorCode).toBe("post_published");
      expect((await stored(tiktok.id)).videoFileId).toBe(clip);

      await t.setFlag("agents", false);
      expect((await a.browser.put(path, change(instagram, { video: true })).expect(403)).body.errorCode).toBe("team_closed");
    });

    it("says beforehand what stands in a video's way on its channel, and nothing once the video is off", async () => {
      const a = await setUp();
      await connect(a, "instagram");
      await connect(a, "linkedin", "member");
      const [long, heavy, narrow, fine] = [await video(a), await video(a), await video(a, 500, 1280), await video(a)];
      await t.prisma.workspaceFile.update({ where: { id: long }, data: { durationMs: 16 * 60_000 } });
      await t.prisma.workspaceFile.update({ where: { id: heavy }, data: { sizeBytes: 301 * 1024 * 1024 } });
      const ids = {
        long: await post(a, { channel: "instagram", minutes: 60, videoFileId: long }),
        heavy: await post(a, { channel: "instagram", minutes: 60, videoFileId: heavy }),
        narrow: await post(a, { channel: "linkedin", minutes: 60, videoFileId: narrow }),
        // A video stands in a picture's place on Instagram, and a tall picture is a fine cover.
        alone: await post(a, { channel: "instagram", minutes: 60, videoFileId: fine }),
        covered: await post(a, { channel: "instagram", minutes: 60, videoFileId: fine, fileId: await picture(a, 576, 1024) }),
      };
      const reasons = async () => {
        const shown = new Map((await listed(a)).map((each) => [each.id, each.publish.reason]));
        return Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, shown.get(id)]));
      };
      expect(await reasons()).toEqual({ long: "video_too_long", heavy: "video_too_large", narrow: "video_shape", alone: null, covered: null });

      for (const [name, channel] of [["narrow", "linkedin"], ["covered", "instagram"]] as const) await a.browser.put(`${a.posts}/${ids[name]}`, change({ channel }, { video: false })).expect(200);
      expect(await reasons()).toMatchObject({ narrow: null, covered: "picture_shape" });

      // A blocked video is not sent, and the post says why.
      t.clock.advance(61 * MINUTE);
      await publisher().sweep();
      expect(await stored(ids.long)).toMatchObject({ publishState: "failed", publishReason: "video_too_long" });
      expect(await stored(ids.heavy)).toMatchObject({ publishState: "failed", publishReason: "video_too_large" });
      expect(simulator().published.map((sent) => sent.reference).sort()).toEqual([ids.alone, ids.narrow].sort());
    });
  });

  describe("going out", () => {
    it("a post with a video goes out as a video, read from storage to its end, with its picture as the cover where the channel shows one", async () => {
      const a = await setUp();
      await connect(a, "instagram");
      await connect(a, "tiktok");
      await connect(a, "facebook", "page-1");
      const clip = await video(a);
      const cover = await picture(a);
      const ids = { instagram: await post(a, { channel: "instagram", fileId: cover, videoFileId: clip }), tiktok: await post(a, { channel: "tiktok", fileId: cover, videoFileId: clip }), facebook: await post(a, { channel: "facebook", videoFileId: clip }) };

      expect((await publisher().sweep()).sent).toBe(3);
      for (const id of Object.values(ids)) expect((await stored(id)).publishState).toBe("published");
      const sent = new Map(simulator().published.map((each) => [each.channel, each]));
      for (const channel of ["instagram", "tiktok", "facebook"] as const) {
        expect(sent.get(channel)).toMatchObject({ reference: ids[channel], videoBytes: MP4.length, video: { sizeBytes: MP4.length, mimeType: "video/mp4", durationMs: 10_000, width: 720, height: 1280, generated: true } });
      }
      expect(sent.get("instagram")!.picture?.mimeType).toBe("image/png");
      expect(sent.get("instagram")!.picture?.generated).toBe(true);
      // TikTok puts a cover into the video itself, so none is sent; Facebook's post had no picture.
      expect([sent.get("tiktok")!.picture, sent.get("facebook")!.picture]).toEqual([null, null]);
      expect(sent.get("tiktok")!.tiktok).toEqual({ audience: "SELF_ONLY", allowComments: false });
    });

    it("a video the channel does not take fails the post with the reason; with the video off, it is sent again with its picture", async () => {
      const a = await setUp();
      await connect(a, "instagram");
      const id = await post(a, { channel: "instagram", fileId: await picture(a), videoFileId: await video(a), caption: `Gift sets are back ${SIMULATED_SOCIAL_MARKERS.noVideo}` });
      await publisher().sweep();
      expect(await stored(id)).toMatchObject({ publishState: "failed", publishReason: "video_not_taken" });
      expect(simulator().published).toHaveLength(0);
      const shown = (await listed(a)).find((each) => each.id === id)!;
      expect([shown.publish, shown.video?.width]).toEqual([expect.objectContaining({ state: "failed", reason: "video_not_taken" }), 720]);

      // Its time has passed, so saving leaves it failed; the person then sends it now.
      await a.browser.put(`${a.posts}/${id}`, { channel: "instagram", caption: `Gift sets are back ${SIMULATED_SOCIAL_MARKERS.noVideo}`, callToAction: null, hashtags: [], scheduledAt: new Date(t.clock.now().getTime() - MINUTE).toISOString(), video: false }).expect(200);
      expect((await a.browser.post(`${a.posts}/${id}/publish`).expect(200)).body.data.publish.state).toBe("published");
      expect(simulator().published).toHaveLength(1);
      expect(simulator().published[0]).toMatchObject({ video: null, videoBytes: null, idempotencyKey: `${id}:1` });
      expect(simulator().published[0]!.picture).not.toBeNull();
    });

    it("a video whose bytes are gone falls back to the picture; with no picture, the post fails as any post without one", async () => {
      const a = await setUp();
      await connect(a, "instagram");
      const clip = await video(a);
      const withPicture = await post(a, { channel: "instagram", fileId: await picture(a), videoFileId: clip });
      const alone = await post(a, { channel: "instagram", videoFileId: clip });
      const { storageKey } = await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: clip } });
      expect(t.app.get<SimulatedStorage>(FILE_STORAGE).blobs.delete(storageKey)).toBe(true);

      await publisher().sweep();
      expect((await stored(withPicture)).publishState).toBe("published");
      expect(simulator().published).toHaveLength(1);
      expect(simulator().published[0]).toMatchObject({ reference: withPicture, video: null, videoBytes: null });
      expect(simulator().published[0]!.picture).not.toBeNull();
      expect(await stored(alone)).toMatchObject({ publishState: "failed", publishReason: "picture_needed" });
    });

    it("a video deleted from the files leaves its posts without one, and they go out with their picture", async () => {
      const a = await setUp();
      await connect(a, "instagram");
      const clip = await video(a);
      const id = await post(a, { channel: "instagram", fileId: await picture(a), videoFileId: clip });
      await t.prisma.workspaceFile.delete({ where: { id: clip } });
      expect((await listed(a)).find((each) => each.id === id)!.video).toBeNull();
      await publisher().sweep();
      expect((await stored(id)).publishState).toBe("published");
      expect(simulator().published[0]).toMatchObject({ reference: id, video: null });
    });
  });
});
