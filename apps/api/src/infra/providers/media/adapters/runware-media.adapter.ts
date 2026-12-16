import { randomUUID } from "node:crypto";
import { usdToMicroUp } from "../../ai/text-model.port";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderError, ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import {
  GLB_MIME,
  IMAGE_MIME,
  type ImageFormat,
  type ImageRequest,
  looksLike,
  MediaErrorCode,
  type MediaFile,
  type MediaInput,
  type MediaKind,
  type MediaModelFacts,
  type MediaModelOption,
  MediaOperation,
  type MediaPrice,
  type MediaProfile,
  type MediaProvider,
  type MediaResult,
  type Model3dRequest,
} from "../media.port";

export const RUNWARE_MEDIA_API_URL = "https://api.runware.ai/v1";
/** Runware's public model catalog: every model with its AIR id, status and the address of its schema. */
export const RUNWARE_MEDIA_CATALOG_URL = "https://runware.ai/docs/models/index.json";
/** A model's schema is only ever read from here, whatever the catalog says. */
const SCHEMA_PREFIX = "https://runware.ai/docs/models/";
/** The defaults (plan 08, section 17), until staff choose others in the admin. */
export const RUNWARE_DEFAULT_MEDIA_MODELS: Record<MediaKind, string> = { image: "ideogram:4.6@0", model3d: "microsoft:trellis-2@4b" };

/** How long Runware keeps the finished file open at its address (no key is needed there). We fetch it at once. */
const OUTPUT_TTL_SECONDS = 600;
const SUBMIT_DELAYS_MS = [1_000, 4_000];
/** Between two looks at a running task; the last value repeats. */
const POLL_DELAYS_MS = [1_000, 2_000, 3_000, 5_000];
/** A task whose arrival is not known is given this many looks before it is taken as lost. */
const LOST_AFTER_LOOKS = 4;
const MAX_BYTES: Record<MediaKind, number> = { image: 40 * 1024 * 1024, model3d: 150 * 1024 * 1024 };

export interface RunwareMediaOptions {
  /** Never logged. */
  apiKey: string;
  log: ProviderLog;
  /** Tests pass a fake Runware; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** The longest a task is waited for, by kind. */
  waitMs?: Partial<Record<MediaKind, number>>;
}

interface RunwareError {
  code?: unknown;
  taskUUID?: unknown;
}
interface RunwareRow {
  taskUUID?: unknown;
  status?: unknown;
  cost?: unknown;
  imageURL?: unknown;
  outputs?: { files?: Array<{ role?: unknown; url?: unknown }> };
}
interface RunwareBody {
  data?: RunwareRow[];
  errors?: RunwareError[];
}
interface CatalogEntry {
  air?: unknown;
  name?: unknown;
  creator?: unknown;
  status?: unknown;
  capabilities?: unknown;
  schema?: unknown;
}
interface SchemaNode {
  const?: unknown;
  enum?: unknown;
  oneOf?: Array<{ const?: unknown }>;
  type?: unknown;
  minimum?: unknown;
  maximum?: unknown;
  multipleOf?: unknown;
  maxItems?: unknown;
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
}
interface ModelSchema {
  info?: {
    "x-pricing"?: {
      basis?: unknown;
      rates?: Array<{ amount?: unknown; unit?: unknown; addon?: unknown; label?: unknown; after?: unknown }>;
      measured?: Array<{ configuration?: unknown; price?: unknown }>;
    };
  };
  components?: { schemas?: { RequestBody?: SchemaNode } };
}

/** What `facts` keeps about a model for the requests that follow. */
interface RunwareProfile {
  kind: MediaKind;
  /** The request field its pictures go in. Null: it takes none. */
  inputs: "referenceImages" | "images" | "image" | null;
  quality: boolean;
  pbr: boolean;
  prompt: boolean;
  sized: boolean;
  formats: string[];
  /** 3D: it takes a seed. */
  seed: boolean;
  /** 3D: the settings of its cheapest file and of its detailed one (detailsOf). */
  preview: Record<string, unknown>;
  full: Record<string, unknown>;
}

/** A seed every 3D model that has one takes: the narrowest range among them starts at 1 and ends at 65535. */
const SEED_MAX = 65_535;

