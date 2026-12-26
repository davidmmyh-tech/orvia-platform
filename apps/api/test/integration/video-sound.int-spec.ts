import sharp from "sharp";
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL, type TextRequest } from "@/infra/providers/ai/text-model.port";
import { SIMULATED_MEDIA_COST, SIMULATED_SOUND_MODELS, type SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { MUSIC_RULES, TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** One credit covers $0.0001: a piece of music is 300 credits, a mix 20, a spoken character a fifth of one. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const CLIP_CREDITS = (SIMULATED_MEDIA_COST.videoSecond * 5) / SETTINGS.creditMicroUsd;
const JOIN_CREDITS = SIMULATED_MEDIA_COST.join / SETTINGS.creditMicroUsd;
const soundCredits = (parts: { music?: boolean; script?: string }) => Math.ceil(((parts.music ? SIMULATED_MEDIA_COST.music : 0) + (parts.script ? SIMULATED_MEDIA_COST.speechCharacter * parts.script.length : 0) + SIMULATED_MEDIA_COST.mix) / SETTINGS.creditMicroUsd);
const LINES = "### Clip 1\nSteam rises from the cup.\n\n### Clip 2\nLight passes over the counter.";
const NO_VOICE = { on: false, script: null, language: "ar", voice: null };
const MUSIC_ON = { music: { on: true, mood: "" }, voice: NO_VOICE };

/** docs/features/videos.md, Sound */
describe("A video's sound (integration)", () => {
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
    media().mixes.length = 0;
    media().joins.length = 0;
    media().mixFailWith = null;
    media().factsNow.clear();
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  const runner = () => t.app.get(TaskRunner, { strict: false });
  const media = () => t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
  const text = () => t.app.get<SimulatedTextModel>(TEXT_MODEL);
  /** Staff choose the models a video's sound is made with: none is chosen until they do. */
  const choose = (models: { musicModel?: string | null; speechModel?: string | null }) => admin.put("/v1/admin/ai-settings", { revision: 1, ...SETTINGS, ...models }).expect(200);
  const both = () => choose({ musicModel: SIMULATED_SOUND_MODELS.music, speechModel: SIMULATED_SOUND_MODELS.speech });
  /** The next writing of whoever is asked. Answers what it was sent. */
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

  async function setUp(pictures = 2) {
    const a = await fx.account("owner-1@example.test");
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
  type Account = Awaited<ReturnType<typeof setUp>>;
  const ask = (a: Account, more: object = {}) => ({ scenes: a.fileIds.map((fileId) => ({ kind: "picture", fileId })), ...more });
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;
  const file = (id: string) => t.prisma.workspaceFile.findUniqueOrThrow({ where: { id } });
  const task = async (a: Account, id: string) => (await a.browser.get(a.task(id)).expect(200)).body.data;
  const steps = async () => (await t.prisma.aiCall.findMany({ where: { kind: "video" }, orderBy: { createdAt: "asc" }, select: { step: true, action: true, status: true } })).map((call) => call.step);
  const kinds = () => media().requests.map((request) => request.kind);
  /** Asks for a video and makes it: the task in review. */
  async function make(a: Account, more: object = {}, writing = LINES) {
    const asked = (await a.browser.post(a.work, ask(a, more)).expect(201)).body.data;
    const sent = writes(writing);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    return { asked, sent, made: await task(a, asked.taskId) };
  }

  it("says what a video's sound can be asked with: nothing until staff choose the models, then music and the voices of each language", async () => {
    const a = await setUp(0);
    const none = (await a.browser.get(`${a.work}/options`).expect(200)).body.data.sound;
    expect(none).toEqual({ music: { available: false, moodMax: 120 }, voice: { available: false, languages: [], languageDefault: expect.stringMatching(/^(ar|en)$/), voices: [], charsPerSecond: 13, scriptMax: 585 } });
    await both();
    const offered = (await a.browser.get(`${a.work}/options`).expect(200)).body.data.sound;
    expect(offered.music).toEqual({ available: true, moodMax: 120 });
    expect(offered.voice).toMatchObject({ available: true, languages: ["ar", "en"], charsPerSecond: 13, scriptMax: 585 });
    expect(offered.voice.voices).toEqual(expect.arrayContaining([{ key: "nour", name: expect.any(String), languages: ["ar"] }, { key: "adam", name: expect.any(String), languages: ["en"] }]));
    // Staff see the two models beside the others, with no default: none is made until one is chosen.
    const state = (await admin.get("/v1/admin/ai-settings").expect(200)).body.data;
    expect(state.setting).toMatchObject({ musicModel: SIMULATED_SOUND_MODELS.music, speechModel: SIMULATED_SOUND_MODELS.speech });
    expect(state.media.map((kind: { kind: string }) => kind.kind)).toEqual(["image", "model3d", "video", "music", "speech", "transcript"]);
    expect(state.media.find((kind: { kind: string }) => kind.kind === "speech")).toMatchObject({ model: SIMULATED_SOUND_MODELS.speech, defaultModel: null, facts: { voicesAr: expect.any(Number), voicesEn: expect.any(Number) } });
    const models = (await admin.get("/v1/admin/ai-settings/models").expect(200)).body.data;
    expect(models.music.map((model: { model: string }) => model.model)).toContain(SIMULATED_SOUND_MODELS.music);
    expect(models.speech.map((model: { model: string }) => model.model)).toContain(SIMULATED_SOUND_MODELS.speech);
  });

  it("a video has light music unless it says otherwise: made after the clips are joined, mixed on, and the video without it kept for a change of sound", async () => {
    const a = await setUp(2);
    await both();
    const before = await balance(a.accountId);
    const { asked, sent, made } = await make(a, {}, `${LINES}\n\n### Music\nsoft piano, unhurried`);
    // Asked with no word of sound: music on, no voiceover.
    expect(asked.brief.video.sound).toEqual(MUSIC_ON);
    // The Videographer is told the video has music and that its mood is left to it; no script is asked for.
    expect(sent[0]!.turns[1]!.content).toContain("[The video's sound]");
    expect(sent[0]!.turns[1]!.content).toContain("### Music");
    expect(sent[0]!.turns[1]!.content).not.toContain("### Voiceover");
    expect(made).toMatchObject({ status: "in_review", error: null, soundChangeable: true, changeSound: false });
    // What it wrote for the sound is no part of the clips' lines.
    expect(made.draft.text).toBe(LINES);
    expect(made.draft.sound).toEqual({ music: "on", mood: "soft piano, unhurried", voice: "off", script: null, language: null, voiceKey: null });
    // Two clips, then one piece of music as long as the video, asked with the mood and the rules of every piece of music.
    expect(kinds()).toEqual(["video", "video", "music"]);
    const music = media().requests[2]!;
    expect(music).toMatchObject({ model: SIMULATED_SOUND_MODELS.music, seconds: 10 });
    expect(music.prompt).toBe(`Background music for a short product video. Mood: soft piano, unhurried.\n${MUSIC_RULES}`);
    // Mixed onto the joined video where the provider still has it: nothing is sent up again.
    expect(media().mixes).toEqual([{ video: "ref", music: true, voice: false, seconds: 10 }]);
    // One row per call to the provider, each with its step; the mix, the call the video ended with, is the action's own row.
    expect((await steps()).filter((step) => step !== null).sort()).toEqual(["clip", "clip", "join", "music"]);
    expect(await steps()).toHaveLength(5);
    const video = await file(made.draft.fileId);
    expect(video).toMatchObject({ kind: "generated_video", sound: true, durationMs: 10_000 });
    // The video without its sound is a working file of the task: never listed among the workspace's files.
    const stored = await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: asked.taskId } });
    expect(stored.silentFileId).not.toBeNull();
    expect(stored.silentFileId).not.toBe(video.id);
    expect(await file(stored.silentFileId!)).toMatchObject({ sound: false, durationMs: 10_000 });
    expect((await file(stored.silentFileId!)).expiresAt).not.toBeNull();
    const listed = (await a.browser.get(`/v1/workspaces/${a.workspaceId}/files`).expect(200)).body.data.items.map((each: { id: string }) => each.id);
    expect(listed).not.toContain(stored.silentFileId);
    // One charge for all of it: the clips, the join, the music and the mix, with the text.
    const spent = before - (await balance(a.accountId));
    expect(spent).toBeGreaterThanOrEqual(2 * CLIP_CREDITS + JOIN_CREDITS + soundCredits({ music: true }));
    expect(made.draft.credits).toBe(spent);
  });

  it("a voiceover is off unless asked for; with no script the Videographer writes it to the video's length, in Egyptian Arabic, and it is shown with the draft", async () => {
    const a = await setUp(2);
    await both();
    const script = "هدية الشتا جاهزة. اطلبها النهارده.";
    const { asked, sent, made } = await make(a, { sound: { music: { on: true, mood: "Calm and warm" }, voice: { on: true } } }, `${LINES}\n\n### Voiceover\n${script}`);
    expect(asked.brief.video.sound).toEqual({ music: { on: true, mood: "Calm and warm" }, voice: { on: true, script: null, language: expect.stringMatching(/^(ar|en)$/), voice: null } });
    const told = sent[0]!.turns[1]!.content as string;
    expect(told).toContain("in this mood, which was decided: Calm and warm. Write nothing for it.");
    expect(told).toContain("### Voiceover");
    expect(told).toContain("The video is 10 seconds long, so the script is at most 130 characters");
    expect(made.status).toBe("in_review");
    expect(made.draft.text).toBe(LINES);
    const language = asked.brief.video.sound.voice.language as string;
    expect(made.draft.sound).toEqual({ music: "on", mood: "Calm and warm", voice: "on", script, language, voiceKey: expect.any(String) });
    expect(kinds().sort()).toEqual(["music", "speech", "video", "video"]);
    const speech = media().requests.find((request) => request.kind === "speech")!;
    expect(speech).toMatchObject({ model: SIMULATED_SOUND_MODELS.speech, text: script, language, voice: made.draft.sound.voiceKey });
    expect(media().requests.find((request) => request.kind === "music")!.prompt).toContain("Mood: Calm and warm.");
    expect(media().mixes).toEqual([{ video: "ref", music: true, voice: true, seconds: 10 }]);
    expect((await steps()).filter((step) => step !== null).sort()).toEqual(["clip", "clip", "join", "music", "voice"]);
    expect(await steps()).toHaveLength(6);
    expect(await file(made.draft.fileId)).toMatchObject({ sound: true });
  });

  it("the person's own script is spoken exactly as written, in the language and the voice they chose; one longer than the video holds, or a voice nobody has, is refused", async () => {
    const a = await setUp(2);
    await both();
    const script = "Our winter gift set is ready.  Order yours today!";
    const { asked, sent, made } = await make(a, { sound: { music: { on: false }, voice: { on: true, script, language: "en", voice: "adam" } } });
    expect(asked.brief.video.sound).toEqual({ music: { on: false, mood: "" }, voice: { on: true, script, language: "en", voice: "adam" } });
    // The Videographer writes no script, and is not shown the words: they are not its to change.
    const told = sent[0]!.turns[1]!.content as string;
    expect(told).toContain("Write no script.");
    expect(told).not.toContain("### Voiceover");
    expect(made.draft.sound).toEqual({ music: "off", mood: null, voice: "on", script, language: "en", voiceKey: "adam" });
    expect(media().requests.find((request) => request.kind === "speech")).toMatchObject({ text: script, language: "en", voice: "adam" });
    expect(kinds()).not.toContain("music");
    expect(media().mixes).toEqual([{ video: "ref", music: false, voice: true, seconds: 10 }]);

    const refused = async (voice: object) => (await a.browser.post(a.work, ask(a, { sound: { music: { on: true }, voice: { on: true, ...voice } } })).expect(400)).body;
    // Ten seconds hold 130 characters: the person's words are never cut, so more is refused.
    expect((await refused({ script: "x".repeat(131), language: "en" })).details).toEqual([{ field: "sound.voice.script", rule: "maxLength" }]);
    expect((await refused({ language: "en", voice: "nour" })).details).toEqual([{ field: "sound.voice.voice", rule: "isIn" }]);
    expect((await refused({ language: "fr" })).errorCode).toBe("validation_failed");
  });

  it("with music off and no voiceover the video is made as before: no sound is asked of anyone", async () => {
    const a = await setUp(2);
    await both();
    const { asked, sent, made } = await make(a, { sound: { music: { on: false }, voice: { on: false } } });
    expect(asked.brief.video.sound).toEqual({ music: { on: false, mood: "" }, voice: NO_VOICE });
    expect(sent[0]!.turns[1]!.content).not.toContain("[The video's sound]");
    expect(made.draft.sound).toEqual({ music: "off", mood: null, voice: "off", script: null, language: null, voiceKey: null });
    expect(kinds()).toEqual(["video", "video"]);
    expect(media().mixes).toEqual([]);
    expect(await file(made.draft.fileId)).toMatchObject({ sound: false });
    expect((await steps()).filter((step) => step !== null).sort()).toEqual(["clip", "clip"]);
    expect(await steps()).toHaveLength(3);
  });

  it("a video that loops starts with no music, since it plays muted where it is shown; music can still be asked for", async () => {
    const a = await setUp(1);
    await both();
    expect((await a.browser.post(a.work, ask(a, { loop: true })).expect(201)).body.data.brief.video.sound.music.on).toBe(false);
    expect((await a.browser.post(a.work, ask(a, { loop: true, sound: { music: { on: true }, voice: { on: false } } })).expect(201)).body.data.brief.video.sound.music.on).toBe(true);
  });

  it("with no music model the video is made without music and says so, never a failure; with no speech model a voiceover is not taken", async () => {
    const a = await setUp(2);
    // Nobody chose a model: music is asked for by default and cannot be made.
    const { made } = await make(a);
    expect(made).toMatchObject({ status: "in_review", error: null });
    expect(made.draft.sound).toMatchObject({ music: "unavailable", voice: "off" });
    expect(kinds()).toEqual(["video", "video"]);
    expect(media().mixes).toEqual([]);
    expect(await file(made.draft.fileId)).toMatchObject({ sound: false });
    // A voiceover is the person's choice, so asking for one that nobody can speak is said at once.
    const refused = (await a.browser.post(a.work, ask(a, { sound: { music: { on: true }, voice: { on: true } } })).expect(400)).body;
    expect(refused.details).toEqual([{ field: "sound.voice.on", rule: "unavailable" }]);
  });

  it("music that fails never fails the video: it is kept without it, says so, and the sound can be made again", async () => {
    const a = await setUp(2);
    await both();
    const { made } = await make(a, { sound: { music: { on: true, mood: "calm +failed" }, voice: { on: false } } });
    expect(made).toMatchObject({ status: "in_review", error: null, soundChangeable: true });
    expect(made.draft.sound).toMatchObject({ music: "failed", voice: "off" });
    expect(media().mixes).toEqual([]);
    expect(await file(made.draft.fileId)).toMatchObject({ sound: false });
  });

  it("changes the sound of a video in review without making its clips again: only the sound is made and charged", async () => {
    const a = await setUp(2);
    await both();
    const { asked, made: first } = await make(a, {}, `${LINES}\n\n### Music\nsoft piano`);
    const firstCalls = (await t.prisma.aiCall.count({ where: { action: "team.task" } }));
    media().requests.length = 0;
    media().mixes.length = 0;
    media().joins.length = 0;
    const before = await balance(a.accountId);

    const script = "هدية الشتا جاهزة.";
    const sound = { music: { on: true, mood: "Warm oud, slow" }, voice: { on: true, script, language: "ar", voice: "nour" } };
    const sentBack = (await a.browser.post(`${a.work}/${asked.taskId}/sound`, { sound }).expect(200)).body.data;
    expect(sentBack).toMatchObject({ status: "changes_requested", changeSound: true, soundChangeable: false });
    expect(sentBack.brief.video.sound).toEqual(sound);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);

    const second = await task(a, asked.taskId);
    expect(second).toMatchObject({ status: "in_review", changeSound: false, soundChangeable: true, draft: { version: 2, text: first.draft.text } });
    expect(second.draft.fileId).not.toBe(first.draft.fileId);
    expect(second.draft.sound).toEqual({ music: "on", mood: "Warm oud, slow", voice: "on", script, language: "ar", voiceKey: "nour" });
    // No clip, no join, and no text written: the script is the person's.
    expect(kinds().sort()).toEqual(["music", "speech"]);
    expect(media().joins).toEqual([]);
    expect(await t.prisma.aiCall.count({ where: { action: "team.task" } })).toBe(firstCalls);
    // The video without its sound is sent as it is kept, and mixed again.
    expect(media().mixes).toEqual([{ video: "bytes", music: true, voice: true, seconds: 10 }]);
    expect(await file(second.draft.fileId)).toMatchObject({ sound: true, durationMs: 10_000, width: 720, height: 1280 });
    // Charged for the music, the voice and the mix alone, under its own action.
    const spent = before - (await balance(a.accountId));
    expect(spent).toBe(soundCredits({ music: true, script }));
    expect(second.draft.credits).toBe(spent);
    expect(spent).toBeLessThan(CLIP_CREDITS);
    const calls = await t.prisma.aiCall.findMany({ where: { action: "team.video_sound" }, select: { step: true, status: true } });
    // Three calls: the music, the voice, and the mix it ended with.
    expect(calls.map((call) => call.step).filter((step) => step !== null).sort()).toEqual(["music", "voice"]);
    expect(calls).toHaveLength(3);
    expect(calls.every((call) => call.status === "complete")).toBe(true);

    // Both off: the next draft is the video with no sound, and nothing is charged.
    const quiet = await balance(a.accountId);
    media().requests.length = 0;
    await a.browser.post(`${a.work}/${asked.taskId}/sound`, { sound: { music: { on: false }, voice: { on: false } } }).expect(200);
    await runner().runWorkspace(a.workspaceId);
    const third = await task(a, asked.taskId);
    expect(third).toMatchObject({ status: "in_review", draft: { version: 3, credits: 0 } });
    expect(third.draft.sound).toMatchObject({ music: "off", voice: "off" });
    expect(await file(third.draft.fileId)).toMatchObject({ sound: false });
    expect(kinds()).toEqual([]);
    expect(await balance(a.accountId)).toBe(quiet);
  });

  it("a voiceover added to a video in review with no script is written by the Videographer, from the clips it made", async () => {
    const a = await setUp(2);
    await both();
    const { asked } = await make(a, { sound: { music: { on: false }, voice: { on: false } } });
    media().requests.length = 0;
    await a.browser.post(`${a.work}/${asked.taskId}/sound`, { sound: { music: { on: false }, voice: { on: true, language: "en" } } }).expect(200);
    const sent = writes("### Voiceover\nA slow morning, made for you.");
    await runner().runWorkspace(a.workspaceId);
    const told = sent[0]!.turns[1]!.content as string;
    expect(told).toContain("write no clip, no scene and no still");
    expect(told).toContain("### Clip 1\nSteam rises from the cup.");
    expect(told).toContain("in English, in one block");
    const again = await task(a, asked.taskId);
    expect(again.draft).toMatchObject({ version: 2, text: LINES, sound: { voice: "on", script: "A slow morning, made for you.", language: "en" } });
    expect(kinds()).toEqual(["speech"]);
  });

  it("the sound is changed only on a video in review whose video without sound is still kept, by those who can open the workspace", async () => {
    const a = await setUp(2);
    await both();
    const sound = { music: { on: true }, voice: { on: false } };
    const waiting = (await a.browser.post(a.work, ask(a)).expect(201)).body.data;
    expect((await a.browser.post(`${a.work}/${waiting.taskId}/sound`, { sound }).expect(409)).body.errorCode).toBe("task_not_in_review");
    writes(LINES);
    await runner().runWorkspace(a.workspaceId);
    expect((await a.browser.post(`${a.work}/00000000-0000-4000-8000-000000000000/sound`, { sound }).expect(404)).body.errorCode).toBe("not_found");
    const other = await fx.account("owner-2@example.test");
    expect((await other.browser.post(`${a.work}/${waiting.taskId}/sound`, { sound })).status).toBe(404);
    expect((await a.browser.post(`${a.work}/${waiting.taskId}/sound`, {}).expect(400)).body.errorCode).toBe("validation_failed");
    // Its working file is deleted with the temporary files: the sound can no longer be made alone, and the work says so.
    const stored = await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: waiting.taskId } });
    await t.prisma.workspaceFile.update({ where: { id: stored.silentFileId! }, data: { status: "failed" } });
    expect((await task(a, waiting.taskId)).soundChangeable).toBe(false);
    expect((await a.browser.post(`${a.work}/${waiting.taskId}/sound`, { sound }).expect(409)).body.errorCode).toBe("video_sound_unchangeable");
  });

  it("a storyboard stored before videos had sound reads as music on, except a video already made, which is the silent video it is", async () => {
    const a = await setUp(2);
    const strip = async (taskId: string) => {
      const row = await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: taskId } });
      const video = { ...(row.brief as { video: Record<string, unknown> }).video };
      delete video.sound;
      await t.prisma.campaignTask.update({ where: { id: taskId }, data: { brief: { video } as object } });
    };
    // Made before sound: its draft has none, and its storyboard says the silent video it is.
    const { asked: old } = await make(a, { sound: { music: { on: false }, voice: { on: false } } });
    await strip(old.taskId);
    await t.prisma.taskDraft.updateMany({ where: { taskId: old.taskId }, data: { sound: null as never } });
    const made = await task(a, old.taskId);
    expect(made.brief.video.sound).toEqual({ music: { on: false, mood: "" }, voice: NO_VOICE });
    expect(made.draft.sound).toBeNull();
    // Not made yet: it is made with today's default.
    const waiting = (await a.browser.post(a.work, ask(a)).expect(201)).body.data;
    await strip(waiting.taskId);
    expect((await task(a, waiting.taskId)).brief.video.sound).toEqual(MUSIC_ON);
    await both();
    writes(LINES);
    await runner().runWorkspace(a.workspaceId);
    expect((await task(a, waiting.taskId)).draft.sound).toMatchObject({ music: "on" });
  });
});
