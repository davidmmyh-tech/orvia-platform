import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import type { ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { simulatedWait } from "../../simulations";
import {
  GLB_MIME,
  IMAGE_MIME,
  type ImageRequest,
  MediaErrorCode,
  type MediaKind,
  type MediaModelFacts,
  type MediaModelOption,
  MediaOperation,
  type MediaPrice,
  type MediaProvider,
  type MediaResult,
  type Model3dRequest,
} from "../media.port";

export const SIMULATED_MEDIA_MODELS: Record<MediaKind, string> = { image: "simulated-image", model3d: "simulated-3d" };
/** A second image model, priced by quality and size, with a price for each picture sent after the first. */
export const SIMULATED_TIERED_IMAGE_MODEL = "simulated-image-tiered";

/** What the simulator charges: a cent a picture (four at high quality), 20 cents a 3D model (5 for a preview) and 15 more with materials. */
export const SIMULATED_MEDIA_COST = { image: 10_000, imageHigh: 40_000, model3d: 200_000, model3dPreview: 50_000, materials: 150_000 } as const;

const price = (microUsd: number, more: Partial<MediaPrice> = {}): MediaPrice => ({ microUsd, unit: "output", extra: false, measured: false, mode: null, quality: null, maxMegapixels: null, aboveMegapixels: null, megapixels: null, after: null, label: null, ...more });

const FACTS: Record<string, Omit<MediaModelFacts, "model">> = {
  [SIMULATED_MEDIA_MODELS.image]: { kind: "image", prices: [price(SIMULATED_MEDIA_COST.image)], qualities: [], size: { min: 64, max: 2048, step: 16 }, maxInputs: 4, takesPrompt: true, materials: false, profile: { kind: "image" } },
  [SIMULATED_TIERED_IMAGE_MODEL]: {
    kind: "image",
    prices: [
      price(SIMULATED_MEDIA_COST.image, { quality: "low", maxMegapixels: 2, label: "Low · Up to 2 MP" }),
      price(SIMULATED_MEDIA_COST.image * 2, { quality: "low", aboveMegapixels: 2, label: "Low · Above 2 MP" }),
      price(SIMULATED_MEDIA_COST.imageHigh, { quality: "high", maxMegapixels: 2, label: "High · Up to 2 MP" }),
      price(SIMULATED_MEDIA_COST.imageHigh * 2, { quality: "high", aboveMegapixels: 2, label: "High · Above 2 MP" }),
      price(5_000, { unit: "input", extra: true, after: 1, label: "Each picture after the first" }),
    ],
    qualities: ["low", "high"],
    size: { min: 64, max: 4096, step: 16 },
    maxInputs: 4,
    takesPrompt: true,
    materials: false,
    profile: { kind: "image" },
  },
  [SIMULATED_MEDIA_MODELS.model3d]: {
    kind: "model3d",
    prices: [price(SIMULATED_MEDIA_COST.model3d), price(SIMULATED_MEDIA_COST.materials, { extra: true, label: "Materials" })],
    qualities: [],
    size: null,
    maxInputs: 8,
    takesPrompt: true,
    materials: true,
    profile: { kind: "model3d" },
  },
};

/** The smallest file a 3D viewer accepts: a GLB header and an empty scene. */
function emptyGlb(): Buffer {
  const json = Buffer.from(JSON.stringify({ asset: { version: "2.0", generator: "Orvistra simulator" }, scenes: [{ nodes: [] }], scene: 0 }));
  const padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(20);
  header.write("glTF", 0, "latin1");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + padded.length, 8);
  header.writeUInt32LE(padded.length, 12);
  header.write("JSON", 16, "latin1");
  return Buffer.concat([header, padded]);
}

/**
 * Makes files without a model, for tests (needs SIMULATIONS_ENABLED). A picture is one flat colour,
 * taken from the prompt, in the size and format asked; a 3D model is an empty GLB. Markers in the
 * prompt: `+unavailable` fails before the task is taken; `+nofunds` and `+refused` are refused (an
 * empty balance, the content rules); `+failed` is a task that was taken and could not finish;
 * `+nocost` reports no cost; `+costly` reports 5 US dollars. A request with no prompt fails with
 * `failWith` when a test sets it. Any model named `simulated-…` exists, except `simulated-missing`.
 * Tests read `requests` to see what was asked (never logged).
 */
export class SimulatedMediaModel implements MediaProvider {
  readonly name = "simulated";
  readonly defaultModels = SIMULATED_MEDIA_MODELS;
  /** Fails every call with this, as a provider that is down would. */
  failWith: Error | null = null;
  factsFailWith: Error | null = null;
  /** Replaces what a model's facts say, by model. */
  readonly factsNow = new Map<string, Omit<MediaModelFacts, "model">>();
  readonly requests: Array<{ kind: MediaKind; model: string; prompt: string | null; width?: number; height?: number; format?: string; quality?: string; inputs: number; materials?: boolean; detail?: string; seed?: number }> = [];

  /** `callDelayMs`: the wait before any call answers (SIMULATIONS_DELAY_MS). */
  constructor(private readonly options: { log: ProviderLog; callDelayMs?: number }) {}