/**
 * The settings that make a 3D model's cheapest file (`preview`) and its detailed one (`full`),
 * from what its schema offers. Each vendor names these differently: a switch for textures or for
 * geometry alone, a kind of run, real-looking materials, named qualities, a resolution, a texture
 * size. A setting the model lacks is left out, so a model with none makes the same file for both.
 * Textures stop at 4K and qualities at the tier below the top: the tiers above multiply the price.
 */
function detailsOf(settings: Record<string, SchemaNode>): Pick<RunwareProfile, "preview" | "full"> {
  const preview: Record<string, unknown> = {};
  const full: Record<string, unknown> = {};
  const isSwitch = (name: string) => settings[name]?.type === "boolean";
  const choices = (name: string): unknown[] => (Array.isArray(settings[name]?.enum) ? (settings[name].enum as unknown[]) : (settings[name]?.oneOf ?? []).map((option) => option.const));
  const numbers = (name: string) => choices(name).map(Number).filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (isSwitch("texture")) [preview.texture, full.texture] = [false, true];
  if (isSwitch("geometryOnly")) [preview.geometryOnly, full.geometryOnly] = [true, false];
  if (choices("generateType").includes("Geometry") && choices("generateType").includes("Normal")) [preview.generateType, full.generateType] = ["Geometry", "Normal"];
  if (isSwitch("pbr")) [preview.pbr, full.pbr] = [false, true];
  for (const name of ["geometryQuality", "textureQuality"]) {
    const low = ["low", "fast", "standard"].find((word) => choices(name).includes(word));
    const high = ["detailed", "high"].find((word) => choices(name).includes(word));
    if (low !== undefined) preview[name] = low;
    if (high !== undefined) full[name] = high;
  }
  const sizes = numbers("resolution");
  if (sizes.length > 1) {
    // Sent as the schema writes them (numbers, or their text).
    const written = (value: number) => choices("resolution").find((choice) => Number(choice) === value);
    [preview.resolution, full.resolution] = [written(sizes[0]!), written(sizes.at(-1)!)];
  }
  const texture = settings.textureSize;
  const sides = numbers("textureSize");
  if (sides.length > 0) full.textureSize = choices("textureSize").find((choice) => Number(choice) === (sides.filter((side) => side <= 4096).at(-1) ?? sides[0]!));
  else if (typeof texture?.minimum === "number" && typeof texture.maximum === "number") [preview.textureSize, full.textureSize] = [texture.minimum, Math.min(4096, texture.maximum)];
  return { preview, full };
}

const FORMAT: Record<ImageFormat, string> = { png: "PNG", jpeg: "JPG", webp: "WEBP" };
const UNIT: Record<string, MediaPrice["unit"]> = { output: "output", inputImage: "input", outputMegapixel: "megapixel" };
const CAPABILITIES: Record<MediaKind, string[]> = { image: ["text-to-image", "image-to-image"], model3d: ["text-to-3d", "image-to-3d"] };
const TASK_TYPE: Record<MediaKind, string> = { image: "imageInference", model3d: "3dInference" };
const OPERATION: Record<MediaKind, string> = { image: MediaOperation.image, model3d: MediaOperation.model3d };
/** Runware's own refusals of what was asked, sent or made. */
const CONTENT_CODES = new Set(["rejectedContent", "rejectedRequest"]);
const INPUT_CODES = new Set(["invalidMedia", "unreachableMedia"]);
/** A task Runware already has under this id: the first one keeps running. */
const CONFLICT_CODE = "conflictTaskUUID";

const letters = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const kindOf = (capabilities: unknown): MediaKind | null => {
  if (!Array.isArray(capabilities)) return null;
  if (CAPABILITIES.model3d.some((name) => capabilities.includes(name))) return "model3d";
  return CAPABILITIES.image.some((name) => capabilities.includes(name)) ? "image" : null;
};

/**
 * Runware media (docs/providers/runware/README.md; reference/models-api.md): one task for one file,
 * sent to run on its own (`deliveryMethod: async`) and looked up by its id until it is done, then
 * the file is fetched at once. A task id is made once and never sent as a new task again: Runware
 * bills every task that runs. The only file that calls Runware for media. Prompts and pictures are
 * never logged.
 */
