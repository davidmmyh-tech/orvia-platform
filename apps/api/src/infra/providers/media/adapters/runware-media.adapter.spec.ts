import sharp from "sharp";
import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { describeMediaContract } from "../contract/media.contract";
import { type ImageRequest, looksLike, MediaErrorCode, type MediaInput } from "../media.port";
import { joinFilter, MIX, mixFilter, RUNWARE_DEFAULT_MEDIA_MODELS, RUNWARE_JOIN_MODEL, RUNWARE_MEDIA_API_URL, RUNWARE_MEDIA_CATALOG_URL, RunwareMediaModel } from "./runware-media.adapter";

const KEY = "test-runware-key-0123456789";
const IMAGE_SCHEMA = "https://runware.ai/docs/models/ideogram-4-6/schema.json";
const MODEL3D_SCHEMA = "https://runware.ai/docs/models/microsoft-trellis-2/schema.json";
const VIDEO_SCHEMA = "https://runware.ai/docs/models/minimax-h3-max-turbo/schema.json";
const MUSIC_SCHEMA = "https://runware.ai/docs/models/ace-step-v1-5-turbo/schema.json";
const SPEECH_SCHEMA = "https://runware.ai/docs/models/xai-tts/schema.json";
const TRANSCRIPT_SCHEMA = "https://runware.ai/docs/models/microsoft-mai-transcribe-2-5/schema.json";
/** As published 2026-12-26. */
const transcriptSchema = {
  info: { "x-pricing": { currency: "USD", rates: [{ amount: 0.00002975, unit: "durationSecond", display: "$0.107 per hour" }] } },
  components: { schemas: { RequestBody: { type: "array", items: { properties: { taskType: { const: "caption" }, model: {}, inputs: { properties: { audio: { type: "string" } } }, settings: { properties: { transcriptStyle: { type: "string", oneOf: [{ const: "verbatim" }, { const: "clean" }] } } } } } } } },
};

type Task = { taskType: string; taskUUID: string; model?: string; positivePrompt?: string; outputFormat?: string; speech?: { text?: string } } & Record<string, unknown>;

/** The catalog and schemas as Runware publishes them, cut down to what is read. */
const catalog = () => [
  { air: "a:text@1", name: "A Text Model", status: "live", capabilities: ["text-to-text"], schema: "https://runware.ai/docs/models/a-text/schema.json" },
  { air: "old:image@1", name: "Old Image Model", status: "deprecated", capabilities: ["text-to-image"], schema: IMAGE_SCHEMA },
  { air: "b:image@1", name: "B Image Model", status: "live", capabilities: ["image-to-image"], schema: IMAGE_SCHEMA },
  { air: RUNWARE_DEFAULT_MEDIA_MODELS.image, name: "Ideogram 4.6", creator: "Ideogram", status: "live", capabilities: ["text-to-image", "image-to-image", "edit"], schema: IMAGE_SCHEMA },
  { air: RUNWARE_DEFAULT_MEDIA_MODELS.model3d, name: "TRELLIS.2", creator: "Microsoft", status: "live", capabilities: ["image-to-3d"], schema: MODEL3D_SCHEMA },
  { air: RUNWARE_DEFAULT_MEDIA_MODELS.video, name: "Hailuo 3 Max Turbo", creator: "MiniMax", status: "live", capabilities: ["text-to-video", "image-to-video", "checkpoint"], schema: VIDEO_SCHEMA },
  { air: "words:video@1", name: "A Words-Only Video Model", status: "live", capabilities: ["text-to-video"], schema: VIDEO_SCHEMA },
  { air: RUNWARE_DEFAULT_MEDIA_MODELS.music, name: "ACE-Step v1.5 Turbo", creator: "ACE Studio", status: "live", capabilities: ["text-to-audio", "audio-to-audio"], schema: MUSIC_SCHEMA },
  { air: RUNWARE_DEFAULT_MEDIA_MODELS.speech, name: "xAI TTS", creator: "xAI", status: "live", capabilities: ["text-to-audio"], schema: SPEECH_SCHEMA },
  { air: RUNWARE_DEFAULT_MEDIA_MODELS.transcript, name: "MAI-Transcribe-2.5", creator: "Microsoft", status: "live", capabilities: ["audio-to-text", "caption", "checkpoint"], schema: TRANSCRIPT_SCHEMA },
  { air: "google:gemini@3.5-flash", name: "Gemini 3.5 Flash", creator: "Google", status: "live", capabilities: ["text-to-text", "image-to-text", "audio-to-text"], schema: "https://runware.ai/docs/models/google-gemini-3-5-flash/schema.json" },
  { air: "other:upscale@1", name: "An Upscaler", status: "live", capabilities: ["image-to-image", "upscale"], schema: "https://runware.ai/docs/models/an-upscaler/schema.json" },
];
const side = { type: "integer", minimum: 256, maximum: 4096, multipleOf: 32 };
const imageSchema = (pricing: object = {}, fields: object = {}) => ({
  info: {
    "x-pricing": {
      currency: "USD",
      rates: [
        { amount: 0.008, unit: "output", label: "Text to image · Very low · Up to 2K (4.19 MP)" },
        { amount: 0.03, unit: "output", label: "Text to image · Low · Up to 2K (4.19 MP)" },
        { amount: 0.06, unit: "output", label: "Text to image · Low · 4K (above 4.19 MP)" },
        { amount: 0.22, unit: "output", label: "Image to image · High · Up to 2K (4.19 MP)" },
      ],
      ...pricing,
    },
  },
  components: {
    schemas: {
      RequestBody: {
        items: {
          properties: {
            taskType: { const: "imageInference" },
            positivePrompt: {},
            width: side,
            height: side,
            outputFormat: { enum: ["JPG", "PNG", "WEBP"] },
            inputs: { properties: { referenceImages: { type: "array", maxItems: 5 } } },
            settings: { properties: { quality: { enum: ["very_low", "low", "medium", "high"] }, magicPrompt: {} } },
            ...fields,
          },
        },
      },
    },
  },
});
const model3dSchema = (pricing: object = {}, fields: object = {}) => ({
  info: { "x-pricing": { currency: "USD", measured: [{ configuration: "settings.resolution 512 · 1024×1024 input", price: 0.0193 }, { configuration: "1024×1024 input", price: 0.0298 }], ...pricing } },
  components: { schemas: { RequestBody: { items: { properties: { taskType: { const: "3dInference" }, outputFormat: { enum: ["GLB"] }, inputs: { properties: { image: {}, meshFile: {} } }, settings: { properties: { resolution: {} } }, ...fields } } } } },
});

/** A video model as Runware publishes one: a first frame, a length in whole seconds, resolutions, prices by the second. */
const videoSchema = (info: object = {}, fields: object = {}) => ({
  info: {
    "x-modes": [{ id: "text", inputs: [] }, { id: "first-frame", inputs: ["frameImages"], frames: ["first"] }, { id: "first-last-frames", inputs: ["frameImages"], frames: ["first", "last"] }],
    "x-pricing": { currency: "USD", rates: [{ amount: 0.04, unit: "durationSecond", label: "768p" }, { amount: 0.025, unit: "durationSecond", label: "480p" }] },
    ...info,
  },
  components: {
    schemas: {
      RequestBody: {
        items: {
          properties: {
            taskType: { const: "videoInference" },
            positivePrompt: {},
            width: { type: "integer" },
            height: { type: "integer" },
            resolution: { type: "string", enum: ["768p", "480p"] },
            duration: { type: "integer", default: 5, minimum: 5, maximum: 15 },
            outputFormat: { enum: ["MP4", "WEBM", "MOV"] },
            inputs: { properties: { frameImages: { type: "array", maxItems: 2 } } },
            settings: { properties: { promptExpansion: {} } },
            ...fields,
          },
        },
      },
    },
  },
});

/** A music model as Runware publishes one: asked in words for a length, told its vocals' language, priced by what measured runs cost. */
const musicSchema = (info: object = {}, fields: object = {}) => ({
  info: { "x-pricing": { currency: "USD", measured: [{ configuration: "duration 60 · steps 10", price: 0.00225 }, { configuration: "duration 300 · steps 10", price: 0.0045 }] }, ...info },
  components: {
    schemas: {
      RequestBody: {
        items: {
          properties: {
            taskType: { const: "audioInference" },
            positivePrompt: {},
            duration: { type: "number", default: 60, minimum: 30, maximum: 300, multipleOf: 0.1 },
            outputFormat: { enum: ["MP3", "WAV", "FLAC", "OGG"] },
            settings: { properties: { bpm: {}, lyrics: {}, vocalLanguage: { type: "string", enum: ["en", "ar", "unknown"] } } },
            ...fields,
          },
        },
      },
    },
  },
});
/** A speech model as Runware publishes one: a text, a voice of its list and a language, priced by the character. */
const speechSchema = (info: object = {}, speech: object = {}, fields: object = {}) => ({
  info: { "x-pricing": { currency: "USD", rates: [{ amount: 0.000015, unit: "character", display: "$0.000015 per character" }] }, ...info },
  components: {
    schemas: {
      RequestBody: {
        items: {
          properties: {
            taskType: { const: "audioInference" },
            speech: { properties: { text: { type: "string" }, voice: { type: "string", enum: ["carina", "orion"] }, language: { type: "string", enum: ["en", "ar-EG", "ar-SA", "fr"] }, ...speech } },
            outputFormat: { enum: ["MP3", "WAV", "FLAC", "OGG"] },
            ...fields,
          },
        },
      },
    },
  },
});