  async generateImage(request: ImageRequest): Promise<MediaResult> {
    this.requests.push({ kind: "image", model: request.model, prompt: request.prompt, width: request.width, height: request.height, format: request.format, quality: request.quality, inputs: request.inputs?.length ?? 0 });
    await this.take(MediaOperation.image, request.prompt, request.signal);
    const [r, g, b] = createHash("sha256").update(request.prompt).digest();
    const picture = sharp({ create: { width: request.width, height: request.height, channels: 3, background: { r: r!, g: g!, b: b! } } });
    const bytes = await (request.format === "png" ? picture.png() : request.format === "jpeg" ? picture.jpeg() : picture.webp()).toBuffer();
    return this.done(MediaOperation.image, { bytes, ...IMAGE_MIME[request.format] }, request.prompt, request.quality === "high" ? SIMULATED_MEDIA_COST.imageHigh : SIMULATED_MEDIA_COST.image);
  }

  async generate3d(request: Model3dRequest): Promise<MediaResult> {
    this.requests.push({ kind: "model3d", model: request.model, prompt: request.prompt ?? null, inputs: request.inputs?.length ?? 0, materials: request.materials ?? false, detail: request.detail, seed: request.seed });
    await this.take(MediaOperation.model3d, request.prompt ?? "", request.signal);
    return this.done(MediaOperation.model3d, { bytes: emptyGlb(), ...GLB_MIME }, request.prompt ?? "", (request.detail === "preview" ? SIMULATED_MEDIA_COST.model3dPreview : SIMULATED_MEDIA_COST.model3d) + (request.materials ? SIMULATED_MEDIA_COST.materials : 0));
  }

  async facts(model: string): Promise<MediaModelFacts> {
    const base = { provider: this.name, operation: MediaOperation.facts };
    await simulatedWait(this.options.callDelayMs);
    if (this.factsFailWith) throw this.factsFailWith;
    const facts = this.factsNow.get(model) ?? FACTS[model] ?? (model.startsWith("simulated-") && model !== "simulated-missing" ? FACTS[model.includes("3d") ? SIMULATED_MEDIA_MODELS.model3d : SIMULATED_MEDIA_MODELS.image] : undefined);
    if (!facts) {
      this.options.log.warn({ ...base, event: ProviderEvent.callRejected, attempt: 1, durationMs: 0, errorCode: MediaErrorCode.modelMissing }, "Provider refused the call");
      throw new ProviderRejected(MediaErrorCode.modelMissing, base);
    }
    this.options.log.info({ ...base, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    return { model, ...facts, prices: facts.prices.map((item) => ({ ...item })), profile: { ...facts.profile } };
  }

  async models(kind: MediaKind): Promise<MediaModelOption[]> {
    await simulatedWait(this.options.callDelayMs);
    if (this.factsFailWith) throw this.factsFailWith;
    this.options.log.info({ provider: this.name, operation: MediaOperation.models, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    const all: MediaModelOption[] = [
      { model: SIMULATED_MEDIA_MODELS.image, name: "Simulated image", creator: "Orvistra tests", kind: "image" },
      { model: SIMULATED_TIERED_IMAGE_MODEL, name: "Simulated image, tiered", creator: null, kind: "image" },
      { model: SIMULATED_MEDIA_MODELS.model3d, name: "Simulated 3D", creator: "Orvistra tests", kind: "model3d" },
    ];
    return all.filter((option) => option.kind === kind);
  }

  /** The part every call shares: the wait, the stop signal and the failures a prompt asks for. */
  private async take(operation: string, prompt: string, signal: AbortSignal | undefined): Promise<void> {
    const base = { provider: this.name, operation };
    signal?.throwIfAborted();
    await simulatedWait(this.options.callDelayMs);
    signal?.throwIfAborted();
    const fail = (error: ProviderRejected | ProviderUnavailable, refused: boolean): never => {
      if (refused) this.options.log.warn({ ...base, event: ProviderEvent.callRejected, attempt: 1, durationMs: 0, errorCode: error.errorCode }, "Provider refused the call");
      else this.options.log.error({ ...base, event: ProviderEvent.callFailed, attempt: 1, durationMs: 0, errorCode: error.errorCode }, "Provider call failed");
      throw error;
    };
    if (this.failWith) throw this.failWith;
    if (prompt.includes("+unavailable")) fail(new ProviderUnavailable(ProviderErrorCode.unreachable, base), false);
    if (prompt.includes("+nofunds")) fail(new ProviderRejected(MediaErrorCode.balanceEmpty, { ...base, vendorCode: "simulatedRefusal" }), true);
    if (prompt.includes("+refused")) fail(new ProviderRejected(MediaErrorCode.contentRejected, { ...base, vendorCode: "simulatedRefusal" }), true);
    if (prompt.includes("+failed")) fail(new ProviderUnavailable(MediaErrorCode.generationFailed, { ...base, retryable: false }), false);
  }

  private done(operation: string, file: MediaResult["file"], prompt: string, costMicroUsd: number): MediaResult {
    this.options.log.info({ provider: this.name, operation, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    return { taskId: randomUUID(), file, costMicroUsd: prompt.includes("+nocost") ? null : prompt.includes("+costly") ? 5_000_000 : costMicroUsd };
  }
}