export class RunwareMediaModel implements MediaProvider {
  readonly name = "runware";
  readonly defaultModels = RUNWARE_DEFAULT_MEDIA_MODELS;
  private readonly fetch: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;

  constructor(private readonly options: RunwareMediaOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.now = options.now ?? Date.now;
  }

  async generateImage(request: ImageRequest): Promise<MediaResult> {
    const profile = profileOf(request.profile, "image");
    const format = FORMAT[request.format];
    if (!profile.formats.includes(format)) throw refused(MediaOperation.image, "format");
    if (request.inputs?.length && profile.inputs === null) throw refused(MediaOperation.image, "inputs");
    const task = {
      taskType: TASK_TYPE.image,
      model: request.model,
      positivePrompt: request.prompt,
      ...(profile.sized ? { width: request.width, height: request.height } : {}),
      ...(request.inputs?.length && profile.inputs ? { inputs: { [profile.inputs]: request.inputs.map(dataUri) } } : {}),
      ...(profile.quality && request.quality ? { settings: { quality: request.quality } } : {}),
      outputFormat: format,
    };
    return this.generate("image", task, request.format, request.signal);
  }

  async generate3d(request: Model3dRequest): Promise<MediaResult> {
    const profile = profileOf(request.profile, "model3d");
    if (request.inputs?.length && profile.inputs === null) throw refused(MediaOperation.model3d, "inputs");
    if (!request.inputs?.length && !(profile.prompt && request.prompt)) throw refused(MediaOperation.model3d, "nothing_to_make");
    const pictures = (request.inputs ?? []).map(dataUri);
    const settings = { ...(request.detail ? profile[request.detail] : {}), ...(profile.pbr && request.materials ? { pbr: true } : {}) };
    const task = {
      taskType: TASK_TYPE.model3d,
      model: request.model,
      ...(profile.prompt && request.prompt ? { positivePrompt: request.prompt } : {}),
      ...(pictures.length && profile.inputs ? { inputs: profile.inputs === "image" ? { image: pictures[0] } : { [profile.inputs]: pictures } } : {}),
      ...(profile.seed && request.seed !== undefined ? { seed: 1 + (Math.abs(Math.trunc(request.seed)) % SEED_MAX) } : {}),
      ...(Object.keys(settings).length > 0 ? { settings } : {}),
      outputFormat: "GLB",
    };
    return this.generate("model3d", task, "glb", request.signal);
  }

  /** Sends the task, waits for it, fetches its file. One log line for the whole call. */
  private generate(kind: MediaKind, task: Record<string, unknown>, format: ImageFormat | "glb", signal: AbortSignal | undefined): Promise<MediaResult> {
    const operation = OPERATION[kind];
    const waitMs = this.options.waitMs?.[kind] ?? (kind === "image" ? 5 * 60_000 : 20 * 60_000);
    // The wait is ended here, by the clock; the timeout below is only a backstop for a call that hangs.
    return callProvider({ provider: this.name, operation, log: this.options.log, sleep: this.sleep, now: this.now, policy: { attempts: 1, timeoutMs: waitMs + 5 * 60_000 } }, async (backstop) => {
      const stop = signal ? AbortSignal.any([backstop, signal]) : backstop;
      const taskUUID = randomUUID();
      const deadline = this.now() + waitMs;
      const sent = await this.submit(operation, { ...task, taskUUID, outputType: "URL", numberResults: 1, includeCost: true, deliveryMethod: "async", ttl: OUTPUT_TTL_SECONDS }, stop);
      const row = sent.row ?? (await this.wait(taskUUID, sent.arrived, deadline, stop));
      const url = kind === "image" ? row.imageURL : (row.outputs?.files?.find((file) => file.role === undefined) ?? row.outputs?.files?.[0])?.url;
      if (typeof url !== "string") throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      const bytes = await this.download(url, MAX_BYTES[kind], stop);
      if (!looksLike(bytes, format)) throw new ProviderUnavailable(MediaErrorCode.badFile, { retryable: false, vendorCode: "format" });
      const file: MediaFile = { bytes, ...(format === "glb" ? GLB_MIME : IMAGE_MIME[format]) };
      return { taskId: taskUUID, file, costMicroUsd: typeof row.cost === "number" && Number.isFinite(row.cost) && row.cost >= 0 ? usdToMicroUp(row.cost) : null };
    });
  }

