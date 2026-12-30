import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import sharp from "sharp";
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL, type TextRequest } from "@/infra/providers/ai/text-model.port";
import { SIMULATED_MEDIA_COST, SIMULATED_MEDIA_MODELS, type SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { PICTURE_WORDS_RULE } from "@/modules/core/ai/ai.module";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { VIDEO_SHOTS, CAMPAIGN_STYLES, styledMovement, Plans, RUN_TASKS_QUEUE, TaskRunner, CLIP_RULES, VIDEO_RULES } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { noSoundModels, prepareWorkspace, startCampaign } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** One credit covers $0.0001: a 5 second clip at 720p is 2,000 credits, joining clips 20, a simulated picture 100. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const CLIP_CREDITS = (SIMULATED_MEDIA_COST.videoSecond * 5) / SETTINGS.creditMicroUsd;
const JOIN_CREDITS = SIMULATED_MEDIA_COST.join / SETTINGS.creditMicroUsd;
const STILL_CREDITS = SIMULATED_MEDIA_COST.image / SETTINGS.creditMicroUsd;
/** What a video model is sent for a clip: its line, then the rules of every video. */
const clip = (line: string) => `${line}\n${CLIP_RULES}`;
/**
 * A storyboard asked the short way these tests say it: `fileIds` as pictures, a clip each in their
 * order; or with `from: "product"` as photos of one product, shown in `scenes` settings (one when
 * left out), each following `sceneFileId` when given. The note is the whole video's.
 */
const board = ({ from, fileIds = [], scenes = 1, sceneFileId, ...rest }: { from?: string; fileIds?: unknown[]; note?: string; shape?: string; loop?: boolean; scenes?: number; sceneFileId?: string }) => ({
  ...rest,
  scenes: from === "product" ? Array.from({ length: scenes }, () => ({ kind: "product", photos: fileIds, ...(sceneFileId ? { example: sceneFileId } : {}) })) : fileIds.map((fileId) => ({ kind: "picture", fileId })),
});
const LINES = "A note for you: two calm clips.\n\n### Clip 1\nSteam rises from the cup. The camera pushes in slowly.\n\n### Clip 2\nLight passes over the counter. A still camera.";

/** docs/features/videos.md */
/** A video with no end card, as the reader answers it (videos.md, What goes on a video). */
const NO_END = { on: false, items: [], productId: null, discountId: null, text: "", language: null };

describe("The Videographer (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["ai_chat", "agents", "ai_media", "ai_video", "brand_assets"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
    media().requests.length = 0;
    media().factsNow.clear();
    // What a video's sound adds is video-sound.int-spec.ts's: here no model for it can be used, so videos are silent.
    noSoundModels(t);
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  const runner = () => t.app.get(TaskRunner, { strict: false });
  const media = () => t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
  const text = () => t.app.get<SimulatedTextModel>(TEXT_MODEL);
  const queue = () => t.app.get<Queue>(getQueueToken(RUN_TASKS_QUEUE), { strict: false });
  /** The next writing of whoever is asked: the simulated model otherwise repeats what it was asked. Answers what it was sent. */
  const writes = (writing: string) => {
    const sent: Array<Omit<TextRequest, "signal">> = [];
    jest.spyOn(text(), "stream").mockImplementationOnce(async function* (request) {
      sent.push(request);
      yield { type: "start", taskId: "task-1" };
      yield { type: "text", text: writing };
      yield { type: "done", finish: "stop", usage: { inputTokens: 10, outputTokens: 10, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null } };
    });
    return sent;
  };
  const png = (r: number) => sharp({ create: { width: 800, height: 600, channels: 3, background: { r, g: 60, b: 20 } } }).png().toBuffer();

  /** A prepared workspace with credits and `pictures` photos in its files. */
  async function setUp(pictures = 2, email = "owner-1@example.test") {
    const a = await fx.account(email);
    const credits = 50_000;
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const fileIds: string[] = [];
    for (let i = 0; i < pictures; i++) fileIds.push((await a.browser.upload(`/v1/workspaces/${workspaceId}/files`, { kind: "photo" }, { bytes: await png(40 * i + 10), name: `cup-${String(i + 1)}.png`, type: "image/png" }).expect(201)).body.data.id);
    const team = `/v1/workspaces/${workspaceId}/team`;
    return { ...a, workspaceId, fileIds, team, work: `${team}/video-work`, task: (id: string) => `${team}/tasks/${id}` };
  }
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;
  const file = (id: string) => t.prisma.workspaceFile.findUniqueOrThrow({ where: { id } });
  const task = async (a: { browser: Browser; task: (id: string) => string }, id: string) => (await a.browser.get(a.task(id)).expect(200)).body.data;

  it("is on the team, asked directly and given tasks by a plan, never approved by itself; and says what a video can be asked with", async () => {
    const a = await setUp(0);
    const roles = (await a.browser.get(a.team).expect(200)).body.data.roles as Array<{ id: string; abilities: string[]; autoApprove: boolean | null }>;
    expect(roles.map((role) => role.id)).toEqual(["social", "designer", "video", "product", "store", "web"]);
    expect(roles.find((role) => role.id === "video")).toMatchObject({ abilities: ["direct_work", "plan_tasks"], autoApprove: null });
    expect((await a.browser.put(`${a.team}/roles/video/auto-approve`, { on: true })).status).toBe(404);
    expect((await a.browser.get(`${a.work}/options`).expect(200)).body.data).toEqual({
      available: true,
      picturesMax: 6,
      secondsPerPicture: 5,
      shapes: [
        { id: "tall", width: 720, height: 1280 },
        { id: "square", width: 960, height: 960 },
        { id: "wide", width: 1280, height: 720 },
      ],
      // A product scene: as many photos as the image model in use takes, one to three scenes.
      product: { available: true, maxPhotos: 4, recommendedPhotos: 4, scenesDefault: 1, scenesMax: 3, secondsPerScene: 5 },
      // Its sound: nothing can be made while no model for it can be used (video-sound.int-spec.ts).
      sound: { music: { available: false, moodMax: 120 }, voice: { available: false, languages: [], languageDefault: "ar", voices: [], charsPerSecond: 13, scriptMax: 585 } },
    });
  });

  it("makes one video from the pictures, a clip for each in their order; approving keeps it in the workspace's files", async () => {
    const a = await setUp(2);
    const asked = (await a.browser.post(a.work, board({ fileIds: a.fileIds, note: "  Slow and calm  ", shape: "wide" })).expect(201)).body.data;
    expect(asked).toMatchObject({ role: "video", make: "video", shape: "wide", faceFileIds: [], campaignId: null, sourceFileIds: a.fileIds, status: "queued", what: "Slow and calm", draft: null, direction: null });
    // The storyboard asked is the task's brief: what a draft in review says it was made to. Its note is the task's text.
    expect(asked.brief).toEqual({ video: { shape: "wide", loop: false, note: "", scenes: a.fileIds.map((fileId) => ({ kind: "picture", fileId, picture: null, line: "" })), sound: { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: true, end: NO_END } } });
    expect((await queue().getJobs(["waiting"])).map((job) => job.data.workspaceId)).toEqual([a.workspaceId]);
    const before = await balance(a.accountId);

    const sent = writes(LINES);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    // The Videographer was shown both pictures, cut to the video's shape, and told what it is making.
    expect(sent).toHaveLength(1);
    expect(sent[0]!.images).toHaveLength(2);
    expect(sent[0]!.turns[0]!.content).toContain("You are the Videographer");
    // The rules of every video are in what the role is told, and in what each clip is asked with.
    expect(sent[0]!.turns[0]!.content).toContain(VIDEO_RULES);
    expect(sent[0]!.turns[1]!.content).toContain("[The pictures]\nThe video is made of 2 pictures");
    expect(sent[0]!.turns[1]!.content).toContain("wide (16:9)");
    expect(sent[0]!.turns[1]!.content).toContain("[Your task]\nSlow and calm");

    const made = await task(a, asked.taskId);
    expect(made).toMatchObject({ status: "in_review", error: null, draft: { version: 1, preview: false, pictures: [], pageId: null, text: "### Clip 1\nSteam rises from the cup. The camera pushes in slowly.\n\n### Clip 2\nLight passes over the counter. A still camera." } });
    // A clip per picture, each from its own line, five seconds at the video's size; the join is the third call recorded below.
    expect(media().requests).toEqual([
      expect.objectContaining({ kind: "video", inputs: 1, prompt: clip("Steam rises from the cup. The camera pushes in slowly."), seconds: 5, resolution: "720p" }),
      expect.objectContaining({ kind: "video", inputs: 1, prompt: clip("Light passes over the counter. A still camera."), seconds: 5, resolution: "720p" }),
    ]);
    const video = await file(made.draft.fileId);
    expect(video).toMatchObject({ kind: "generated_video", mimeType: "video/mp4", width: 1280, height: 720, durationMs: 10_000, workspaceId: a.workspaceId });
    expect(video.expiresAt).not.toBeNull();
    // The text and the video are one task's cost, recorded for the role.
    const calls = await t.prisma.aiCall.findMany({ select: { action: true, role: true, kind: true, status: true } });
    expect(calls.filter((call) => call.action === "team.video")).toHaveLength(3);
    expect(calls.filter((call) => call.action === "team.task")).toHaveLength(1);
    expect(calls.every((call) => call.role === "video" && call.status === "complete")).toBe(true);
    const spent = before - (await balance(a.accountId));
    expect(spent).toBeGreaterThanOrEqual(2 * CLIP_CREDITS + JOIN_CREDITS);
    // What the draft cost is said with it, once made: the text and the video together, as charged.
    expect(made.draft.credits).toBe(spent);
    expect((await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: asked.taskId } })).credits).toBe(spent);
    expect((await a.browser.get(`${a.team}/roles/video/outputs?status=in_review`).expect(200)).body.data.outputs.map((each: { taskId: string }) => each.taskId)).toEqual([asked.taskId]);
    expect((await a.browser.get(a.team).expect(200)).body.data.roles.find((role: { id: string }) => role.id === "video").tasks).toMatchObject({ inReview: 1 });

    // A member reviews but does not save files: keeping is for those who manage them.
    const member = await fx.member(a.accountId, [a.workspaceId]);
    expect((await member.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(403)).body.errorCode).toBe("forbidden");
    // Another preview is a 3D model's alone.
    expect((await a.browser.post(`${a.task(asked.taskId)}/again`, {}).expect(409)).body.errorCode).toBe("task_not_in_review");
    const kept = (await a.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(200)).body.data;
    expect(kept).toMatchObject({ status: "approved", draft: { fileId: video.id } });
    expect((await file(video.id)).expiresAt).toBeNull();
    expect((await a.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(409)).body.errorCode).toBe("task_not_in_review");
  });

  it("a video asked with no note and no shape is tall, and every picture gets a line even when the Videographer wrote none for it", async () => {
    const a = await setUp(3);
    const asked = (await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201)).body.data;
    expect(asked).toMatchObject({ shape: "tall", what: "" });
    const sent = writes("### Clip 1\nSteam rises.");
    await runner().runWorkspace(a.workspaceId);
    expect(sent[0]!.turns[1]!.content).toContain("[Your task]\nOne video from the pictures.");
    const made = await task(a, asked.taskId);
    expect(made.status).toBe("in_review");
    expect(media().requests.filter((request) => request.prompt !== null).map((request) => request.prompt)).toEqual([clip("Steam rises."), expect.stringContaining("keeps the whole subject inside the frame"), expect.stringContaining("keeps the whole subject inside the frame")]);
    expect(await file(made.draft.fileId)).toMatchObject({ width: 720, height: 1280, durationMs: 15_000 });
  });

  it("changes asked for make the whole video again, from the last lines and the note, charged again", async () => {
    const a = await setUp(2);
    const asked = (await a.browser.post(a.work, board({ fileIds: a.fileIds, note: "Slow and calm" })).expect(201)).body.data;
    writes(LINES);
    await runner().runWorkspace(a.workspaceId);
    const first = await task(a, asked.taskId);
    const before = await balance(a.accountId);

    expect((await a.browser.post(`${a.task(asked.taskId)}/changes`, { note: "End on the cup" }).expect(200)).body.data).toMatchObject({ status: "changes_requested", changeNote: "End on the cup" });
    const sent = writes("### Clip 1\nThe camera pulls back.\n\n### Clip 2\nThe camera settles on the cup.");
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    expect(sent[0]!.turns[1]!.content).toContain("[Your last draft]\n### Clip 1\nSteam rises from the cup.");
    expect(sent[0]!.turns[1]!.content).toContain("[Changes asked for: write the whole draft again with them]\nEnd on the cup");
    const second = await task(a, asked.taskId);
    expect(second).toMatchObject({ status: "in_review", changeNote: null, draft: { version: 2, text: "### Clip 1\nThe camera pulls back.\n\n### Clip 2\nThe camera settles on the cup." } });
    expect(second.draft.fileId).not.toBe(first.draft.fileId);
    expect(before - (await balance(a.accountId))).toBeGreaterThanOrEqual(2 * CLIP_CREDITS + JOIN_CREDITS);

    // Dropped: the task is cancelled, and the video is left to be deleted on its day.
    expect((await a.browser.post(`${a.task(asked.taskId)}/discard`, {}).expect(200)).body.data.status).toBe("cancelled");
    expect((await file(second.draft.fileId)).expiresAt).not.toBeNull();
  });

  it("refuses an ask with no picture, too many, a file that is not a picture, a shape that is no video's, and another workspace's file", async () => {
    const a = await setUp(1);
    const refused = async (body: object) => (await a.browser.post(a.work, board(body)).expect(400)).body;
    // A video is never made from words alone: a storyboard has a scene, and a picture scene its picture.
    expect((await refused({ note: "A reel" })).details).toEqual([{ field: "scenes", rule: "arrayMinSize" }]);
    expect((await a.browser.post(a.work, { note: "A reel" }).expect(400)).body.details).toEqual(expect.arrayContaining([expect.objectContaining({ field: "scenes" })]));
    expect((await a.browser.post(a.work, { scenes: [{ kind: "picture", line: "The steam rises" }] }).expect(400)).body.details).toEqual([{ field: "scenes.0.fileId", rule: "isNotEmpty" }]);
    // The n-th picture of a Designer's task is a plan's alone.
    expect((await a.browser.post(a.work, { scenes: [{ kind: "picture", picture: 1 }] }).expect(400)).body.details).toEqual([{ field: "scenes.0.fileId", rule: "isNotEmpty" }]);
    expect((await a.browser.post(a.work, { scenes: [{ kind: "sound" }] }).expect(400)).body).toMatchObject({ errorCode: "validation_failed" });
    // Six pictures at most, each a clip.
    expect((await refused({ fileIds: Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000000${String(i)}`) })).details).toEqual([{ field: "scenes", rule: "arrayMaxSize" }]);
    expect(await refused({ fileIds: a.fileIds, shape: "portrait" })).toMatchObject({ errorCode: "validation_failed", details: [expect.objectContaining({ field: "shape" })] });
    expect(await refused({ fileIds: a.fileIds, note: "x".repeat(301) })).toMatchObject({ errorCode: "validation_failed", details: [expect.objectContaining({ field: "note" })] });

    // A video the team made is a file of the workspace, and not a picture.
    const made = (await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201)).body.data;
    await runner().runWorkspace(a.workspaceId);
    const videoId = (await task(a, made.taskId)).draft.fileId as string;
    expect((await refused({ fileIds: [a.fileIds[0], videoId] })).details).toEqual([{ field: "scenes", rule: "exists" }]);

    const other = await setUp(1, "owner-2@example.test");
    expect((await refused({ fileIds: other.fileIds })).details).toEqual([{ field: "scenes", rule: "exists" }]);
    expect(await t.prisma.campaignTask.count()).toBe(1);
  });

  it("is for those who can open the workspace: another account and a member of another workspace are told nothing is there", async () => {
    const a = await setUp(1);
    const other = await setUp(1, "owner-2@example.test");
    const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id]);
    for (const browser of [other.browser, outsider.browser]) {
      expect((await browser.get(`${a.work}/options`).expect(404)).body.errorCode).toBe("not_found");
      expect((await browser.post(a.work, board({ fileIds: a.fileIds })).expect(404)).body.errorCode).toBe("not_found");
    }
    expect((await (await newBrowser(t)).get(`${a.work}/options`).expect(401)).body.errorCode).toBe("unauthorized");
    // A member of the workspace asks like its owner.
    const member = await fx.member(a.accountId, [a.workspaceId], "member-2@example.test");
    expect((await member.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201)).body.data.status).toBe("queued");
    expect(await t.prisma.campaignTask.count()).toBe(1);

    await t.setFlag("agents", false);
    for (const call of [a.browser.post(a.work, board({ fileIds: a.fileIds })), a.browser.get(`${a.work}/options`)]) expect((await call.expect(403)).body.errorCode).toBe("team_closed");
  });

  it("has its own switch: off, the options say so and an ask is refused; a video already queued waits, with nothing spent, and is made once it is back on", async () => {
    const a = await setUp(2);
    const asked = (await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201)).body.data;
    await t.setFlag("ai_video", false);
    expect((await a.browser.get(`${a.work}/options`).expect(200)).body.data).toMatchObject({ available: false, picturesMax: 6, secondsPerPicture: 5 });
    expect((await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(403)).body.errorCode).toBe("ai_video_closed");
    expect(await t.prisma.campaignTask.count()).toBe(1);

    const before = await balance(a.accountId);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
    // Paused, not failed: nothing was written, nothing sent, nothing charged.
    expect(await task(a, asked.taskId)).toMatchObject({ status: "queued", error: "ai_video_closed", draft: null });
    expect(await t.prisma.aiCall.count()).toBe(0);
    expect(media().requests).toHaveLength(0);
    expect(await balance(a.accountId)).toBe(before);
    // Pictures are not under this switch.
    expect((await a.browser.get(`${a.team}/product-work/options`).expect(200)).body.data.shots.available).toBe(true);

    await t.setFlag("ai_video", true);
    expect((await a.browser.post(`${a.task(asked.taskId)}/retry`, {}).expect(200)).body.data).toMatchObject({ status: "queued", error: null });
    writes(LINES);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    expect((await task(a, asked.taskId)).status).toBe("in_review");
  });

  it("a clip that fails ends the video as failed: what was made before it is still charged, and the person runs it again", async () => {
    const a = await setUp(2);
    const asked = (await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201)).body.data;
    const before = await balance(a.accountId);
    writes("### Clip 1\nSteam rises from the cup.\n\n### Clip 2\nThe counter cracks +failed");
    expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
    const failed = await task(a, asked.taskId);
    expect(failed).toMatchObject({ status: "failed", error: "failed", draft: null });
    // The first clip was made and is paid for; nothing was joined and no file was kept.
    expect(media().requests).toHaveLength(2);
    const spent = before - (await balance(a.accountId));
    expect(spent).toBeGreaterThanOrEqual(CLIP_CREDITS);
    expect(spent).toBeLessThan(2 * CLIP_CREDITS);
    expect((await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: asked.taskId } })).credits).toBe(spent);
    expect(await t.prisma.aiCall.findMany({ where: { action: "team.video" }, orderBy: { status: "asc" }, select: { status: true, errorCode: true } })).toEqual([{ status: "complete", errorCode: null }, { status: "failed", errorCode: "media_generation_failed" }]);
    expect(await t.prisma.workspaceFile.count({ where: { kind: "generated_video" } })).toBe(0);

    expect((await a.browser.post(`${a.task(asked.taskId)}/retry`, {}).expect(200)).body.data.status).toBe("queued");
    writes(LINES);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    expect((await task(a, asked.taskId)).status).toBe("in_review");
  });

  it("fails for want of a picture when the pictures are gone, and uses those that are left", async () => {
    const a = await setUp(2);
    const one = (await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201)).body.data;
    await a.browser.delete(`/v1/workspaces/${a.workspaceId}/files/${a.fileIds[0]!}`).expect(204);
    writes("### Clip 1\nSteam rises.");
    await runner().runWorkspace(a.workspaceId);
    expect((await task(a, one.taskId)).status).toBe("in_review");
    expect(media().requests).toEqual([expect.objectContaining({ kind: "video", prompt: clip("Steam rises.") })]);

    const none = (await a.browser.post(a.work, board({ fileIds: [a.fileIds[1]] })).expect(201)).body.data;
    await a.browser.delete(`/v1/workspaces/${a.workspaceId}/files/${a.fileIds[1]!}`).expect(204);
    const calls = await t.prisma.aiCall.count();
    await runner().runWorkspace(a.workspaceId);
    expect(await task(a, none.taskId)).toMatchObject({ status: "failed", error: "photo_missing", draft: null });
    expect(await t.prisma.aiCall.count()).toBe(calls);
  });

  it("a picture that shows a person's face is never animated: the Videographer says which, the task stops with the reason and the pictures, and nothing is sent to the video model", async () => {
    const a = await setUp(3);
    const asked = (await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201)).body.data;
    const before = await balance(a.accountId);
    const sent = writes("I cannot make this one.\n\n### Face: 3, 1");
    expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
    // The Videographer is told to look for a face and how to say so, and it was shown the pictures.
    expect(sent[0]!.turns[0]!.content).toContain("### Face: <the numbers of those pictures, separated by commas>");
    expect(sent[0]!.images).toHaveLength(3);
    expect(await task(a, asked.taskId)).toMatchObject({ status: "failed", error: "picture_has_face", faceFileIds: [a.fileIds[0], a.fileIds[2]], draft: null });
    // Nothing reached the video model, and no file was made; only the reading is paid for.
    expect(media().requests).toHaveLength(0);
    expect(await t.prisma.aiCall.count({ where: { action: "team.video" } })).toBe(0);
    expect(await t.prisma.workspaceFile.count({ where: { kind: "generated_video" } })).toBe(0);
    const spent = before - (await balance(a.accountId));
    expect(spent).toBeLessThan(CLIP_CREDITS);
    expect((await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: asked.taskId } })).credits).toBe(spent);

    // Run again, it has no reason until it stops again; with no face seen this time, it is made.
    expect((await a.browser.post(`${a.task(asked.taskId)}/retry`, {}).expect(200)).body.data).toMatchObject({ status: "queued", error: null, faceFileIds: [] });
    writes(LINES);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    expect(await task(a, asked.taskId)).toMatchObject({ status: "in_review", error: null, faceFileIds: [] });
    expect((await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: asked.taskId } })).faceFileIds).toEqual([]);
  });

  describe("a product scene", () => {
    const SCENE = "### Scene 1\nStill: On a marble counter by a window, in soft morning light.\nMovement: Light passes slowly over the counter. A slow push in.";
    const THREE = `A note for you.\n\n${SCENE}\n\n### Scene 2\nStill: On an oak shelf, in warm evening light.\nMovement: Dust drifts in the light. A still camera.\n\n### Scene 3\nStill: On dark stone, lit from the side.\nMovement: A slow turn around the product.`;
    const stills = () => media().requests.filter((request) => request.kind === "image");
    const clips = () => media().requests.filter((request) => request.kind === "video");

    it("one scene: a still of the product is drawn from its photos, the product as they show it, and is the first frame of the clip; the draft is the video and says what each model was asked", async () => {
      const a = await setUp(2);
      const asked = (await a.browser.post(a.work, board({ from: "product", fileIds: a.fileIds, note: "On a marble counter", shape: "wide" })).expect(201)).body.data;
      expect(asked).toMatchObject({ role: "video", make: "video", shape: "wide", sourceFileIds: a.fileIds, status: "queued", what: "On a marble counter", brief: { video: { shape: "wide", scenes: [{ kind: "product", photos: a.fileIds, line: "", example: null }] } } });
      const before = await balance(a.accountId);

      const sent = writes(SCENE);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      // The Videographer is told the product scene's own instructions, with the rules, is handed the decisions and is shown the photos.
      expect(sent).toHaveLength(1);
      expect(sent[0]!.turns[0]!.content).toContain("Here you make a product scene");
      expect(sent[0]!.turns[0]!.content).toContain(VIDEO_RULES);
      expect(sent[0]!.turns[0]!.content).toContain("What to make is decided before the work reaches you");
      expect(sent[0]!.turns[1]!.content).toContain("[The scenes]\nThe video has one scene: one clip.");
      expect(sent[0]!.turns[1]!.content).toContain("Scene 1: the product, drawn from 2 photos of it, the person's own, unchanged. The scene is left to you");
      expect(sent[0]!.turns[1]!.content).toContain("wide (16:9)");
      expect(sent[0]!.turns[1]!.content).toContain("[Your task]\nOn a marble counter");
      expect(sent[0]!.images).toHaveLength(2);

      // The still: from both photos, in the picture format of the video's shape, opening on the product unchanged, with the rules and no scene example.
      expect(stills()).toEqual([expect.objectContaining({ kind: "image", inputs: 2, width: 1024, height: 576 })]);
      const still = stills()[0]!.prompt!;
      expect(still.startsWith("The product from the photos, unchanged: the same shape, colours, label, packaging and proportions. On a marble counter by a window, in soft morning light.")).toBe(true);
      expect(still).toContain(VIDEO_RULES);
      expect(still.endsWith(PICTURE_WORDS_RULE)).toBe(true);
      expect(still).not.toContain("example of a scene");
      // The clip: the movement written for it, with the rules, from one first frame.
      expect(clips()).toEqual([expect.objectContaining({ kind: "video", inputs: 1, prompt: clip("Light passes slowly over the counter. A slow push in."), seconds: 5 })]);

      const made = await task(a, asked.taskId);
      expect(made).toMatchObject({ status: "in_review", error: null, draft: { version: 1, pictures: [], text: SCENE } });
      expect(await file(made.draft.fileId)).toMatchObject({ kind: "generated_video", width: 1280, height: 720, durationMs: 5_000 });
      // The still is a working file: it is not one of the workspace's files, and not a draft of its own.
      expect(await t.prisma.workspaceFile.findMany({ where: { working: true, kind: { not: "variant" } }, select: { kind: true } })).toEqual([{ kind: "generated_design" }]);
      expect(await t.prisma.workspaceFile.count({ where: { working: false, kind: "generated_design" } })).toBe(0);
      // The text, the still and the video are one task's cost, each call recorded for the role.
      const calls = await t.prisma.aiCall.findMany({ select: { action: true, role: true, status: true } });
      expect(calls.map((call) => call.action).sort()).toEqual(["team.task", "team.video", "team.video_still"]);
      expect(calls.every((call) => call.role === "video" && call.status === "complete")).toBe(true);
      const spent = before - (await balance(a.accountId));
      expect(spent).toBeGreaterThanOrEqual(STILL_CREDITS + CLIP_CREDITS);
      expect(made.draft.credits).toBe(spent);
    });

    it("a one-shot video: the scene's shot is told to the Videographer, frames the still and is the clip's movement; one we do not have is refused", async () => {
      const a = await setUp(1);
      const scene = { kind: "product", photos: a.fileIds, line: "On a marble counter", shot: "light" };
      expect((await a.browser.post(a.work, { shape: "tall", scenes: [{ ...scene, shot: "drone" }] }).expect(400)).body.errorCode).toBe("validation_failed");
      const asked = (await a.browser.post(a.work, { shape: "tall", scenes: [scene] }).expect(201)).body.data;
      expect(asked.brief.video.scenes).toEqual([{ ...scene, example: null }]);
      const sent = writes("### Scene 1\nStill: On a marble counter.\nMovement: Dust drifts in the light.");
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(sent[0]!.turns[1]!.content).toContain(`[The shots]\nScene 1: It opens so: ${VIDEO_SHOTS.light.opens}`);
      expect(stills()[0]!.prompt).toContain(`On a marble counter. The framing: ${VIDEO_SHOTS.light.opens}`);
      expect(clips()).toEqual([expect.objectContaining({ prompt: clip(`One unbroken shot. ${VIDEO_SHOTS.light.moves}\nDust drifts in the light.`), seconds: 5 })]);
      expect((await task(a, asked.taskId)).status).toBe("in_review");
    });

    it("three scenes with a scene example: a still and a clip for each, joined in order; the example is sent last and said to be only an example", async () => {
      const a = await setUp(3);
      const [photo, second, example] = a.fileIds as [string, string, string];
      const asked = (await a.browser.post(a.work, board({ from: "product", fileIds: [photo, second], scenes: 3, sceneFileId: example })).expect(201)).body.data;
      // What the task starts from is every file its storyboard names: the photos, then the scene example.
      expect(asked).toMatchObject({ shape: "tall", what: "", sourceFileIds: [photo, second, example] });
      expect(asked.brief.video.scenes).toEqual(Array.from({ length: 3 }, () => ({ kind: "product", photos: [photo, second], line: "", example })));
      const before = await balance(a.accountId);
      media().joins.length = 0;
      const sent = writes(THREE);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      // Asked with no scene by a person: the role fills only what was left open. It is shown the photos, then the example.
      expect(sent[0]!.turns[1]!.content).toContain("[Your task]\nOne video that shows the product. The person left the scene open");
      expect(sent[0]!.turns[1]!.content).toContain("3 scenes, in this order");
      expect(sent[0]!.turns[1]!.content).toContain("Scene 3: the product, drawn from 2 photos of it, the person's own, unchanged, with the person's scene example: a scene to follow, never a product to show.");
      expect(sent[0]!.images).toHaveLength(3);

      expect(stills()).toHaveLength(3);
      for (const still of stills()) {
        expect(still).toMatchObject({ inputs: 3, width: 576, height: 1024 });
        expect(still.prompt).toContain("The last picture given is not the product: it is only an example of a scene.");
        expect(still.prompt).toContain("Never copy its product, its text, its logo or its people.");
        expect(still.prompt).toContain(VIDEO_RULES);
      }
      expect(stills().map((still) => still.prompt!.split("\n")[0])).toEqual([expect.stringContaining("On a marble counter by a window"), expect.stringContaining("On an oak shelf"), expect.stringContaining("On dark stone")]);
      expect(clips().map((each) => each.prompt)).toEqual([clip("Light passes slowly over the counter. A slow push in."), clip("Dust drifts in the light. A still camera."), clip("A slow turn around the product.")]);
      expect(media().joins).toHaveLength(1);
      expect(media().joins[0]!.refs).toHaveLength(3);

      const made = await task(a, asked.taskId);
      expect(made.status).toBe("in_review");
      expect(made.draft.text).toBe(THREE.slice(THREE.indexOf("### Scene 1")));
      expect(await file(made.draft.fileId)).toMatchObject({ width: 720, height: 1280, durationMs: 15_000 });
      const spent = before - (await balance(a.accountId));
      expect(spent).toBeGreaterThanOrEqual(3 * STILL_CREDITS + 3 * CLIP_CREDITS + JOIN_CREDITS);
      expect(made.draft.credits).toBe(spent);

      // Approving keeps the video; the stills stay working files.
      await a.browser.post(`${a.task(asked.taskId)}/approve`, {}).expect(200);
      expect((await file(made.draft.fileId)).expiresAt).toBeNull();
      expect(await t.prisma.workspaceFile.count({ where: { working: true, kind: "generated_design" } })).toBe(3);
    });

    it("a film a store's page plays by its scroll: each later moment drawn from the photos and the first, a clip from each to the next, every picture whole, and no sound (videos.md)", async () => {
      const a = await setUp(3);
      const asked = (await a.browser.post(a.work, { ...board({ from: "product", fileIds: a.fileIds, scenes: 3, shape: "wide", note: "Words are written over both sides." }), scroll: true, sound: { music: { on: true, mood: "Calm" }, voice: { on: false } } }).expect(201)).body.data;
      expect(asked.brief.video).toMatchObject({ scroll: true, loop: false, sound: { music: { on: false }, voice: { on: false } }, on: { logo: false } });
      media().joins.length = 0;
      const before = await balance(a.accountId);
      const sent = writes(THREE);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(sent[0]!.turns[1]!.content).toContain("3 moments, in this order: 2 clips, each moving from one moment to the next");
      expect(sent[0]!.turns[1]!.content).toContain("[A film played by the scroll]");
      expect(sent[0]!.turns[1]!.content).toContain("Words are written over both sides.");
      // The first still from the photos alone; each later one with the first beside them, as the same shot a little later.
      expect(stills().map((still) => still.inputs)).toEqual([3, 4, 4]);
      expect(stills().map((still) => still.prompt!.includes("The last picture given is an earlier moment of this same shot."))).toEqual([false, true, true]);
      expect(clips().map((each) => each.inputs)).toEqual([2, 2]);
      expect(clips().every((each) => each.prompt!.includes("The first and the last picture are both given"))).toBe(true);
      expect(media().joins).toMatchObject([{ refs: [expect.any(String), expect.any(String)], width: 1600, height: 900, scrub: true, overlay: null, ending: null }]);
      const made = await task(a, asked.taskId);
      expect(made.status).toBe("in_review");
      expect(await file(made.draft.fileId)).toMatchObject({ width: 1600, height: 900, durationMs: 10_000 });
      expect(before - (await balance(a.accountId))).toBe(made.draft.credits);
      // It has no sound to change.
      expect((await a.browser.post(`${a.task(asked.taskId)}/sound`, { music: { on: true } })).status).not.toBe(200);

      // A video model that takes no last picture: one unbroken clip from the first moment alone, and nothing drawn that is not used.
      const facts = await media().facts(SIMULATED_MEDIA_MODELS.video);
      media().factsNow.set(SIMULATED_MEDIA_MODELS.video, { ...facts, lastFrame: false });
      await admin.post("/v1/admin/ai-settings/media-models/refresh", {});
      await t.prisma.aiMediaModel.updateMany({ where: { model: SIMULATED_MEDIA_MODELS.video }, data: { lastFrame: false } });
      media().requests.length = 0;
      media().joins.length = 0;
      const alone = (await a.browser.post(a.work, { ...board({ from: "product", fileIds: a.fileIds, scenes: 3, shape: "tall" }), scroll: true }).expect(201)).body.data;
      writes(THREE);
      await runner().runWorkspace(a.workspaceId);
      expect(stills()).toHaveLength(1);
      expect(clips().map((each) => each.inputs)).toEqual([1]);
      expect(media().joins).toMatchObject([{ refs: [expect.any(String)], width: 720, height: 1280, scrub: true }]);
      expect((await task(a, alone.taskId)).status).toBe("in_review");
    });

    it("always has as many scenes as asked; with an image model that takes one picture the example guides the words only; an example deleted since is left out", async () => {
      const a = await setUp(2);
      const [photo, example] = a.fileIds as [string, string];
      const model = SIMULATED_MEDIA_MODELS.image;
      media().factsNow.set(model, { ...(await media().facts(model)), maxInputs: 1 });
      await t.prisma.aiMediaModel.deleteMany({ where: { model } });
      expect((await a.browser.get(`${a.work}/options`).expect(200)).body.data.product).toMatchObject({ available: true, maxPhotos: 1 });
      const two = (await a.browser.post(a.work, board({ from: "product", fileIds: [photo], scenes: 2, sceneFileId: example })).expect(201)).body.data;
      const sent = writes(SCENE);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(sent[0]!.images).toHaveLength(2);
      // The second scene was not written: a plain setting and a slow push in. The photo alone is sent, and nothing is said of an example the image model does not see.
      expect(stills().map((still) => [still.inputs, still.prompt!.includes("example of a scene")])).toEqual([[1, false], [1, false]]);
      expect(stills()[1]!.prompt).toContain("It stands alone on a clean, plain surface");
      expect(clips()[1]!.prompt).toContain("keeps the whole subject inside the frame");
      expect((await task(a, two.taskId)).status).toBe("in_review");

      media().factsNow.clear();
      await t.prisma.aiMediaModel.deleteMany({ where: { model } });
      media().requests.length = 0;
      const gone = (await a.browser.post(a.work, board({ from: "product", fileIds: [photo], sceneFileId: example })).expect(201)).body.data;
      await a.browser.delete(`/v1/workspaces/${a.workspaceId}/files/${example}`).expect(204);
      const again = writes(SCENE);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(again[0]!.images).toHaveLength(1);
      expect(again[0]!.turns[1]!.content).not.toContain("with the person's scene example");
      expect(stills().map((still) => [still.inputs, still.prompt!.includes("example of a scene")])).toEqual([[1, false]]);
      expect((await task(a, gone.taskId)).status).toBe("in_review");
    });

    it("refuses a product scene with no photo of the product, too many, scenes out of range, a scene example that is not a picture of this workspace, and while pictures are off", async () => {
      const a = await setUp(1);
      const other = await setUp(1, "owner-2@example.test");
      const refused = async (body: object) => (await a.browser.post(a.work, board({ from: "product", ...body })).expect(400)).body;
      // With no photo of the product there is no product video.
      expect((await refused({ note: "A bottle on a beach" })).details).toEqual([{ field: "scenes.0.photos", rule: "isNotEmpty" }]);
      expect(await refused({ fileIds: Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000000${String(i)}`) })).toMatchObject({ errorCode: "validation_failed", details: [expect.objectContaining({ field: "scenes.0.photos" })] });
      // Three product scenes at most, beside the pictures.
      expect((await refused({ fileIds: a.fileIds, scenes: 4 })).details).toEqual([{ field: "scenes", rule: "arrayMaxSize" }]);
      expect((await refused({ fileIds: other.fileIds })).details).toEqual([{ field: "scenes", rule: "exists" }]);
      expect((await refused({ fileIds: a.fileIds, sceneFileId: other.fileIds[0] })).details).toEqual([{ field: "scenes", rule: "exists" }]);
      expect((await refused({ fileIds: a.fileIds, sceneFileId: "00000000-0000-4000-8000-000000000009" })).details).toEqual([{ field: "scenes", rule: "exists" }]);

      // Its stills are pictures: with pictures off it is refused and the options say so; a video from pictures is still taken.
      await t.setFlag("ai_media", false);
      expect((await a.browser.post(a.work, board({ from: "product", fileIds: a.fileIds })).expect(403)).body.errorCode).toBe("ai_media_closed");
      expect((await a.browser.get(`${a.work}/options`).expect(200)).body.data).toMatchObject({ available: true, product: { available: false, maxPhotos: 0 } });
      expect(await t.prisma.campaignTask.count()).toBe(0);
      // A video of pictures alone needs no picture made: it is still taken.
      expect((await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201)).body.data.brief.video.scenes).toEqual([{ kind: "picture", fileId: a.fileIds[0], picture: null, line: "" }]);
    });

    it("photos that do not show the product well stop the task with the reason: nothing is drawn, and only the reading is paid for", async () => {
      const a = await setUp(1);
      const asked = (await a.browser.post(a.work, board({ from: "product", fileIds: a.fileIds, note: "On a beach" })).expect(201)).body.data;
      const before = await balance(a.accountId);
      writes("### Photo: the bottle is cut off by the frame; send a photo that shows it whole.");
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      expect(await task(a, asked.taskId)).toMatchObject({ status: "failed", error: "photo_mismatch", draft: null });
      expect(media().requests).toHaveLength(0);
      expect(before - (await balance(a.accountId))).toBeLessThan(STILL_CREDITS);

      // The photos gone: there is nothing to draw the product from, and nothing is asked or charged.
      const gone = (await a.browser.post(a.work, board({ from: "product", fileIds: a.fileIds })).expect(201)).body.data;
      await a.browser.delete(`/v1/workspaces/${a.workspaceId}/files/${a.fileIds[0]!}`).expect(204);
      const calls = await t.prisma.aiCall.count();
      await runner().runWorkspace(a.workspaceId);
      expect(await task(a, gone.taskId)).toMatchObject({ status: "failed", error: "photo_missing", draft: null });
      expect(await t.prisma.aiCall.count()).toBe(calls);
    });

    it("a still that fails ends the video as failed: the stills made before it are still charged, no clip is made, and the person runs it again", async () => {
      const a = await setUp(1);
      const asked = (await a.browser.post(a.work, board({ from: "product", fileIds: a.fileIds, scenes: 3 })).expect(201)).body.data;
      const before = await balance(a.accountId);
      writes(THREE.replace("On an oak shelf", "On an oak shelf +failed"));
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      expect(await task(a, asked.taskId)).toMatchObject({ status: "failed", error: "failed", draft: null });
      // The first still was made and is paid for; the second failed, the third was never asked, and nothing reached the video model.
      expect(stills()).toHaveLength(2);
      expect(clips()).toHaveLength(0);
      const spent = before - (await balance(a.accountId));
      expect(spent).toBeGreaterThanOrEqual(STILL_CREDITS);
      expect(spent).toBeLessThan(2 * STILL_CREDITS);
      expect((await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: asked.taskId } })).credits).toBe(spent);
      expect(await t.prisma.aiCall.findMany({ where: { action: "team.video_still" }, orderBy: { status: "asc" }, select: { status: true, errorCode: true } })).toEqual([{ status: "complete", errorCode: null }, { status: "failed", errorCode: "media_generation_failed" }]);

      expect((await a.browser.post(`${a.task(asked.taskId)}/retry`, {}).expect(200)).body.data.status).toBe("queued");
      writes(THREE);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect((await task(a, asked.taskId)).status).toBe("in_review");
    });

    it("waits, with nothing spent, while pictures are off; and changes asked for make every still and the video again", async () => {
      const a = await setUp(1);
      const asked = (await a.browser.post(a.work, board({ from: "product", fileIds: a.fileIds, note: "On a marble counter" })).expect(201)).body.data;
      await t.setFlag("ai_media", false);
      const before = await balance(a.accountId);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      expect(await task(a, asked.taskId)).toMatchObject({ status: "queued", error: "ai_media_closed", draft: null });
      expect(await t.prisma.aiCall.count()).toBe(0);
      expect(await balance(a.accountId)).toBe(before);

      await t.setFlag("ai_media", true);
      await a.browser.post(`${a.task(asked.taskId)}/retry`, {}).expect(200);
      writes(SCENE);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      await a.browser.post(`${a.task(asked.taskId)}/changes`, { note: "Warmer light" }).expect(200);
      media().requests.length = 0;
      const sent = writes("### Scene 1\nStill: On a marble counter in warm evening light.\nMovement: A slow turn.");
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(sent[0]!.turns[1]!.content).toContain(`[Your last draft]\n${SCENE}`);
      expect(sent[0]!.turns[1]!.content).toContain("[Changes asked for: write the whole draft again with them]\nWarmer light");
      expect([stills().length, clips().length]).toEqual([1, 1]);
      expect(await task(a, asked.taskId)).toMatchObject({ status: "in_review", draft: { version: 2, text: "### Scene 1\nStill: On a marble counter in warm evening light.\nMovement: A slow turn." } });
    });
  });

  describe("a storyboard", () => {
    const stills = () => media().requests.filter((request) => request.kind === "image");
    const clips = () => media().requests.filter((request) => request.kind === "video");
    const MIXED = "### Scene 1\nStill: On a marble counter by a window.\nMovement: A slow push in.\n\n### Scene 2\nMovement: The steam rises slowly.";

    it("mixes scenes freely: the product in a setting, then a picture brought to life, each with what was decided for it; a loop is asked for in words", async () => {
      const a = await setUp(2);
      const [photo, picture] = a.fileIds as [string, string];
      const asked = (await a.browser.post(a.work, { shape: "square", loop: true, note: "Calm and warm", scenes: [{ kind: "product", photos: [photo], line: "  On a marble  counter " }, { kind: "picture", fileId: picture, line: "The steam rises" }] }).expect(201)).body.data;
      expect(asked).toMatchObject({ shape: "square", what: "Calm and warm", sourceFileIds: [photo, picture] });
      expect(asked.brief).toEqual({ video: { shape: "square", loop: true, note: "", scenes: [{ kind: "product", photos: [photo], line: "On a marble counter", example: null }, { kind: "picture", fileId: picture, picture: null, line: "The steam rises" }], sound: { music: { on: false, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: false, end: NO_END } } });

      const sent = writes(MIXED);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      const told = sent[0]!.turns[1]!.content;
      expect(sent[0]!.turns[0]!.content).toContain(VIDEO_RULES);
      expect(told).toContain("The video has 2 scenes, in this order");
      expect(told).toContain("Scene 1: the product, drawn from one photo of it, the person's own, unchanged. Decided: On a marble counter");
      expect(told).toContain("Scene 2: a picture that is already made, the first frame of its clip as it is. No still: only its movement. Decided: The steam rises");
      expect(told).toContain("[A loop]\nThis video is played round and round");
      expect(told).toContain("[Your task]\nCalm and warm");
      // Shown the product's photo and the picture, in the scenes' order.
      expect(sent[0]!.images).toHaveLength(2);

      // One still, for the product scene alone; a clip for each scene, the picture's from the picture itself; joined in order.
      expect(stills()).toHaveLength(1);
      expect(stills()[0]).toMatchObject({ inputs: 1 });
      expect(clips().map((each) => each.prompt)).toEqual([clip("A slow push in."), clip("The steam rises slowly.")]);
      const made = await task(a, asked.taskId);
      expect(made).toMatchObject({ status: "in_review", error: null, draft: { version: 1, text: MIXED } });
      expect(await file(made.draft.fileId)).toMatchObject({ kind: "generated_video", width: 960, height: 960, durationMs: 10_000 });
    });

    it("a video asked before there were storyboards is still read and made: its pictures a clip each, a product scene as many scenes as it asked for", async () => {
      const a = await setUp(3);
      const [photo, second, example] = a.fileIds as [string, string, string];
      // As the rows of before hold it: no brief, the pictures in the task's files, the shape in its format.
      const old = (await a.browser.post(a.work, board({ fileIds: [photo, second], shape: "wide", note: "Slow" })).expect(201)).body.data;
      await t.prisma.$executeRaw`UPDATE "campaign_tasks" SET "brief" = NULL WHERE "id" = ${old.taskId}::uuid`;
      expect((await task(a, old.taskId)).brief).toEqual({ video: { shape: "wide", loop: false, note: "Slow", scenes: [photo, second].map((fileId) => ({ kind: "picture", fileId, picture: null, line: "" })), sound: { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: true, end: NO_END } } });
      writes(LINES);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect([stills().length, clips().length]).toEqual([0, 2]);
      expect(await task(a, old.taskId)).toMatchObject({ status: "in_review", shape: "wide" });

      // A product scene of before: how many scenes and its scene example in their own columns, the scene in the task's text.
      media().requests.length = 0;
      const scene = (await a.browser.post(a.work, board({ from: "product", fileIds: [photo, second] })).expect(201)).body.data;
      await t.prisma.$executeRaw`UPDATE "campaign_tasks" SET "brief" = NULL, "scenes" = 2, "scene_file_id" = ${example}::uuid, "what" = 'On a marble counter', "source_file_ids" = ARRAY[${photo}::uuid, ${second}::uuid] WHERE "id" = ${scene.taskId}::uuid`;
      expect((await task(a, scene.taskId)).brief.video.scenes).toEqual([1, 2].map(() => ({ kind: "product", photos: [photo, second], line: "On a marble counter", example })));
      writes("### Scene 1\nStill: On a marble counter.\nMovement: A slow push in.\n\n### Scene 2\nStill: On an oak shelf.\nMovement: A slow turn.");
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect([stills().length, clips().length]).toEqual([2, 2]);
      expect((await task(a, scene.taskId)).status).toBe("in_review");
    });
  });

  describe("in a campaign's plan", () => {
    /** A campaign whose plan is `tasks`, written by the Team chat and approved. */
    async function planned(a: Awaited<ReturnType<typeof setUp>>, tasks: object[]) {
      const { campaignId } = await startCampaign(a.browser, a.workspaceId, "Winter launch, push the gift sets");
      const campaign = `/v1/workspaces/${a.workspaceId}/campaigns/${campaignId}`;
      // The simulated model repeats the request, so a summary that is a plan in JSON comes back as the Team chat's answer.
      await a.browser.put(`${campaign}/summary`, { summary: JSON.stringify({ tasks }) }).expect(200);
      const drafted = await a.browser.post(`${campaign}/plan`);
      await a.browser.put(`${campaign}/summary`, { summary: "Gift sets first" }).expect(200);
      if (drafted.status !== 200) return { campaignId, campaign, drafted, ids: [] as string[] };
      const approved = (await a.browser.post(`${campaign}/plan/approve`).expect(200)).body.data;
      return { campaignId, campaign, drafted, ids: approved.tasks.map((each: { id: string }) => each.id) as string[] };
    }
    const caller = (a: Awaited<ReturnType<typeof setUp>>): Membership => ({ memberId: a.ownerMember.id, accountId: a.accountId, role: "owner", workspaceId: a.workspaceId });

    it("the Videographer's task waits for the Designer's, and its video is made of that task's pictures, in their order; approving keeps the video", async () => {
      const a = await setUp(0);
      // Planned beside the pictures: it is read as waiting for them.
      const plan = await planned(a, [{ role: "designer", what: "Two pictures of the gift sets", products: [], waitsFor: null }, { role: "video", what: "A reel of the gift sets", products: [], waitsFor: null }]);
      const [designerId, videoId] = plan.ids as [string, string];
      expect(await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: videoId } })).toMatchObject({ role: "video", make: "video", format: null, waitsForId: designerId, status: "waiting", sourceFileIds: [] });
      expect((await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: designerId } })).make).toBeNull();

      writes("### Picture: | square\nThe gift set on a wooden table.\n\n### Picture: | wide\nThe gift set under warm light.");
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      const pictures = (await task(a, designerId)).draft.pictures as Array<{ fileId: string }>;
      expect(pictures).toHaveLength(2);
      expect(media().requests.filter((request) => request.kind === "video")).toHaveLength(0);
      await a.browser.post(`${a.task(designerId)}/approve`, {}).expect(200);

      media().requests.length = 0;
      const sent = writes(LINES);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      // It was shown the Designer's two pictures, and what the Designer wrote for them.
      expect(sent[0]!.images).toHaveLength(2);
      expect(sent[0]!.turns[1]!.content).toContain("[Campaign goal]\nWinter launch, push the gift sets");
      expect(sent[0]!.turns[1]!.content).toContain("[Approved draft to start from]\n### Picture: | square\nThe gift set on a wooden table.");
      expect(sent[0]!.turns[1]!.content).toContain("[Your task]\nA reel of the gift sets");
      const made = await task(a, videoId);
      expect(made).toMatchObject({ role: "video", make: "video", shape: null, campaignId: plan.campaignId, status: "in_review", approvedAutomatically: false });
      expect(media().requests.filter((request) => request.prompt !== null)).toHaveLength(2);
      // A plan's video names no shape: it is tall.
      const video = await file(made.draft.fileId);
      expect(video).toMatchObject({ kind: "generated_video", width: 720, height: 1280, durationMs: 10_000 });
      expect(video.expiresAt).not.toBeNull();
      expect((await t.prisma.campaign.findUniqueOrThrow({ where: { id: plan.campaignId } })).creditsUsed).toBeGreaterThanOrEqual(2 * CLIP_CREDITS);

      // A campaign's video is kept when its draft is approved; a plan's task is not discarded.
      expect((await a.browser.post(`${a.task(videoId)}/discard`, {}).expect(409)).body.errorCode).toBe("task_not_cancellable");
      expect((await a.browser.post(`${a.task(videoId)}/approve`, {}).expect(200)).body.data.status).toBe("approved");
      expect((await file(video.id)).expiresAt).toBeNull();
    });

    it("a plan's storyboard is carried out as decided: the product in a setting from the person's photo, then the Designer's first picture, under the campaign's direction", async () => {
      const a = await setUp(1);
      const [photo] = a.fileIds as [string];
      const direction = "A warm winter evening at home, gifts being wrapped.";
      const { campaignId } = await startCampaign(a.browser, a.workspaceId, "Winter launch, push the gift sets");
      const storyboard = { shape: "wide", loop: false, scenes: [{ kind: "product", photos: [photo], line: "On a wooden table by the tree" }, { kind: "picture", picture: 1, line: "The ribbon is pulled tight" }] };
      await t.app.get(Plans, { strict: false }).adopt(
        caller(a),
        a.owner.id,
        campaignId,
        [
          { role: "video", what: "A reel of the gift set", products: [], waitsFor: null, brief: { video: storyboard } },
          { role: "designer", what: "A picture of the gift set", products: [], waitsFor: null, brief: { pictures: [{ shows: "The gift set being wrapped", photos: [photo], format: "wide" }] } },
        ],
        [photo],
        direction,
      );
      const lines = await t.prisma.campaignTask.findMany({ where: { campaignId }, orderBy: { position: "asc" } });
      // A scene is the Designer's picture: the video waits for it, and goes after it. Its format is its storyboard's shape.
      expect(lines.map((line) => [line.role, line.status, line.format])).toEqual([["designer", "queued", null], ["video", "waiting", "wide"]]);
      const [designer, video] = lines as [(typeof lines)[number], (typeof lines)[number]];
      expect(video).toMatchObject({ waitsForId: designer.id, sourceFileIds: [photo] });
      expect((await t.prisma.campaignPlan.findUniqueOrThrow({ where: { campaignId } })).direction).toBe(direction);

      // The Designer is given the direction and what was decided for its picture, with the product's photo.
      const drew = writes("### Picture: | wide\nThe gift set being wrapped on a wooden table.");
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(drew[0]!.turns[1]!.content).toContain(`[The campaign's direction]\n${direction}`);
      expect(drew[0]!.turns[1]!.content).toContain("1. The gift set being wrapped | the product in photo 1 | format: wide");
      const pictures = (await task(a, designer.id)).draft.pictures as Array<{ fileId: string }>;
      expect(pictures).toHaveLength(1);
      await a.browser.post(`${a.task(designer.id)}/approve`, {}).expect(200);

      media().requests.length = 0;
      const sent = writes("### Scene 1\nStill: On a wooden table by the tree, in warm light.\nMovement: A slow push in.\n\n### Scene 2\nMovement: The ribbon is pulled tight.");
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      const told = sent[0]!.turns[1]!.content;
      expect(told).toContain(`[The campaign's direction]\n${direction}`);
      expect(told).toContain("Scene 1: the product, drawn from one photo of it, the person's own, unchanged. Decided: On a wooden table by the tree");
      expect(told).toContain("Scene 2: a picture that is already made, the first frame of its clip as it is. No still: only its movement. Decided: The ribbon is pulled tight");
      const requests = media().requests;
      expect(requests.filter((request) => request.kind === "image")).toHaveLength(1);
      expect(requests.filter((request) => request.kind === "video").map((request) => request.prompt)).toEqual([clip(styledMovement("A slow push in.", "natural")), clip(styledMovement("The ribbon is pulled tight.", "natural"))]);
      // The still wears the same look as the campaign's pictures: the default, as none was named.
      expect(requests.find((request) => request.kind === "image")!.prompt).toContain(CAMPAIGN_STYLES.natural.look);
      // In review, the draft says what it was made to: the direction and the storyboard.
      const made = await task(a, video.id);
      expect(made).toMatchObject({ status: "in_review", shape: "wide", direction, approvedAutomatically: false });
      expect(made.brief.video.scenes).toEqual([{ kind: "product", photos: [photo], line: "On a wooden table by the tree", example: null }, { kind: "picture", fileId: null, picture: 1, line: "The ribbon is pulled tight" }]);
      expect(await file(made.draft.fileId)).toMatchObject({ kind: "generated_video", width: 1280, height: 720, durationMs: 10_000 });
    });

    it("is offered to a plan only while videos are on", async () => {
      const a = await setUp(0);
      await t.setFlag("ai_video", false);
      const off = await planned(a, [{ role: "video", what: "A reel", products: [], waitsFor: null }]);
      expect(off.drafted.status).toBe(422);
      expect(off.drafted.body.errorCode).toBe("plan_failed");
      await expect(t.app.get(Plans, { strict: false }).adopt(caller(a), a.owner.id, off.campaignId, [{ role: "video", what: "A reel", products: [], waitsFor: null }])).rejects.toMatchObject({ errorCode: "plan_video_unavailable" });
      expect(await t.prisma.campaignTask.count()).toBe(0);
    });

    it("with no Designer's task, the video is made of the photos the person sent in the chat; with neither, the plan stands and its task fails for want of a picture", async () => {
      const a = await setUp(2);
      const plans = t.app.get(Plans, { strict: false });
      const first = await startCampaign(a.browser, a.workspaceId, "A reel for the winter launch");
      await plans.adopt(caller(a), a.owner.id, first.campaignId, [{ role: "video", what: "A reel of the cups", products: [], waitsFor: null }], a.fileIds);
      const given = await t.prisma.campaignTask.findFirstOrThrow({ where: { campaignId: first.campaignId } });
      expect(given).toMatchObject({ role: "video", make: "video", status: "queued", sourceFileIds: a.fileIds });
      writes(LINES);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(await task(a, given.id)).toMatchObject({ status: "in_review", sourceFileIds: a.fileIds });

      // After the Designer, the video is made of the Designer's pictures: the photos go to the Designer alone.
      const second = await startCampaign(a.browser, a.workspaceId, "Another reel");
      await plans.adopt(caller(a), a.owner.id, second.campaignId, [{ role: "designer", what: "Pictures", products: [], waitsFor: null }, { role: "video", what: "A reel", products: [], waitsFor: 1 }], a.fileIds);
      const lines = await t.prisma.campaignTask.findMany({ where: { campaignId: second.campaignId }, orderBy: { position: "asc" } });
      expect(lines.map((line) => [line.role, line.sourceFileIds.length, line.status])).toEqual([["designer", 2, "queued"], ["video", 0, "waiting"]]);
      await t.prisma.campaignTask.updateMany({ where: { campaignId: second.campaignId }, data: { status: "cancelled" } });

      const third = await startCampaign(a.browser, a.workspaceId, "A reel with nothing to start from");
      await plans.adopt(caller(a), a.owner.id, third.campaignId, [{ role: "video", what: "A reel", products: [], waitsFor: null }]);
      const bare = await t.prisma.campaignTask.findFirstOrThrow({ where: { campaignId: third.campaignId } });
      expect(bare).toMatchObject({ status: "queued", sourceFileIds: [] });
      const calls = await t.prisma.aiCall.count();
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      expect(await task(a, bare.id)).toMatchObject({ status: "failed", error: "photo_missing" });
      expect(await t.prisma.aiCall.count()).toBe(calls);
    });
  });

  it("staff see the Videographer's tasks with the other roles'", async () => {
    const a = await setUp(1);
    await a.browser.post(a.work, board({ fileIds: a.fileIds })).expect(201);
    const data = (await admin.get("/v1/admin/team-tasks").expect(200)).body.data;
    expect(data.byRole.map((row: { role: string; tasks: number }) => [row.role, row.tasks])).toEqual([["chat", 0], ["social", 0], ["designer", 0], ["video", 1], ["product", 0], ["store", 0], ["web", 0]]);
  });
});