interface Fake {
  catalog?: unknown;
  videoSchema?: unknown;
  musicSchema?: unknown;
  speechSchema?: unknown;
  imageSchema?: unknown;
  model3dSchema?: unknown;
  /** Answers a new task with this instead of taking it. Called once per try. */
  submit?: (task: Task, tries: number) => Response | Error | null;
  /** Answers a look at a task with this; null: the usual answer. */
  look?: (task: Task | undefined, looks: number) => Response | Error | null;
  /** How many looks say `processing` before the result. */
  processing?: number;
  /** The row of a finished task, in place of the usual one. */
  row?: (task: Task) => object;
  /** The bytes at the file's address, in place of a real file. */
  file?: (task: Task | undefined) => Response;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const glb = () => Buffer.concat([Buffer.from("glTF"), Buffer.alloc(16)]);
const mp4 = () => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(12)]);
const mp3 = () => Buffer.concat([Buffer.from("ID3"), Buffer.alloc(16)]);

/**
 * An in-memory stand-in for Runware: tasks are taken and looked up by id as its documentation
 * shows, files are served from its own address, and the two public pages are there. It follows the
 * simulator's markers in the prompt.
 */
function fakeRunware(fake: Fake = {}) {
  const tasks = new Map<string, Task>();
  const submitted: Task[] = [];
  const looks = new Map<string, number>();
  const calls: Array<{ url: string; headers: Record<string, string>; task?: Task }> = [];
  let now = 0;

  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (url === RUNWARE_MEDIA_CATALOG_URL) return calls.push({ url, headers }), json(fake.catalog ?? catalog());
    if (url === IMAGE_SCHEMA) return calls.push({ url, headers }), json(fake.imageSchema ?? imageSchema());
    if (url === MODEL3D_SCHEMA) return calls.push({ url, headers }), json(fake.model3dSchema ?? model3dSchema());
    if (url === VIDEO_SCHEMA) return calls.push({ url, headers }), json(fake.videoSchema ?? videoSchema());
    if (url === MUSIC_SCHEMA) return calls.push({ url, headers }), json(fake.musicSchema ?? musicSchema());
    if (url === SPEECH_SCHEMA) return calls.push({ url, headers }), json(fake.speechSchema ?? speechSchema());
    if (url === TRANSCRIPT_SCHEMA) return calls.push({ url, headers }), json(transcriptSchema);
    if (url.startsWith("https://runware.ai/docs/")) return json({}, 404);

    if (url !== RUNWARE_MEDIA_API_URL) {
      calls.push({ url, headers });
      const task = [...tasks.values()].find((item) => url.includes(item.taskUUID));
      if (fake.file) return fake.file(task);
      if (task?.taskType === "3dInference") return new Response(new Uint8Array(glb()));
      if (task?.taskType === "videoInference" || task?.taskType === "tools") return new Response(new Uint8Array(mp4()));
      if (task?.taskType === "audioInference") return new Response(new Uint8Array(mp3()));
      const picture = sharp({ create: { width: 8, height: 8, channels: 3, background: "#336699" } });
      const format = task?.outputFormat;
      return new Response(new Uint8Array(await (format === "JPG" ? picture.jpeg() : format === "WEBP" ? picture.webp() : picture.png()).toBuffer()));
    }

    const [task] = JSON.parse(String(init?.body)) as Task[];
    calls.push({ url, headers, task });
    if (task!.taskType === "getResponse") {
      const asked = tasks.get(task!.taskUUID);
      const count = (looks.get(task!.taskUUID) ?? 0) + 1;
      looks.set(task!.taskUUID, count);
      const own = fake.look?.(asked, count);
      if (own instanceof Error) throw own;
      if (own) return own;
      if (!asked) return json({ errors: [{ code: "taskNotFound", taskUUID: task!.taskUUID }] }, 400);
      if (asked.positivePrompt?.includes("+failed")) return json({ data: [], errors: [{ code: "failedGeneration", status: "error", retryable: true, taskUUID: asked.taskUUID }] });
      if (count <= (fake.processing ?? 1)) return json({ data: [{ taskType: asked.taskType, taskUUID: asked.taskUUID, status: "processing", progress: 40 }] });
      const address = `https://im.runware.ai/image/os/a1/ws/2/ii/${asked.taskUUID}`;
      const sound = asked.taskType === "audioInference" ? { audioUUID: "u6", audioURL: `https://am.runware.ai/audio/os/a1/ws/2/ai/${asked.taskUUID}.mp3`, cost: asked.speech ? 0.00045 : 0.00225 } : null;
      const video =
        sound ?? (asked.taskType === "videoInference" ? { videoUUID: "u4", videoURL: `https://vm.runware.ai/video/os/a1/ws/2/vi/${asked.taskUUID}.mp4`, cost: 0.125 } : asked.taskType === "tools" ? { outputs: { files: [{ uuid: "u5", url: `https://vm.runware.ai/video/os/a1/ws/2/vi/${asked.taskUUID}.mp4` }] }, cost: 0.00335 } : null);
      const row = fake.row?.(asked) ?? (asked.taskType === "caption" ? { text: " words said in the test ", cost: 0.000474 } : null) ?? video ?? (asked.taskType === "3dInference" ? { outputs: { files: [{ role: "lowPoly", uuid: "u1", url: `${address}-low.glb` }, { uuid: "u2", url: `${address}.glb` }] }, cost: 0.0298 } : { imageUUID: "u3", imageURL: `${address}.png`, cost: 0.03 });
      return json({ data: [{ taskType: asked.taskType, taskUUID: asked.taskUUID, status: "success", ...row }] });
    }

    submitted.push(task!);
    const own = fake.submit?.(task!, submitted.length);
    if (own instanceof Error) {
      // The connection broke after Runware took the task, unless the test says it never arrived.
      if (own.message !== "never arrived") tasks.set(task!.taskUUID, task!);
      throw own;
    }
    if (own) return own;
    // A file handed over, or taken away: answered at once, as the documentation shows.
    if (task!.taskType === "mediaStorage") {
      return json({ data: [task!.operation === "upload" ? { taskType: "mediaStorage", taskUUID: task!.taskUUID, mediaUUID: `stored-${task!.taskUUID}`, mediaURL: `https://mm.runware.ai/media-storage/${task!.taskUUID}.mp4` } : { taskType: "mediaStorage", taskUUID: task!.taskUUID }] });
    }
    const prompt = task!.positivePrompt ?? task!.speech?.text ?? "";
    if (prompt.includes("+unavailable")) return json({ errors: [{ code: "serviceOverloaded", retryAfter: 1 }] }, 503);
    if (prompt.includes("+nofunds")) return json({ errors: [{ code: "insufficientCredits" }] }, 402);
    if (prompt.includes("+refused")) return json({ errors: [{ code: "rejectedContent", retryable: false, taskUUID: task!.taskUUID }] }, 400);
    if (tasks.has(task!.taskUUID)) return json({ errors: [{ code: "conflictTaskUUID", taskUUID: task!.taskUUID }] }, 400);
    tasks.set(task!.taskUUID, task!);
    return json({ data: [{ taskType: task!.taskType, taskUUID: task!.taskUUID }] });
  }) as typeof globalThis.fetch;

  const build = (log: ProviderLog = recordingLog(), waitMs?: number) =>
    new RunwareMediaModel({
      apiKey: KEY,
      log,
      fetch,
      now: () => now,
      sleep: async (ms) => {
        now += ms;
      },
      ...(waitMs ? { waitMs: { image: waitMs, model3d: waitMs, video: waitMs, join: waitMs, mix: waitMs, music: waitMs, speech: waitMs } } : {}),
    });
  return { build, submitted, calls, looks, tasks };
}

describeMediaContract("runware", (log) => fakeRunware().build(log));

const photo: MediaInput = { bytes: Buffer.from([1, 2, 3]), mimeType: "image/jpeg" };
async function ask(media: RunwareMediaModel, overrides: Partial<ImageRequest> = {}): Promise<ImageRequest> {
  const facts = await media.facts(RUNWARE_DEFAULT_MEDIA_MODELS.image);
  return { model: facts.model, profile: facts.profile, prompt: "a paper cup on a table", width: 1024, height: 1024, format: "png", ...overrides };
}