  /**
   * Hands the task to Runware. Tried again, with the same id, only when Runware says it did not take
   * it (overloaded, rate limited, down). `arrived: false`: the answer never came, so it may be
   * running; it is looked up, never sent again.
   */
  private async submit(operation: string, task: Record<string, unknown> & { taskUUID: string }, signal: AbortSignal): Promise<{ arrived: boolean; row?: RunwareRow }> {
    for (let attempt = 1; ; attempt += 1) {
      let res: Response;
      try {
        res = await this.fetch(RUNWARE_MEDIA_API_URL, { method: "POST", headers: this.headers(), body: JSON.stringify([task]), signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
      } catch (cause) {
        if (signal.aborted) throw new ProviderUnavailable(ProviderErrorCode.timeout, { cause, retryable: false });
        return { arrived: false };
      }
      const body = (await res.json().catch(() => null)) as RunwareBody | null;
      const errors = body?.errors ?? [];
      if (errors.some((error) => error.code === CONFLICT_CODE)) return { arrived: true };
      if (res.ok && !errors.length) {
        const row = body?.data?.find((item) => item.taskUUID === task.taskUUID);
        return { arrived: true, ...(row && finished(row) ? { row } : {}) };
      }
      const error = failure(res.status, errors);
      if (!(error instanceof ProviderUnavailable && error.retryable) || attempt > SUBMIT_DELAYS_MS.length) throw error;
      this.options.log.warn({ provider: this.name, operation, event: ProviderEvent.callRetrying, attempt, errorCode: error.errorCode }, "Provider unavailable, retrying");
      await this.pause(SUBMIT_DELAYS_MS[attempt - 1]!, signal);
    }
  }

  /** Looks the task up until it is done, has failed, or the time allowed has passed. */
  private async wait(taskUUID: string, arrived: boolean, deadline: number, signal: AbortSignal): Promise<RunwareRow> {
    let unknown = 0;
    for (let look = 0; ; look += 1) {
      const delay = POLL_DELAYS_MS[Math.min(look, POLL_DELAYS_MS.length - 1)]!;
      if (this.now() + delay > deadline) throw new ProviderUnavailable(MediaErrorCode.generationTimedOut, { retryable: false });
      await this.pause(delay, signal);

      let res: Response;
      try {
        res = await this.fetch(RUNWARE_MEDIA_API_URL, { method: "POST", headers: this.headers(), body: JSON.stringify([{ taskType: "getResponse", taskUUID }]), signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) });
      } catch (cause) {
        if (signal.aborted) throw new ProviderUnavailable(ProviderErrorCode.timeout, { cause, retryable: false });
        continue;
      }
      const body = (await res.json().catch(() => null)) as RunwareBody | null;
      if (res.status === 401 || res.status === 402 || res.status === 403) throw failure(res.status, body?.errors);
      const done = body?.data?.find((row) => row.taskUUID === taskUUID && finished(row));
      if (done) return done;
      const errors = (body?.errors ?? []).filter((error) => error.taskUUID === undefined || error.taskUUID === taskUUID);
      if (!errors.length) continue;
      // Runware does not know the id: not there yet, or (when the answer to sending it never came) never arrived.
      if (/notfound/i.test(vendorCodeOf(errors) ?? "") && (!arrived || look < LOST_AFTER_LOOKS)) {
        unknown += 1;
        if (!arrived && unknown >= LOST_AFTER_LOOKS) throw new ProviderUnavailable(ProviderErrorCode.unreachable, { retryable: false, vendorCode: "task_not_taken" });
        continue;
      }
      if (res.status === 429 || (res.status >= 500 && !errors.some((error) => error.taskUUID === taskUUID))) continue;
      throw taskFailure(errors);
    }
  }

  /** The finished file, from Runware's own addresses only. Fetching is safe to repeat. */
  private async download(address: string, maxBytes: number, signal: AbortSignal): Promise<Buffer> {
    let url: URL;
    try {
      url = new URL(address);
    } catch {
      throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
    }
    if (url.protocol !== "https:" || !(url.hostname === "runware.ai" || url.hostname.endsWith(".runware.ai"))) throw new ProviderUnavailable(MediaErrorCode.badFile, { retryable: false, vendorCode: "address" });
    for (let attempt = 1; ; attempt += 1) {
      try {
        const res = await this.fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]), redirect: "error" });
        if (!res.ok || !res.body) throw new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${res.status}`, { retryable: res.status >= 500 || res.status === 429 });
        const parts: Buffer[] = [];
        let size = 0;
        for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
          size += part.byteLength;
          if (size > maxBytes) throw new ProviderUnavailable(MediaErrorCode.badFile, { retryable: false, vendorCode: "too_large" });
          parts.push(Buffer.from(part));
        }
        return Buffer.concat(parts);
      } catch (cause) {
        if (signal.aborted) throw new ProviderUnavailable(ProviderErrorCode.timeout, { cause, retryable: false });
        const again = cause instanceof ProviderError ? cause instanceof ProviderUnavailable && cause.retryable : true;
        if (!again || attempt >= 3) throw cause instanceof ProviderError ? cause : new ProviderUnavailable(ProviderErrorCode.unreachable, { cause, retryable: false });
        this.options.log.warn({ provider: this.name, operation: MediaOperation.download, event: ProviderEvent.callRetrying, attempt, errorCode: cause instanceof ProviderError ? cause.errorCode : ProviderErrorCode.unreachable }, "Provider unavailable, retrying");
        await this.pause(1_000 * attempt, signal);
      }
    }
  }

  /** Read from Runware's public catalog and the model's schema. No key is sent: they are public pages. */
  facts(model: string): Promise<MediaModelFacts> {
    const { log } = this.options;
    return callProvider({ provider: this.name, operation: MediaOperation.facts, log, sleep: this.sleep, policy: { timeoutMs: 20_000 } }, async (signal) => {
      const missing = (vendorCode: string) => new ProviderRejected(MediaErrorCode.modelMissing, { vendorCode });
      const catalog = await this.page<CatalogEntry[]>(RUNWARE_MEDIA_CATALOG_URL, signal);
      const entry = Array.isArray(catalog) ? catalog.find((item) => item?.air === model) : undefined;
      if (!entry) throw missing("unknown");
      if (entry.status !== "live") throw missing("not_live");
      const kind = kindOf(entry.capabilities);
      if (!kind) throw missing("not_media");
      if (typeof entry.schema !== "string" || !entry.schema.startsWith(SCHEMA_PREFIX)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });

      const schema = await this.page<ModelSchema>(entry.schema, signal);
      const body = schema?.components?.schemas?.RequestBody;
      const fields = (body?.items ?? body)?.properties ?? {};
      if (fields.taskType?.const !== TASK_TYPE[kind]) throw missing("not_generation");
      const settings = fields.settings?.properties ?? {};
      const inputs = fields.inputs?.properties ?? {};
      const formats = Array.isArray(fields.outputFormat?.enum) ? fields.outputFormat.enum.filter((value): value is string => typeof value === "string") : [];
      if (kind === "image" && (!("positivePrompt" in fields) || !Object.values(FORMAT).some((format) => formats.includes(format)))) throw missing("not_generation");
      if (kind === "model3d" && !formats.includes("GLB")) throw missing("not_generation");

      const quality = settings.quality;
      const qualities = (Array.isArray(quality?.enum) ? quality.enum : (quality?.oneOf ?? []).map((option) => option.const)).filter((value): value is string => typeof value === "string" && value !== "auto");
      const field: RunwareProfile["inputs"] = kind === "image" ? ("referenceImages" in inputs ? "referenceImages" : null) : "images" in inputs ? "images" : "image" in inputs ? "image" : null;
      const most = field && field !== "image" ? inputs[field]?.maxItems : undefined;
      const side = (name: "width" | "height") => fields[name];
      const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);
      const [min, max, step] = [number(side("width")?.minimum), number(side("width")?.maximum), number(side("width")?.multipleOf)];
      const profile: RunwareProfile = { kind, inputs: field, quality: qualities.length > 0, pbr: settings.pbr?.type === "boolean", prompt: "positivePrompt" in fields, sized: "width" in fields && "height" in fields, formats, seed: kind === "model3d" && "seed" in fields, ...(kind === "model3d" ? detailsOf(settings) : { preview: {}, full: {} }) };
      return {
        model,
        kind,
        prices: pricesOf(schema?.info?.["x-pricing"], qualities, missing),
        qualities,
        size: min !== null && max !== null ? { min, max, step: step ?? 1 } : null,
        maxInputs: field === null ? 0 : (number(most) ?? 1),
        takesPrompt: profile.prompt,
        materials: profile.pbr,
        profile: { ...profile },
      };
    });
  }

  /** Every live model of the kind in Runware's public catalog, by name. */
  models(kind: MediaKind): Promise<MediaModelOption[]> {
    const { log } = this.options;
    return callProvider({ provider: this.name, operation: MediaOperation.models, log, sleep: this.sleep, policy: { timeoutMs: 20_000 } }, async (signal) => {
      const catalog = await this.page<CatalogEntry[]>(RUNWARE_MEDIA_CATALOG_URL, signal);
      if (!Array.isArray(catalog)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      return catalog
        .filter((item) => typeof item?.air === "string" && item.status === "live" && kindOf(item.capabilities) === kind)
        .map((item) => ({ model: item.air as string, name: typeof item.name === "string" && item.name ? item.name : (item.air as string), creator: typeof item.creator === "string" && item.creator ? item.creator : null, kind }))
        .sort((a, b) => a.name.localeCompare(b.name));
    });
  }

  private headers(): Record<string, string> {
    return { authorization: `Bearer ${this.options.apiKey}`, "content-type": "application/json", accept: "application/json" };
  }

  private async pause(ms: number, signal: AbortSignal): Promise<void> {
    await this.sleep(ms);
    if (signal.aborted) throw new ProviderUnavailable(ProviderErrorCode.timeout, { retryable: false });
  }

  private async page<T>(url: string, signal: AbortSignal): Promise<T> {
    const res = await this.fetch(url, { headers: { accept: "application/json" }, signal });
    if (!res.ok) throw res.status >= 500 || res.status === 429 ? new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${res.status}`) : new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
    try {
      return (await res.json()) as T;
    } catch (cause) {
      throw new ProviderUnavailable(ProviderErrorCode.badResponse, { cause, retryable: false });
    }
  }
}

