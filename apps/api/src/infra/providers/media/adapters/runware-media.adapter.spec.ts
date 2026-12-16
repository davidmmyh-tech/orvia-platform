import sharp from "sharp";
import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { describeMediaContract } from "../contract/media.contract";
import { type ImageRequest, looksLike, MediaErrorCode, type MediaInput } from "../media.port";
import { RUNWARE_DEFAULT_MEDIA_MODELS, RUNWARE_MEDIA_API_URL, RUNWARE_MEDIA_CATALOG_URL, RunwareMediaModel } from "./runware-media.adapter";

const KEY = "test-runware-key-0123456789";
const IMAGE_SCHEMA = "https://runware.ai/docs/models/ideogram-4-6/schema.json";
const MODEL3D_SCHEMA = "https://runware.ai/docs/models/microsoft-trellis-2/schema.json";

type Task = { taskType: string; taskUUID: string; model?: string; positivePrompt?: string; outputFormat?: string } & Record<string, unknown>;

/** The catalog and schemas as Runware publishes them, cut down to what is read. */
const catalog = () => [
  { air: "a:text@1", name: "A Text Model", status: "live", capabilities: ["text-to-text"], schema: "https://runware.ai/docs/models/a-text/schema.json" },
  { air: "old:image@1", name: "Old Image Model", status: "deprecated", capabilities: ["text-to-image"], schema: IMAGE_SCHEMA },
  { air: "b:image@1", name: "B Image Model", status: "live", capabilities: ["image-to-image"], schema: IMAGE_SCHEMA },
  { air: RUNWARE_DEFAULT_MEDIA_MODELS.image, name: "Ideogram 4.6", creator: "Ideogram", status: "live", capabilities: ["text-to-image", "image-to-image", "edit"], schema: IMAGE_SCHEMA },
  { air: RUNWARE_DEFAULT_MEDIA_MODELS.model3d, name: "TRELLIS.2", creator: "Microsoft", status: "live", capabilities: ["image-to-3d"], schema: MODEL3D_SCHEMA },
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

interface Fake {
  catalog?: unknown;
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
    if (url.startsWith("https://runware.ai/docs/")) return json({}, 404);

    if (url !== RUNWARE_MEDIA_API_URL) {
      calls.push({ url, headers });
      const task = [...tasks.values()].find((item) => url.includes(item.taskUUID));
      if (fake.file) return fake.file(task);
      if (task?.taskType === "3dInference") return new Response(new Uint8Array(glb()));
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
      const row = fake.row?.(asked) ?? (asked.taskType === "3dInference" ? { outputs: { files: [{ role: "lowPoly", uuid: "u1", url: `${address}-low.glb` }, { uuid: "u2", url: `${address}.glb` }] }, cost: 0.0298 } : { imageUUID: "u3", imageURL: `${address}.png`, cost: 0.03 });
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
    const prompt = task!.positivePrompt ?? "";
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
      ...(waitMs ? { waitMs: { image: waitMs, model3d: waitMs } } : {}),
    });
  return { build, submitted, calls, looks, tasks };
}

describeMediaContract("runware", (log) => fakeRunware().build(log));

const photo: MediaInput = { bytes: Buffer.from([1, 2, 3]), mimeType: "image/jpeg" };
async function ask(media: RunwareMediaModel, overrides: Partial<ImageRequest> = {}): Promise<ImageRequest> {
  const facts = await media.facts(RUNWARE_DEFAULT_MEDIA_MODELS.image);
  return { model: facts.model, profile: facts.profile, prompt: "a paper cup on a table", width: 1024, height: 1024, format: "png", ...overrides };
}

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