describe("RunwareMediaModel: a recording written down", () => {
  it("hands the recording over, asks for clean words, and takes it away again, also when it fails", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const model = RUNWARE_DEFAULT_MEDIA_MODELS.transcript;
    const { profile } = await media.facts(model);
    const audio = { bytes: Buffer.from([1, 2, 3]), mimeType: "audio/webm" };
    expect(await media.transcribe({ model, profile, audio })).toMatchObject({ text: "words said in the test", costMicroUsd: 474 });
    const [upload, task, away] = runware.submitted;
    expect(upload).toMatchObject({ taskType: "mediaStorage", operation: "upload", media: "data:audio/webm;base64,AQID" });
    expect(task).toMatchObject({ taskType: "caption", model, settings: { transcriptStyle: "clean" }, includeCost: true });
    expect(away).toMatchObject({ taskType: "mediaStorage", operation: "delete", media: `stored-${upload!.taskUUID}` });

    const failing = fakeRunware({ look: (asked) => json({ data: [], errors: [{ code: "failedGeneration", status: "error", taskUUID: asked!.taskUUID }] }) });
    await expect(failing.build().transcribe({ model, profile, audio })).rejects.toMatchObject({ errorCode: MediaErrorCode.generationFailed });
    expect(failing.submitted.at(-1)).toMatchObject({ taskType: "mediaStorage", operation: "delete" });
  });

  it("offers only models made to write recordings down, never a chat model that also hears", async () => {
    const media = fakeRunware().build();
    expect((await media.models("transcript")).map((option) => option.model)).toEqual([RUNWARE_DEFAULT_MEDIA_MODELS.transcript]);
    await expect(media.facts("google:gemini@3.5-flash")).rejects.toMatchObject({ errorCode: MediaErrorCode.modelMissing });
  });
});

describe("RunwareMediaModel: the task", () => {
  it("sends one task to run on its own, with its cost asked for and a short life for the file", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const result = await media.generateImage(await ask(media, { quality: "low", inputs: [photo], format: "webp" }));

    expect(runware.submitted).toHaveLength(1);
    expect(runware.submitted[0]).toEqual({
      taskType: "imageInference",
      taskUUID: result.taskId,
      model: RUNWARE_DEFAULT_MEDIA_MODELS.image,
      positivePrompt: "a paper cup on a table",
      width: 1024,
      height: 1024,
      inputs: { referenceImages: ["data:image/jpeg;base64,AQID"] },
      settings: { quality: "low" },
      outputFormat: "WEBP",
      outputType: "URL",
      numberResults: 1,
      includeCost: true,
      deliveryMethod: "async",
      ttl: 600,
    });
    // 0.03 US dollars, as whole micro-dollars.
    expect(result.costMicroUsd).toBe(30_000);
    expect(looksLike(result.file.bytes, "webp")).toBe(true);
  });

  it("sends the key to the API only: not to the public pages, not to the file's address, not to the logs", async () => {
    const log = recordingLog();
    const runware = fakeRunware();
    const media = runware.build(log);
    await media.generateImage(await ask(media));
    for (const call of runware.calls) expect(call.headers.authorization).toBe(call.url === RUNWARE_MEDIA_API_URL ? `Bearer ${KEY}` : undefined);
    expect(log.text()).not.toContain(KEY);
    expect(log.text()).not.toContain("paper cup");
  });

  it("leaves out what the model does not take, and refuses a request it cannot build", async () => {
    const runware = fakeRunware({ imageSchema: imageSchema({}, { inputs: undefined, settings: { properties: {} }, outputFormat: { enum: ["JPG", "PNG"] } }) });
    const media = runware.build();
    await media.generateImage(await ask(media, { quality: "low" }));
    expect(runware.submitted[0]).not.toHaveProperty("settings");
    expect(runware.submitted[0]).not.toHaveProperty("inputs");

    await expect(media.generateImage(await ask(media, { inputs: [photo] }))).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "inputs" });
    await expect(media.generateImage(await ask(media, { format: "webp" }))).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "format" });
    await expect(media.generateImage({ ...(await ask(media)), profile: { kind: "model3d" } })).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "profile" });
    expect(runware.submitted).toHaveLength(1);
  });

  it("makes a 3D model from one photo, and takes the main file, not an extra", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const facts = await media.facts(RUNWARE_DEFAULT_MEDIA_MODELS.model3d);
    const result = await media.generate3d({ model: facts.model, profile: facts.profile, prompt: "ignored: this model takes no words", inputs: [photo, photo], materials: true });

    expect(runware.submitted[0]).toEqual({ taskType: "3dInference", taskUUID: result.taskId, model: facts.model, inputs: { image: "data:image/jpeg;base64,AQID" }, outputFormat: "GLB", outputType: "URL", numberResults: 1, includeCost: true, deliveryMethod: "async", ttl: 600 });
    expect(runware.calls.at(-1)!.url).toBe(`https://im.runware.ai/image/os/a1/ws/2/ii/${result.taskId}.glb`);
    expect(result.costMicroUsd).toBe(29_800);
  });

  it("sends several photos, words and materials to a 3D model that takes them", async () => {
    const runware = fakeRunware({ model3dSchema: model3dSchema({}, { positivePrompt: {}, inputs: { properties: { images: { type: "array", maxItems: 8 } } }, settings: { properties: { pbr: { type: "boolean" } } } }) });
    const media = runware.build();
    const facts = await media.facts(RUNWARE_DEFAULT_MEDIA_MODELS.model3d);
    expect(facts).toMatchObject({ maxInputs: 8, takesPrompt: true, materials: true });
    await media.generate3d({ model: facts.model, profile: facts.profile, prompt: "a paper cup", inputs: [photo, photo], materials: true });
    expect(runware.submitted[0]).toMatchObject({ positivePrompt: "a paper cup", inputs: { images: ["data:image/jpeg;base64,AQID", "data:image/jpeg;base64,AQID"] }, settings: { pbr: true } });

    await expect(media.generate3d({ model: facts.model, profile: facts.profile })).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "nothing_to_make" });
  });

  it("asks for a preview with a model's cheapest settings and for the full file with its detailed ones, with the same seed", async () => {
    const make = async (settings: object, fields: object = {}) => {
      const runware = fakeRunware({ model3dSchema: model3dSchema({}, { ...fields, settings: { properties: settings } }) });
      const media = runware.build();
      const facts = await media.facts(RUNWARE_DEFAULT_MEDIA_MODELS.model3d);
      for (const detail of ["preview", "full"] as const) await media.generate3d({ model: facts.model, profile: facts.profile, inputs: [photo], detail, seed: 70_000 });
      return runware.submitted as Array<{ settings?: object; seed?: number }>;
    };
    // A resolution and a texture size given as a range: the smallest, then the largest (textures stop at 4K). Seeds are kept within what every model takes.
    const ranged = await make({ resolution: { enum: [512, 1024, 1536] }, textureSize: { type: "integer", minimum: 1024, maximum: 8192 } }, { seed: { type: "integer" } });
    expect(ranged.map((task) => task.settings)).toEqual([{ resolution: 512, textureSize: 1024 }, { resolution: 1536, textureSize: 4096 }]);
    expect(ranged.map((task) => task.seed)).toEqual([4_466, 4_466]);
    // Switches and named qualities: no texture and no materials for the preview; both, detailed, for the full file.
    const switched = await make({ texture: { type: "boolean" }, pbr: { type: "boolean" }, geometryQuality: { enum: ["standard", "detailed"] }, textureQuality: { enum: ["fast", "standard", "detailed", "extreme"] }, textureSize: { enum: ["2048", "4096", "8192"] } });
    expect(switched.map((task) => task.settings)).toEqual([
      { texture: false, pbr: false, geometryQuality: "standard", textureQuality: "fast" },
      { texture: true, pbr: true, geometryQuality: "detailed", textureQuality: "detailed", textureSize: "4096" },
    ]);
    expect(switched[0]).not.toHaveProperty("seed");
    // A kind of run, or geometry alone.
    expect((await make({ generateType: { enum: ["Normal", "Geometry"] }, geometryOnly: { type: "boolean" } })).map((task) => task.settings)).toEqual([
      { geometryOnly: true, generateType: "Geometry" },
      { geometryOnly: false, generateType: "Normal" },
    ]);
    // A model with none of these makes the same file for both, and a profile kept before they were read still works.
    const runware = fakeRunware({ model3dSchema: model3dSchema({}, { settings: { properties: {} } }) });
    const media = runware.build();
    const facts = await media.facts(RUNWARE_DEFAULT_MEDIA_MODELS.model3d);
    const old = Object.fromEntries(Object.entries(facts.profile).filter(([name]) => !["preview", "full", "seed"].includes(name)));
    await media.generate3d({ model: facts.model, profile: old, inputs: [photo], detail: "full", seed: 3 });
    expect(runware.submitted[0]).not.toHaveProperty("settings");
  });
});