const finished = (row: RunwareRow): boolean => row.status === "success" || (row.status === undefined && (typeof row.imageURL === "string" || Array.isArray(row.outputs?.files)));
const dataUri = (input: MediaInput): string => `data:${input.mimeType};base64,${input.bytes.toString("base64")}`;
const refused = (operation: string, vendorCode: string) => new ProviderRejected(ProviderErrorCode.invalidRequest, { provider: "runware", operation, vendorCode });

/** The profile `facts` gave, checked: it comes back from a database row. */
function profileOf(profile: MediaProfile, kind: MediaKind): RunwareProfile {
  const inputs = profile.inputs;
  if (profile.kind !== kind || !(inputs === null || inputs === "referenceImages" || inputs === "images" || inputs === "image") || !Array.isArray(profile.formats)) {
    throw refused(OPERATION[kind], "profile");
  }
  return { kind, inputs, quality: profile.quality === true, pbr: profile.pbr === true, prompt: profile.prompt === true, sized: profile.sized === true, formats: profile.formats.filter((value): value is string => typeof value === "string"), seed: profile.seed === true, preview: settingsOf(profile.preview), full: settingsOf(profile.full) };
}

/** A kept profile's settings; one kept before they were read has none. */
const settingsOf = (value: unknown): Record<string, unknown> => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/**
 * The model's price list (reference/models-api.md, Pricing). Listed rates per file, per picture sent
 * and per megapixel; or, for a model billed by the time it takes, what its measured runs cost. What
 * a label says about the request (text or pictures, the quality, the size) narrows the price; a part
 * that is not understood narrows nothing, so the price counts for every request.
 */
function pricesOf(pricing: NonNullable<ModelSchema["info"]>["x-pricing"], qualities: string[], missing: (vendorCode: string) => ProviderError): MediaPrice[] {
  // A basis means the rates are not what a request costs (by the token, a floor, the provider's own price).
  if (!pricing || pricing.basis !== undefined) throw missing("not_output_priced");
  const whole = (usd: unknown): number | null => (typeof usd === "number" && Number.isFinite(usd) && usd >= 0 ? usdToMicroUp(usd) : null);
  const base = { extra: false, measured: false, mode: null, quality: null, maxMegapixels: null, aboveMegapixels: null, megapixels: null, after: null, label: null } satisfies Partial<MediaPrice>;
  const prices: MediaPrice[] = [];

  for (const rate of pricing.rates ?? []) {
    const unit = typeof rate.unit === "string" ? UNIT[rate.unit] : undefined;
    const microUsd = whole(rate.amount);
    if (!unit || microUsd === null) throw missing("not_output_priced");
    const price: MediaPrice = { ...base, microUsd, unit, extra: rate.addon === true, after: typeof rate.after === "number" && rate.after > 0 ? rate.after : null, label: typeof rate.label === "string" ? rate.label.slice(0, 120) : null };
    for (const part of (price.label ?? "").split(" · ")) {
      const mode = /^(text|image)[- ]to[- ](image|3d)$/i.exec(part.trim());
      const upTo = /^up to .*\(([\d.]+) MP\)$/i.exec(part.trim());
      const above = /\(above ([\d.]+) MP\)$/i.exec(part.trim());
      const between = /\(([\d.]+) to ([\d.]+) MP\)$/i.exec(part.trim());
      const quality = qualities.find((name) => letters(name) === letters(part.replace(/^quality /i, "")));
      if (mode) price.mode = mode[1]!.toLowerCase() as "text" | "image";
      else if (upTo) price.maxMegapixels = Number(upTo[1]);
      else if (above) price.aboveMegapixels = Number(above[1]);
      else if (between) [price.aboveMegapixels, price.maxMegapixels] = [Number(between[1]), Number(between[2])];
      else if (quality) price.quality = quality;
    }
    prices.push(price);
  }
  if (!prices.length) {
    for (const run of pricing.measured ?? []) {
      const microUsd = whole(run.price);
      if (microUsd === null) continue;
      const label = typeof run.configuration === "string" ? run.configuration.slice(0, 120) : null;
      const size = /^(\d+)[×x](\d+)$/.exec((label ?? "").split(" · ")[0]!.trim());
      prices.push({ ...base, microUsd, unit: "output", measured: true, megapixels: size ? (Number(size[1]) * Number(size[2])) / 1_000_000 : null, label });
    }
  }
  if (!prices.some((price) => !price.extra && price.unit !== "input")) throw missing("no_price");
  return prices;
}