describe("RunwareMediaModel: waiting for a task", () => {
  it("looks the task up until it is done", async () => {
    const runware = fakeRunware({ processing: 6 });
    const media = runware.build();
    const result = await media.generateImage(await ask(media));
    expect(runware.looks.get(result.taskId)).toBe(7);
    expect(runware.submitted).toHaveLength(1);
  });

  it("sends the same id again when Runware says it did not take the task", async () => {
    const log = recordingLog();
    const runware = fakeRunware({ submit: (_task, tries) => (tries === 1 ? json({ errors: [{ code: "inferenceRateLimitExceeded" }] }, 429) : tries === 2 ? json({ errors: [{ code: "serviceOverloaded" }] }, 503) : null) });
    const media = runware.build(log);
    const result = await media.generateImage(await ask(media));
    expect(runware.submitted.map((task) => task.taskUUID)).toEqual([result.taskId, result.taskId, result.taskId]);
    expect(log.lines.filter((line) => line.level === "warn")).toHaveLength(2);
  });

  it("gives up after three tries that Runware did not take", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    await expect(media.generateImage(await ask(media, { prompt: "a cup +unavailable" }))).rejects.toMatchObject({ errorCode: "provider_status_503" });
    expect(runware.submitted).toHaveLength(3);
  });

  it("never sends a task again when the answer to sending it was lost: it looks it up", async () => {
    const runware = fakeRunware({ submit: () => new TypeError("fetch failed") });
    const media = runware.build();
    const result = await media.generateImage(await ask(media));
    expect(runware.submitted).toHaveLength(1);
    expect(result.costMicroUsd).toBe(30_000);
  });

  it("takes a task as lost when Runware does not know it after a few looks", async () => {
    const runware = fakeRunware({ submit: () => new TypeError("never arrived") });
    const media = runware.build();
    await expect(media.generateImage(await ask(media))).rejects.toMatchObject({ errorCode: ProviderErrorCode.unreachable, vendorCode: "task_not_taken", retryable: false });
    expect(runware.submitted).toHaveLength(1);
    expect([...runware.looks.values()]).toEqual([4]);
  });

  it("takes a task Runware already has under the id as running", async () => {
    const runware = fakeRunware({
      submit: (task) => {
        runware.tasks.set(task.taskUUID, task);
        return json({ errors: [{ code: "conflictTaskUUID", taskUUID: task.taskUUID }] }, 400);
      },
    });
    const media = runware.build();
    await expect(media.generateImage(await ask(media))).resolves.toMatchObject({ costMicroUsd: 30_000 });
  });

  it("keeps looking through a look that fails, and stops when the time allowed has passed", async () => {
    const flaky = fakeRunware({ look: (_task, looks) => (looks === 1 ? new TypeError("fetch failed") : looks === 2 ? json({ errors: [{ code: "serviceOverloaded" }] }, 503) : null), processing: 3 });
    const media = flaky.build();
    await expect(media.generateImage(await ask(media))).resolves.toMatchObject({ costMicroUsd: 30_000 });

    const slow = fakeRunware({ processing: 1_000 });
    const waiting = slow.build(recordingLog(), 60_000);
    await expect(waiting.generateImage(await ask(waiting))).rejects.toMatchObject({ errorCode: MediaErrorCode.generationTimedOut, retryable: false });
    expect(slow.submitted).toHaveLength(1);
  });

  it("stops looking when the key or the balance is refused", async () => {
    const runware = fakeRunware({ look: () => json({ errors: [{ code: "invalidApiKey" }] }, 401) });
    const media = runware.build();
    await expect(media.generateImage(await ask(media))).rejects.toMatchObject({ errorCode: ProviderErrorCode.authFailed });
  });

  it("names what Runware refused: the content, or a picture that was sent", async () => {
    const content = fakeRunware({ look: (task) => json({ errors: [{ code: "rejectedContent", taskUUID: task!.taskUUID }] }) });
    const first = content.build();
    await expect(first.generateImage(await ask(first))).rejects.toBeInstanceOf(ProviderRejected);

    const input = fakeRunware({ submit: (task) => json({ errors: [{ code: "invalidMedia", parameter: "inputs.referenceImages", taskUUID: task.taskUUID }] }, 400) });
    const second = input.build();
    await expect(second.generateImage(await ask(second, { inputs: [photo] }))).rejects.toMatchObject({ errorCode: MediaErrorCode.inputRejected });

    const bug = fakeRunware({ submit: () => json({ errors: [{ code: "invalidValue", parameter: "width" }] }, 400) });
    const third = bug.build();
    await expect(third.generateImage(await ask(third))).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "invalidValue" });
  });
});

describe("RunwareMediaModel: the file", () => {
  it("fetches a file from Runware's own addresses only", async () => {
    for (const imageURL of ["https://example.com/a.png", "http://im.runware.ai/a.png", "https://runware.ai.example.com/a.png", "not an address"]) {
      const runware = fakeRunware({ row: () => ({ imageURL, cost: 0.03 }) });
      const media = runware.build();
      await expect(media.generateImage(await ask(media))).rejects.toBeInstanceOf(ProviderUnavailable);
      expect(runware.calls.some((call) => call.url === imageURL)).toBe(false);
    }
  });

  it("refuses a file that is not what was asked for, or has no address", async () => {
    const wrong = fakeRunware({ file: () => new Response("<html>not a picture</html>") });
    const first = wrong.build();
    await expect(first.generateImage(await ask(first))).rejects.toMatchObject({ errorCode: MediaErrorCode.badFile, vendorCode: "format" });

    const none = fakeRunware({ row: () => ({ cost: 0.03, imageURL: undefined, status: "success" }) });
    const second = none.build();
    await expect(second.generateImage(await ask(second))).rejects.toMatchObject({ errorCode: ProviderErrorCode.badResponse });
  });

  it("fetches again when the file's address fails, up to three times", async () => {
    let fetches = 0;
    const runware = fakeRunware({ file: () => ((fetches += 1) < 3 ? new Response("", { status: 503 }) : new Response(new Uint8Array(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])))) });
    const media = runware.build();
    await expect(media.generateImage(await ask(media))).resolves.toMatchObject({ costMicroUsd: 30_000 });
    expect(fetches).toBe(3);

    const gone = fakeRunware({ file: () => new Response("", { status: 404 }) });
    const second = gone.build();
    await expect(second.generateImage(await ask(second))).rejects.toMatchObject({ errorCode: "provider_status_404" });
  });

  it("reports no cost when Runware gives none", async () => {
    const runware = fakeRunware({ row: (task) => ({ imageURL: `https://im.runware.ai/x/${task.taskUUID}.png` }) });
    const media = runware.build();
    await expect(media.generateImage(await ask(media))).resolves.toMatchObject({ costMicroUsd: null });
  });
});

describe("RunwareMediaModel: a model's prices and what it takes", () => {
  it("reads the prices with what narrows each: text or pictures, the quality, the size", async () => {
    const facts = await fakeRunware().build().facts(RUNWARE_DEFAULT_MEDIA_MODELS.image);
    expect(facts).toMatchObject({ kind: "image", qualities: ["very_low", "low", "medium", "high"], size: { min: 256, max: 4096, step: 32 }, maxInputs: 5, takesPrompt: true, materials: false });
    expect(facts.prices.map(({ microUsd, mode, quality, maxMegapixels, aboveMegapixels }) => ({ microUsd, mode, quality, maxMegapixels, aboveMegapixels }))).toEqual([
      { microUsd: 8_000, mode: "text", quality: "very_low", maxMegapixels: 4.19, aboveMegapixels: null },
      { microUsd: 30_000, mode: "text", quality: "low", maxMegapixels: 4.19, aboveMegapixels: null },
      { microUsd: 60_000, mode: "text", quality: "low", maxMegapixels: null, aboveMegapixels: 4.19 },
      { microUsd: 220_000, mode: "image", quality: "high", maxMegapixels: 4.19, aboveMegapixels: null },
    ]);
    expect(facts.prices.every((price) => price.unit === "output" && !price.extra && !price.measured)).toBe(true);
  });

  it("reads extras, prices per picture sent and per megapixel, and keeps a label it does not understand as words only", async () => {
    const rates = [
      { amount: 0.225, unit: "output", label: "Geometry" },
      { amount: 0.15, unit: "output", label: "PBR", addon: true },
      { amount: 0.01, unit: "inputImage", label: "Each reference image", after: 4 },
      { amount: 0.02, unit: "outputMegapixel", label: "2K (1 to 4 MP)" },
    ];
    const facts = await fakeRunware({ imageSchema: imageSchema({ rates }) }).build().facts(RUNWARE_DEFAULT_MEDIA_MODELS.image);
    expect(facts.prices).toEqual([
      expect.objectContaining({ microUsd: 225_000, unit: "output", extra: false, label: "Geometry", mode: null, quality: null }),
      expect.objectContaining({ microUsd: 150_000, unit: "output", extra: true, label: "PBR" }),
      expect.objectContaining({ microUsd: 10_000, unit: "input", after: 4 }),
      expect.objectContaining({ microUsd: 20_000, unit: "megapixel", aboveMegapixels: 1, maxMegapixels: 4 }),
    ]);
  });

  it("reads what measured runs cost for a model billed by the time it takes", async () => {
    const measured = [{ configuration: "512×512 · steps 16", price: 0.0012 }, { configuration: "1024×1024 · steps 16", price: 0.0024 }];
    const image = await fakeRunware({ imageSchema: imageSchema({ rates: undefined, measured }) }).build().facts(RUNWARE_DEFAULT_MEDIA_MODELS.image);
    expect(image.prices).toEqual([expect.objectContaining({ microUsd: 1_200, measured: true, megapixels: 0.262144 }), expect.objectContaining({ microUsd: 2_400, measured: true, megapixels: 1.048576 })]);

    // The size of the photo sent is not the size of what is made.
    const model3d = await fakeRunware().build().facts(RUNWARE_DEFAULT_MEDIA_MODELS.model3d);
    expect(model3d).toMatchObject({ kind: "model3d", qualities: [], size: null, maxInputs: 1, takesPrompt: false, materials: false });
    expect(model3d.prices).toEqual([expect.objectContaining({ microUsd: 19_300, measured: true, megapixels: null }), expect.objectContaining({ microUsd: 29_800, measured: true, megapixels: null })]);
  });

  it("refuses a model a hold cannot cover, or that does not make what is asked", async () => {
    const missing = (fake: Fake, model = RUNWARE_DEFAULT_MEDIA_MODELS.image) => expect(fakeRunware(fake).build().facts(model)).rejects.toMatchObject({ errorCode: MediaErrorCode.modelMissing });
    await missing({ imageSchema: imageSchema({ basis: "passthrough" }) });
    await missing({ imageSchema: imageSchema({ rates: [{ amount: 0.000001, unit: "inputToken" }] }) });
    await missing({ imageSchema: imageSchema({ rates: [{ amount: 0.01, unit: "inputImage" }] }) });
    await missing({ imageSchema: imageSchema({ rates: undefined }) });
    await missing({ imageSchema: imageSchema({}, { taskType: { const: "upscale" } }) });
    await missing({ imageSchema: imageSchema({}, { outputFormat: { enum: ["SVG"] } }) });
    await missing({}, "old:image@1");
    await missing({}, "a:text@1");
    await missing({}, "nobody:nothing@0");
  });

  it("fails with ProviderUnavailable when the pages cannot be read, and reads a schema from Runware's pages only", async () => {
    await expect(fakeRunware({ catalog: "not a list" }).build().models("image")).rejects.toBeInstanceOf(ProviderUnavailable);
    const elsewhere = catalog().map((entry) => ({ ...entry, schema: "https://example.com/schema.json" }));
    await expect(fakeRunware({ catalog: elsewhere }).build().facts(RUNWARE_DEFAULT_MEDIA_MODELS.image)).rejects.toMatchObject({ errorCode: ProviderErrorCode.badResponse });
  });

  it("lists live models of the kind asked, by name", async () => {
    const media = fakeRunware().build();
    expect(await media.models("image")).toEqual([
      { model: "other:upscale@1", name: "An Upscaler", creator: null, kind: "image" },
      { model: "b:image@1", name: "B Image Model", creator: null, kind: "image" },
      { model: RUNWARE_DEFAULT_MEDIA_MODELS.image, name: "Ideogram 4.6", creator: "Ideogram", kind: "image" },
    ]);
    expect(await media.models("model3d")).toEqual([{ model: RUNWARE_DEFAULT_MEDIA_MODELS.model3d, name: "TRELLIS.2", creator: "Microsoft", kind: "model3d" }]);
  });
});