const vendorCodeOf = (errors: RunwareError[] | undefined): string | undefined => {
  const code = errors?.[0]?.code;
  return typeof code === "string" ? code.slice(0, 80) : undefined;
};

/** A task Runware did not take (reference/models-api.md, Errors). */
function failure(status: number, errors: RunwareError[] | undefined): ProviderError {
  const vendorCode = vendorCodeOf(errors);
  if (status === 401 || status === 403) return new ProviderRejected(ProviderErrorCode.authFailed, { vendorCode });
  if (status === 402) return new ProviderRejected(MediaErrorCode.balanceEmpty, { vendorCode });
  if (status === 429) return new ProviderUnavailable(ProviderErrorCode.rateLimited, { vendorCode });
  if (status >= 500) return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, { vendorCode });
  if (vendorCode && CONTENT_CODES.has(vendorCode)) return new ProviderRejected(MediaErrorCode.contentRejected, { vendorCode });
  if (vendorCode && INPUT_CODES.has(vendorCode)) return new ProviderRejected(MediaErrorCode.inputRejected, { vendorCode });
  return new ProviderRejected(ProviderErrorCode.invalidRequest, { vendorCode });
}

/** A task Runware took and could not finish. Not sent again here: a new try is a new task, for the caller to decide. */
function taskFailure(errors: RunwareError[]): ProviderError {
  const vendorCode = vendorCodeOf(errors);
  if (vendorCode && CONTENT_CODES.has(vendorCode)) return new ProviderRejected(MediaErrorCode.contentRejected, { vendorCode });
  if (vendorCode && INPUT_CODES.has(vendorCode)) return new ProviderRejected(MediaErrorCode.inputRejected, { vendorCode });
  return new ProviderUnavailable(MediaErrorCode.generationFailed, { vendorCode, retryable: false });
}