describe("RunwareMediaModel: a video", () => {
  const frame: MediaInput = { bytes: Buffer.from([1, 2, 3]), mimeType: "image/jpeg" };
  const VIDEO = RUNWARE_DEFAULT_MEDIA_MODELS.video;

  it("sends a clip's first frame, its seconds and its resolution, with no size, and keeps its address open for the join", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const facts = await media.facts(VIDEO);
    const result = await media.generateVideo({ model: VIDEO, profile: facts.profile, prompt: "the cup turns slowly", input: frame, seconds: 5, resolution: "768p" });

    expect(runware.submitted).toEqual([
      {
        taskType: "videoInference",
        taskUUID: result.taskId,
        model: VIDEO,
        positivePrompt: "the cup turns slowly",
        duration: 5,
        resolution: "768p",
        inputs: { frameImages: [{ image: "data:image/jpeg;base64,AQID", frame: "first" }] },
        outputFormat: "MP4",
        outputType: "URL",
        numberResults: 1,
        includeCost: true,
        deliveryMethod: "async",
        ttl: 7200,
      },
    ]);
    expect(looksLike(result.file.bytes, "mp4")).toBe(true);
    expect(result.costMicroUsd).toBe(125_000);
    expect(result.ref).toBe(`https://vm.runware.ai/video/os/a1/ws/2/vi/${result.taskId}.mp4`);
  });

  it("tells a model that can add sound not to, and leaves the resolution to a model that names none", async () => {
    const runware = fakeRunware({ videoSchema: videoSchema({}, { resolution: undefined, settings: { properties: { audio: { type: "boolean", default: true } } } }) });
    const media = runware.build();
    const facts = await media.facts(VIDEO);
    expect(facts.qualities).toEqual([]);
    await media.generateVideo({ model: VIDEO, profile: facts.profile, prompt: "the cup turns", input: frame, seconds: 5, resolution: "768p" });
    expect(runware.submitted[0]).toMatchObject({ settings: { audio: false } });
    expect(runware.submitted[0]).not.toHaveProperty("resolution");
    expect(runware.submitted[0]).not.toHaveProperty("width");
  });

  it("refuses a clip it cannot build: another kind's profile, or seconds that are not whole", async () => {
    const media = fakeRunware().build();
    const facts = await media.facts(VIDEO);
    const ask = { model: VIDEO, profile: facts.profile, prompt: "the cup turns", input: frame, seconds: 5 };
    await expect(media.generateVideo({ ...ask, profile: { kind: "image", inputs: null, formats: ["PNG"] } })).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "profile" });
    await expect(media.generateVideo({ ...ask, seconds: 2.5 })).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "seconds" });
  });

  it("joins clips with Runware's own tool: each scaled to the size, in order, silent, ready to play as it loads", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const refs = ["https://vm.runware.ai/video/a.mp4", "https://vm.runware.ai/video/b.mp4", "https://vm.runware.ai/video/c.mp4"];
    const result = await media.joinVideos({ refs, width: 721, height: 1280 });

    expect(runware.submitted).toEqual([
      {
        taskType: "tools",
        taskUUID: result.taskId,
        model: RUNWARE_JOIN_MODEL,
        inputs: { media: refs.map((url) => ({ url })) },
        settings: {
          // An odd side is brought down to the even one below it.
          filterComplex: "[0:v]scale=720:1280,setsar=1,fps=24[v0];[1:v]scale=720:1280,setsar=1,fps=24[v1];[2:v]scale=720:1280,setsar=1,fps=24[v2];[v0][v1][v2]concat=n=3:v=1:a=0[v]",
          maps: ["[v]"],
          outputOptions: ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an"],
        },
        outputFormat: "MP4",
        includeCost: true,
        deliveryMethod: "async",
        // Kept open as long as a clip: sound is mixed onto it from this address.
        ttl: 7200,
      },
    ]);
    expect(looksLike(result.file.bytes, "mp4")).toBe(true);
    expect(result.file).toMatchObject({ mimeType: "video/mp4", extension: "mp4" });
    // 0.00335 US dollars, rounded up to whole micro-dollars.
    expect(result.costMicroUsd).toBe(3_350);
    expect(result.ref).toBe(`https://vm.runware.ai/video/os/a1/ws/2/vi/${result.taskId}.mp4`);
  });

  it("writes a video a page's scroll moves through with every picture whole, one clip alone too; and gives a clip its last picture", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    await media.joinVideos({ refs: ["https://vm.runware.ai/video/a.mp4"], width: 1600, height: 900, scrub: true });
    expect(runware.submitted[0]).toMatchObject({ settings: { filterComplex: "[0:v]scale=1600:900,setsar=1,fps=12[v]", outputOptions: ["-c:v", "libx264", "-g", "1", "-bf", "0", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an"] } });
    const facts = await media.facts(VIDEO);
    expect(facts.lastFrame).toBe(true);
    await media.generateVideo({ model: VIDEO, profile: facts.profile, prompt: "the lid lifts", input: frame, last: frame, seconds: 5 });
    expect(runware.submitted.at(-1)).toMatchObject({ inputs: { frameImages: [{ frame: "first" }, { frame: "last" }] } });
    await expect(media.generateVideo({ model: VIDEO, profile: { ...facts.profile, lastFrame: false }, prompt: "the lid lifts", input: frame, last: frame, seconds: 5 })).rejects.toMatchObject({ vendorCode: "last" });
  });

  it("puts a picture over the clips and a still after them in the same join: both handed to Runware's storage, and taken away after", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const refs = ["https://vm.runware.ai/video/a.mp4", "https://vm.runware.ai/video/b.mp4"];
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from([1])]);
    await media.joinVideos({ refs, width: 720, height: 1280, overlay: { bytes: png, mimeType: "image/png" }, ending: { picture: { bytes: png, mimeType: "image/png" }, seconds: 3 } });

    const [over, card, join, ...after] = runware.submitted;
    expect(over).toMatchObject({ taskType: "mediaStorage", operation: "upload", media: `data:image/png;base64,${png.toString("base64")}` });
    expect(card).toMatchObject({ taskType: "mediaStorage", operation: "upload" });
    expect(join).toMatchObject({
      taskType: "tools",
      inputs: { media: [...refs.map((url) => ({ url })), { url: `https://mm.runware.ai/media-storage/${over!.taskUUID}.mp4` }, { url: `https://mm.runware.ai/media-storage/${card!.taskUUID}.mp4`, options: ["-loop", "1", "-t", "3"] }] },
      settings: {
        filterComplex: "[0:v]scale=720:1280,setsar=1,fps=24[v0];[1:v]scale=720:1280,setsar=1,fps=24[v1];[v0][v1]concat=n=2:v=1:a=0[j];[j][2:v]overlay=0:0[o];[3:v]scale=720:1280,setsar=1,fps=24[e];[o][e]concat=n=2:v=1:a=0[v]",
        maps: ["[v]"],
        outputOptions: ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an"],
      },
    });
    expect(after.map((task) => task.operation)).toEqual(["delete", "delete"]);

    // Refused before anything is sent: an overlay that is no PNG, an ending of no whole length.
    const none = fakeRunware();
    await expect(none.build().joinVideos({ refs, width: 720, height: 1280, overlay: { bytes: Buffer.from("words"), mimeType: "image/png" } })).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "marks" });
    await expect(none.build().joinVideos({ refs, width: 720, height: 1280, ending: { picture: { bytes: png, mimeType: "image/png" }, seconds: 2.5 } })).rejects.toMatchObject({ vendorCode: "marks" });
    expect(none.submitted).toHaveLength(0);
  });

  it("joins first and marks after when the clips and the marks are more than the tool's ten inputs", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const refs = Array.from({ length: 9 }, (_, index) => `https://vm.runware.ai/video/${String(index)}.mp4`);
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from([1])]);
    const result = await media.joinVideos({ refs, width: 720, height: 1280, overlay: { bytes: png, mimeType: "image/png" }, ending: { picture: { bytes: png, mimeType: "image/png" }, seconds: 3 } });
    const tools = runware.submitted.filter((task) => task.taskType === "tools");
    expect(tools).toHaveLength(2);
    expect((tools[0]!.inputs as { media: unknown[] }).media).toHaveLength(9);
    expect((tools[1]!.inputs as { media: Array<{ url: string }> }).media).toHaveLength(3);
    expect((tools[1]!.inputs as { media: Array<{ url: string }> }).media[0]!.url).toBe(`https://vm.runware.ai/video/os/a1/ws/2/vi/${String(tools[0]!.taskUUID)}.mp4`);
    // Both calls are paid for.
    expect(result.costMicroUsd).toBe(6_700);
  });

  it("hands its tool only addresses of Runware's own, and sends nothing otherwise", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const own = "https://vm.runware.ai/video/a.mp4";
    for (const other of ["https://example.com/a.mp4", "http://vm.runware.ai/video/a.mp4", "https://runware.ai.example.com/a.mp4", "simulated-clip:1"]) {
      await expect(media.joinVideos({ refs: [own, other], width: 720, height: 1280 })).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "ref" });
    }
    await expect(media.joinVideos({ refs: [own], width: 720, height: 1280 })).rejects.toMatchObject({ vendorCode: "refs" });
    await expect(media.joinVideos({ refs: [own, own], width: 0, height: 1280 })).rejects.toMatchObject({ vendorCode: "size" });
    expect(runware.submitted).toHaveLength(0);
  });

  it("waits twenty minutes for a clip and ten for a join, unless told otherwise", async () => {
    const stuck: Fake = { look: (task) => (task ? json({ data: [{ taskType: task.taskType, taskUUID: task.taskUUID, status: "processing" }] }) : null) };
    const slow = fakeRunware(stuck);
    const media = slow.build();
    const facts = await media.facts(VIDEO);
    await expect(media.generateVideo({ model: VIDEO, profile: facts.profile, prompt: "the cup turns", input: frame, seconds: 5 })).rejects.toMatchObject({ errorCode: MediaErrorCode.generationTimedOut });
    const clipLooks = slow.calls.filter((call) => call.task?.taskType === "getResponse").length;
    await expect(media.joinVideos({ refs: ["https://vm.runware.ai/a.mp4", "https://vm.runware.ai/b.mp4"], width: 720, height: 1280 })).rejects.toMatchObject({ errorCode: MediaErrorCode.generationTimedOut });
    const joinLooks = slow.calls.filter((call) => call.task?.taskType === "getResponse").length - clipLooks;
    // A look every five seconds once the first few have passed.
    expect(clipLooks).toBeGreaterThan(230);
    expect(clipLooks).toBeLessThanOrEqual(245);
    expect(joinLooks).toBeGreaterThan(110);
    expect(joinLooks).toBeLessThanOrEqual(125);
  });

  it("reads a video model: its seconds, its resolutions cheapest first, a price a second for each, one picture", async () => {
    const facts = await fakeRunware().build().facts(VIDEO);
    expect(facts).toMatchObject({ kind: "video", qualities: ["480p", "768p"], seconds: { min: 5, max: 15 }, size: null, maxInputs: 1, takesPrompt: true, materials: false });
    expect(facts.prices.map(({ microUsd, unit, quality, extra }) => ({ microUsd, unit, quality, extra }))).toEqual([
      { microUsd: 40_000, unit: "second", quality: "768p", extra: false },
      { microUsd: 25_000, unit: "second", quality: "480p", extra: false },
    ]);
    expect(facts.profile).toMatchObject({ kind: "video", inputs: "frameImages", resolution: true, audio: false });
    expect((await fakeRunware().build().facts(RUNWARE_DEFAULT_MEDIA_MODELS.image)).seconds).toBeNull();
  });

  it("leaves out a price with sound where the resolution has one without, and the prices for changing a video", async () => {
    const rates = [
      { amount: 0.04, unit: "durationSecond", label: "720p without audio" },
      { amount: 0.053, unit: "durationSecond", label: "720p with audio" },
      { amount: 0.08, unit: "durationSecond", label: "1080p with audio" },
      { amount: 0.06781, unit: "durationSecond", label: "Text/Image to Video · 480p" },
      { amount: 0.08331, unit: "durationSecond", label: "Video-to-Video · 480p" },
    ];
    const schema = videoSchema({ "x-pricing": { currency: "USD", rates } }, { resolution: { enum: ["480p", "720p", "1080p"] }, duration: { type: ["integer", "string"], oneOf: [{ type: "integer", minimum: 4, maximum: 30 }, { const: "auto" }] } });
    const facts = await fakeRunware({ videoSchema: schema }).build().facts(VIDEO);
    expect(facts.prices.map(({ microUsd, quality }) => ({ microUsd, quality }))).toEqual([
      { microUsd: 40_000, quality: "720p" },
      { microUsd: 80_000, quality: "1080p" },
      { microUsd: 67_810, quality: "480p" },
    ]);
    expect(facts.qualities).toEqual(["720p", "480p", "1080p"]);
    expect(facts.seconds).toEqual({ min: 4, max: 30 });
  });

  it("refuses a video model that takes no first frame, makes no MP4, or says no length", async () => {
    const missing = (fake: Fake, model = VIDEO) => expect(fakeRunware(fake).build().facts(model)).rejects.toMatchObject({ errorCode: MediaErrorCode.modelMissing });
    await missing({ videoSchema: videoSchema({ "x-modes": [{ id: "text", inputs: [] }, { id: "reference-images", inputs: ["referenceImages"] }] }) });
    await missing({ videoSchema: videoSchema({ "x-modes": [{ id: "first-last-frames", inputs: ["frameImages"], frames: ["first", "last"] }] }) });
    await missing({ videoSchema: videoSchema({}, { inputs: { properties: { referenceImages: {} } } }) });
    await missing({ videoSchema: videoSchema({}, { outputFormat: { enum: ["WEBM"] } }) });
    await missing({ videoSchema: videoSchema({}, { duration: { type: "string", enum: ["auto"] } }) });
    await missing({ videoSchema: videoSchema({ "x-pricing": { rates: [{ amount: 0.0001, unit: "outputToken" }] } }) });
    // A model that makes videos from words only is not one of ours.
    await missing({}, "words:video@1");
    expect((await fakeRunware().build().models("video")).map((option) => option.model)).toEqual([VIDEO]);
  });
});

describe("joinFilter", () => {
  const size = "720:1280";
  it("is the clips alone when nothing is put on them", () => {
    expect(joinFilter({ clips: 2, size, overlay: false, ending: false })).toBe("[0:v]scale=720:1280,setsar=1,fps=24[v0];[1:v]scale=720:1280,setsar=1,fps=24[v1];[v0][v1]concat=n=2:v=1:a=0[v]");
  });

  it("lays the overlay over one clip alone, or follows it with the ending, with no join of one", () => {
    expect(joinFilter({ clips: 1, size, overlay: true, ending: false })).toBe("[0:v]scale=720:1280,setsar=1,fps=24[j];[j][1:v]overlay=0:0[v]");
    expect(joinFilter({ clips: 1, size, overlay: false, ending: true })).toBe("[0:v]scale=720:1280,setsar=1,fps=24[o];[1:v]scale=720:1280,setsar=1,fps=24[e];[o][e]concat=n=2:v=1:a=0[v]");
  });

  it("uses no filter but scale, setsar, fps, concat and overlay", () => {
    const names = joinFilter({ clips: 3, size, overlay: true, ending: true }).split(/[;,]/).map((part) => /\]?([a-z]+)=/.exec(part.replace(/^(\[[^\]]+\])+/, ""))![1]);
    expect([...new Set(names)].sort()).toEqual(["concat", "fps", "overlay", "scale", "setsar"]);
  });
});

describe("mixFilter", () => {
  it("lays music alone low under the video, cut to its length and faded out at the end", () => {
    expect(mixFilter({ music: true, voice: false, seconds: 15 })).toBe("[1:a]atrim=0:15,asetpts=PTS-STARTPTS,volume=0.25,afade=t=out:st=13.5:d=1.5[a]");
  });

  it("cuts a voice alone at the video's end and pads it to it", () => {
    expect(mixFilter({ music: false, voice: true, seconds: 10 })).toBe("[1:a]atrim=0:10,asetpts=PTS-STARTPTS,apad=whole_dur=10[a]");
  });

  it("presses the music down while the voice speaks, and adds the two without turning either down again", () => {
    expect(mixFilter({ music: true, voice: true, seconds: 10 })).toBe(
      [
        "[2:a]atrim=0:10,asetpts=PTS-STARTPTS,apad=whole_dur=10,asplit=2[voice][key]",
        "[1:a]atrim=0:10,asetpts=PTS-STARTPTS,volume=0.25[bed]",
        "[bed][key]sidechaincompress=threshold=0.05:ratio=8:attack=20:release=500,afade=t=out:st=8.5:d=1.5[low]",
        "[low][voice]amix=inputs=2:duration=first:normalize=0[a]",
      ].join(";"),
    );
  });

  it("never starts a fade before the video does", () => {
    expect(mixFilter({ music: true, voice: false, seconds: 1 })).toContain("afade=t=out:st=0:d=1.5");
    expect(MIX.musicLevel).toBeLessThan(0.5);
  });
});

describe("RunwareMediaModel: a video's sound", () => {
  const { music: MUSIC, speech: SPEECH } = RUNWARE_DEFAULT_MEDIA_MODELS;
  const delivery = { outputFormat: "MP3", outputType: "URL", numberResults: 1, includeCost: true, deliveryMethod: "async", ttl: 7200 };

  it("asks for music with no voice, at the nearest length the model makes, and keeps its address open for the mix", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const facts = await media.facts(MUSIC);
    const result = await media.generateMusic({ model: MUSIC, profile: facts.profile, prompt: "calm and warm", seconds: 15 });
    await media.generateMusic({ model: MUSIC, profile: facts.profile, prompt: "calm and warm", seconds: 44.2 });

    // A video of 15 seconds: the model's shortest piece, which the mix cuts. No lyrics are sent.
    expect(runware.submitted[0]).toEqual({ taskType: "audioInference", taskUUID: result.taskId, model: MUSIC, positivePrompt: "calm and warm", duration: 30, settings: { vocalLanguage: "unknown" }, ...delivery });
    expect(runware.submitted[1]).toMatchObject({ duration: 45 });
    expect(looksLike(result.file.bytes, "mp3")).toBe(true);
    expect(result.file).toMatchObject({ mimeType: "audio/mpeg", extension: "mp3" });
    expect(result.costMicroUsd).toBe(2_250);
    expect(result.ref).toBe(`https://am.runware.ai/audio/os/a1/ws/2/ai/${result.taskId}.mp3`);
  });

  it("tells a model with an instrumental switch to use it, and sends no length to one that takes none", async () => {
    const schema = musicSchema({ "x-pricing": { rates: [{ amount: 0.15, unit: "output" }] } }, { duration: undefined, settings: { properties: { instrumental: { type: "boolean" }, lyrics: {} } } });
    const runware = fakeRunware({ musicSchema: schema });
    const media = runware.build();
    const facts = await media.facts(MUSIC);
    expect(facts).toMatchObject({ kind: "music", seconds: null, prices: [{ microUsd: 150_000, unit: "output" }] });
    await media.generateMusic({ model: MUSIC, profile: facts.profile, prompt: "calm", seconds: 15 });
    expect(runware.submitted[0]).toMatchObject({ settings: { instrumental: true } });
    expect(runware.submitted[0]).not.toHaveProperty("duration");
  });

  it("reads a music model: its lengths and what measured runs cost; and refuses one that cannot leave voices out", async () => {
    const facts = await fakeRunware().build().facts(MUSIC);
    expect(facts).toMatchObject({ kind: "music", seconds: { min: 30, max: 300 }, takesPrompt: true, maxInputs: 0, voices: [], textMax: null });
    expect(facts.prices.map((price) => [price.microUsd, price.unit, price.measured])).toEqual([[2_250, "output", true], [4_500, "output", true]]);
    expect(facts.profile).toMatchObject({ kind: "music", instrumental: "language", duration: { min: 30, max: 300 } });

    const missing = (schema: unknown) => expect(fakeRunware({ musicSchema: schema }).build().facts(MUSIC)).rejects.toMatchObject({ errorCode: MediaErrorCode.modelMissing });
    // Vocals by the prompt alone, with nothing that turns them off.
    await missing(musicSchema({}, { settings: { properties: { lyrics: {} } } }));
    await missing(musicSchema({}, { settings: { properties: { vocalLanguage: { enum: ["en", "ar"] } } } }));
    await missing(musicSchema({}, { outputFormat: { enum: ["WAV"] } }));
    await missing(musicSchema({ "x-pricing": { basis: "token", rates: [{ amount: 0.01, unit: "outputToken" }] } }));
  });

  it("speaks a text in the voice and the language asked: Arabic as Egyptian Arabic where the model names it", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const facts = await media.facts(SPEECH);
    const result = await media.generateSpeech({ model: SPEECH, profile: facts.profile, text: "أهلاً بيكم", language: "ar", voice: "orion" });
    await media.generateSpeech({ model: SPEECH, profile: facts.profile, text: "Welcome", language: "en", voice: "carina" });

    expect(runware.submitted[0]).toEqual({ taskType: "audioInference", taskUUID: result.taskId, model: SPEECH, speech: { text: "أهلاً بيكم", voice: "orion", language: "ar-EG" }, ...delivery });
    expect(runware.submitted[1]).toMatchObject({ speech: { text: "Welcome", voice: "carina", language: "en" } });
    expect(looksLike(result.file.bytes, "mp3")).toBe(true);
    expect(result.costMicroUsd).toBe(450);
    expect(result.ref).toBe(`https://am.runware.ai/audio/os/a1/ws/2/ai/${result.taskId}.mp3`);
  });

  it("reads a speech model: a price a character, its voices, and the languages it lists among ours", async () => {
    const facts = await fakeRunware().build().facts(SPEECH);
    expect(facts).toMatchObject({ kind: "speech", seconds: null, takesPrompt: false, textMax: null, prices: [{ microUsd: 15, unit: "character" }] });
    expect(facts.voices).toEqual([{ key: "carina", name: "carina", languages: ["ar", "en"] }, { key: "orion", name: "orion", languages: ["ar", "en"] }]);
    expect(facts.profile).toMatchObject({ kind: "speech", language: { field: "speech", codes: { ar: "ar-EG", en: "en" } }, voices: ["carina", "orion"] });
  });

  it("reads voices named after a language as that language's alone, a language set under the settings, and the longest text", async () => {
    const voices = { type: "string", enum: ["English_CalmWoman", "Arabic_FriendlyGuy", "Japanese_Whisper", "narrator"] };
    const schema = speechSchema({ "x-pricing": { rates: [{ amount: 0.0001, unit: "character", label: "HD" }] } }, { voice: voices, language: undefined, text: { type: "string", maxLength: 50000 } }, { settings: { properties: { languageBoost: { enum: ["auto", "Arabic", "English", "French"] } } } });
    const runware = fakeRunware({ speechSchema: schema });
    const media = runware.build();
    const facts = await media.facts(SPEECH);
    expect(facts.textMax).toBe(50000);
    expect(facts.voices).toEqual([
      { key: "English_CalmWoman", name: "English_CalmWoman", languages: ["en"] },
      { key: "Arabic_FriendlyGuy", name: "Arabic_FriendlyGuy", languages: ["ar"] },
      { key: "narrator", name: "narrator", languages: ["ar", "en"] },
    ]);
    await media.generateSpeech({ model: SPEECH, profile: facts.profile, text: "أهلاً", language: "ar", voice: "Arabic_FriendlyGuy" });
    expect(runware.submitted[0]).toMatchObject({ speech: { text: "أهلاً", voice: "Arabic_FriendlyGuy" }, settings: { languageBoost: "Arabic" } });
    expect((runware.submitted[0]!.speech as Record<string, unknown>).language).toBeUndefined();
  });

  it("reads a voice's own words as its name, and a model that names no language as speaking both", async () => {
    const voices = { anyOf: [{ const: "v-1", description: "Warm, calm narrator" }, { const: "v-2" }] };
    const facts = await fakeRunware({ speechSchema: speechSchema({ "x-pricing": { rates: [{ amount: 0.00002, unit: "utf8Byte" }] } }, { voice: voices, language: undefined }) }).build().facts(SPEECH);
    expect(facts.voices).toEqual([{ key: "v-1", name: "Warm, calm narrator", languages: ["ar", "en"] }, { key: "v-2", name: "v-2", languages: ["ar", "en"] }]);
    expect(facts.prices).toMatchObject([{ microUsd: 20, unit: "byte" }]);
    expect(facts.profile).toMatchObject({ language: null });
  });

  it("refuses a speech model with no voices, none of our languages, or a price by the token; and a request for a voice or a language it lacks", async () => {
    const missing = (schema: unknown) => expect(fakeRunware({ speechSchema: schema }).build().facts(SPEECH)).rejects.toMatchObject({ errorCode: MediaErrorCode.modelMissing });
    await missing(speechSchema({}, { voice: { type: "string" } }));
    await missing(speechSchema({}, { language: { enum: ["fr", "de"] } }));
    await missing(speechSchema({ "x-pricing": { basis: "token", rates: [] } }));

    const runware = fakeRunware({ speechSchema: speechSchema({}, { language: { enum: ["en", "fr"] } }) });
    const media = runware.build();
    const facts = await media.facts(SPEECH);
    expect(facts.voices.every((voice) => voice.languages.join() === "en")).toBe(true);
    const ask = { model: SPEECH, profile: facts.profile, text: "Welcome", language: "en" as const, voice: "carina" };
    await expect(media.generateSpeech({ ...ask, language: "ar" })).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "language" });
    await expect(media.generateSpeech({ ...ask, voice: "someone" })).rejects.toMatchObject({ vendorCode: "voice" });
    await expect(media.generateSpeech({ ...ask, profile: (await media.facts(MUSIC)).profile })).rejects.toMatchObject({ vendorCode: "profile" });
    expect(runware.submitted).toHaveLength(0);
  });

  it("lists every live model that makes sound from words for music and for speech alike", async () => {
    const media = fakeRunware().build();
    expect((await media.models("music")).map((option) => [option.model, option.kind])).toEqual([[MUSIC, "music"], [SPEECH, "music"]]);
    expect((await media.models("speech")).map((option) => [option.model, option.kind])).toEqual([[MUSIC, "speech"], [SPEECH, "speech"]]);
    // Which it is shows when it is chosen.
    expect((await media.facts(MUSIC)).kind).toBe("music");
    expect((await media.facts(SPEECH)).kind).toBe("speech");
  });

  it("mixes with Runware's own tool: the picture copied, the music repeated to cover the video, the sound as AAC", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const [video, music, voice] = ["https://vm.runware.ai/video/joined.mp4", "https://am.runware.ai/audio/bed.mp3", "https://am.runware.ai/audio/voice.mp3"];
    const result = await media.mixVideo({ video: { ref: video }, music, voice, seconds: 15 });

    expect(runware.submitted).toEqual([
      {
        taskType: "tools",
        taskUUID: result.taskId,
        model: RUNWARE_JOIN_MODEL,
        inputs: { media: [{ url: video }, { url: music, options: ["-stream_loop", "-1"] }, { url: voice }] },
        settings: {
          filterComplex: mixFilter({ music: true, voice: true, seconds: 15 }),
          maps: ["0:v", "[a]"],
          outputOptions: ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", "15", "-movflags", "+faststart"],
        },
        outputFormat: "MP4",
        includeCost: true,
        deliveryMethod: "async",
        ttl: 600,
      },
    ]);
    expect(looksLike(result.file.bytes, "mp4")).toBe(true);
    expect(result.costMicroUsd).toBe(3_350);
    expect(result.ref).toBeNull();

    await media.mixVideo({ video: { ref: video }, music: null, voice, seconds: 15 });
    expect(runware.submitted[1]).toMatchObject({ inputs: { media: [{ url: video }, { url: voice }] }, settings: { filterComplex: mixFilter({ music: false, voice: true, seconds: 15 }) } });
  });

  it("hands a video of ours to Runware's storage for the mix, and takes it away after, also when the mix fails", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const music = "https://am.runware.ai/audio/bed.mp3";
    await media.mixVideo({ video: { bytes: Buffer.from([1, 2, 3]) }, music, voice: null, seconds: 10 });

    const [upload, mix] = runware.submitted;
    expect(upload).toMatchObject({ taskType: "mediaStorage", operation: "upload", media: "data:video/mp4;base64,AQID" });
    expect(mix).toMatchObject({ taskType: "tools", inputs: { media: [{ url: `https://mm.runware.ai/media-storage/${upload!.taskUUID}.mp4` }, { url: music, options: ["-stream_loop", "-1"] }] } });
    expect(runware.submitted[2]).toMatchObject({ taskType: "mediaStorage", operation: "delete", media: `stored-${upload!.taskUUID}` });

    const failing = fakeRunware({ look: (task) => (task?.taskType === "tools" ? json({ data: [], errors: [{ code: "failedGeneration", status: "error", retryable: true, taskUUID: task.taskUUID }] }) : null) });
    await expect(failing.build().mixVideo({ video: { bytes: Buffer.from([1, 2, 3]) }, music, voice: null, seconds: 10 })).rejects.toMatchObject({ errorCode: MediaErrorCode.generationFailed });
    expect(failing.submitted.map((task) => task.operation ?? task.taskType)).toEqual(["upload", "tools", "delete"]);
  });

  it("hands its tool only addresses of Runware's own, and sends nothing otherwise", async () => {
    const runware = fakeRunware();
    const media = runware.build();
    const [video, music] = ["https://vm.runware.ai/video/joined.mp4", "https://am.runware.ai/audio/bed.mp3"];
    for (const other of ["https://example.com/a.mp3", "http://am.runware.ai/audio/a.mp3", "simulated-music:1"]) {
      await expect(media.mixVideo({ video: { ref: video }, music: other, voice: null, seconds: 10 })).rejects.toMatchObject({ errorCode: ProviderErrorCode.invalidRequest, vendorCode: "ref" });
      await expect(media.mixVideo({ video: { ref: other }, music, voice: null, seconds: 10 })).rejects.toMatchObject({ vendorCode: "ref" });
    }
    await expect(media.mixVideo({ video: { ref: video }, music: null, voice: null, seconds: 10 })).rejects.toMatchObject({ vendorCode: "nothing_to_mix" });
    await expect(media.mixVideo({ video: { ref: video }, music, voice: null, seconds: 0 })).rejects.toMatchObject({ vendorCode: "seconds" });
    expect(runware.submitted).toHaveLength(0);
  });
});
