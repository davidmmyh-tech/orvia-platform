import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import type { ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { simulatedWait } from "../../simulations";
import {
  AUDIO_MIME,
  ENDING_SECONDS_MAX,
  type FileKind,
  GLB_MIME,
  IMAGE_MIME,
  type ImageRequest,
  JOIN_MAX,
  JOIN_MIN,
  type JoinRequest,
  looksLike,
  MediaErrorCode,
  type MediaKind,
  type MediaModelFacts,
  type MediaModelOption,
  MediaOperation,
  type MediaPrice,
  type MediaProvider,
  type MediaResult,
  type MixRequest,
  type Model3dRequest,
  type MusicRequest,
  type SoundKind,
  type TranscriptRequest,
  type TranscriptResult,
  type SpeechRequest,
  VIDEO_MIME,
  type VideoRequest,
} from "../media.port";

export const SIMULATED_MEDIA_MODELS: Record<FileKind, string> = { image: "simulated-image", model3d: "simulated-3d", video: "simulated-video" };
/** The simulated music model and speech model. Not defaults: used only once staff (a test) choose them. */
export const SIMULATED_SOUND_MODELS: Record<SoundKind, string> = { music: "simulated-music", speech: "simulated-speech", transcript: "simulated-transcript" };
/** What the simulator hears in a recording, unless the recording is a test's own words (`SAYS`). */
export const SIMULATED_TRANSCRIPT = "Make me three posts about the new bags";
/** A test's recording may carry the words it says after this mark, so what is heard can be chosen. */
export const SAYS = "says:";
/** The simulated speech model's voices: one for each language, and one for both. */
export const SIMULATED_VOICES = [
  { key: "nour", name: "Nour", languages: ["ar"] },
  { key: "adam", name: "Adam", languages: ["en"] },
  { key: "sam", name: "Sam", languages: ["ar", "en"] },
] as const;
/** The longest text the simulated speech model takes. */
export const SIMULATED_SPEECH_TEXT_MAX = 2000;
/** A second image model, priced by quality and size, with a price for each picture sent after the first. */
export const SIMULATED_TIERED_IMAGE_MODEL = "simulated-image-tiered";

/** What the simulator charges: a cent a picture (four at high quality), 20 cents a 3D model (5 for a preview) and 15 more with materials; 4 cents a second of video (2 at its low resolution) and a fifth of a cent to join clips; 3 cents a piece of music, 20 millionths of a dollar a character spoken and a fifth of a cent to mix sound onto a video. */
export const SIMULATED_MEDIA_COST = { image: 10_000, imageHigh: 40_000, model3d: 200_000, model3dPreview: 50_000, materials: 150_000, videoSecond: 40_000, videoSecondLow: 20_000, join: 2_000, music: 30_000, speechCharacter: 20, transcriptSecond: 30, mix: 2_000 } as const;
/** The simulated video model's resolutions, cheapest first. */
export const SIMULATED_VIDEO_RESOLUTIONS = ["480p", "720p"] as const;
/** What a simulated clip's `ref` starts with. */
const CLIP_REF = "simulated-clip:";
/** What the `ref` of a joined video, a piece of music and a voice starts with. */
const JOINED_REF = "simulated-joined:";
const MUSIC_REF = "simulated-music:";
const VOICE_REF = "simulated-voice:";

const price = (microUsd: number, more: Partial<MediaPrice> = {}): MediaPrice => ({ microUsd, unit: "output", extra: false, measured: false, mode: null, quality: null, maxMegapixels: null, aboveMegapixels: null, megapixels: null, after: null, label: null, ...more });

const NO_VOICE = { voices: [], textMax: null, lastFrame: false };

const FACTS: Record<string, Omit<MediaModelFacts, "model">> = {
  [SIMULATED_MEDIA_MODELS.image]: { kind: "image", prices: [price(SIMULATED_MEDIA_COST.image)], qualities: [], size: { min: 64, max: 2048, step: 16 }, seconds: null, maxInputs: 4, takesPrompt: true, materials: false, ...NO_VOICE, profile: { kind: "image" } },
  [SIMULATED_SOUND_MODELS.music]: { kind: "music", prices: [price(SIMULATED_MEDIA_COST.music)], qualities: [], size: null, seconds: { min: 30, max: 300 }, maxInputs: 0, takesPrompt: true, materials: false, ...NO_VOICE, profile: { kind: "music" } },
  [SIMULATED_SOUND_MODELS.speech]: {
    kind: "speech",
    prices: [price(SIMULATED_MEDIA_COST.speechCharacter, { unit: "character" })],
    qualities: [],
    size: null,
    seconds: null,
    maxInputs: 0,
    lastFrame: false,
    takesPrompt: false,
    materials: false,
    voices: SIMULATED_VOICES.map((voice) => ({ key: voice.key, name: voice.name, languages: [...voice.languages] })),
    textMax: SIMULATED_SPEECH_TEXT_MAX,
    profile: { kind: "speech" },
  },
  [SIMULATED_SOUND_MODELS.transcript]: { kind: "transcript", prices: [price(SIMULATED_MEDIA_COST.transcriptSecond, { unit: "second" })], qualities: [], size: null, seconds: null, maxInputs: 0, takesPrompt: false, materials: false, ...NO_VOICE, profile: { kind: "transcript" } },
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
    seconds: null,
    maxInputs: 4,
    takesPrompt: true,
    materials: false,
    ...NO_VOICE,
    profile: { kind: "image" },
  },
  [SIMULATED_MEDIA_MODELS.model3d]: {
    kind: "model3d",
    prices: [price(SIMULATED_MEDIA_COST.model3d), price(SIMULATED_MEDIA_COST.materials, { extra: true, label: "Materials" })],
    qualities: [],
    size: null,
    seconds: null,
    maxInputs: 8,
    takesPrompt: true,
    materials: true,
    ...NO_VOICE,
    profile: { kind: "model3d" },
  },
  [SIMULATED_MEDIA_MODELS.video]: {
    kind: "video",
    prices: [price(SIMULATED_MEDIA_COST.videoSecondLow, { unit: "second", quality: "480p", label: "480p" }), price(SIMULATED_MEDIA_COST.videoSecond, { unit: "second", quality: "720p", label: "720p" })],
    qualities: [...SIMULATED_VIDEO_RESOLUTIONS],
    size: null,
    seconds: { min: 5, max: 15 },
    maxInputs: 1,
    takesPrompt: true,
    materials: false,
    ...NO_VOICE,
    lastFrame: true,
    profile: { kind: "video" },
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
 * The smallest thing that reads as an MP4: its opening `ftyp` box, then a `free` box of padding that
 * carries the note. Nothing plays it; tests check what kind of file it is and what it was made from.
 */
function tinyMp4(note: string): Buffer {
  const ftyp = Buffer.alloc(24);
  ftyp.writeUInt32BE(24, 0);
  ftyp.write("ftypisom", 4, "latin1");
  ftyp.writeUInt32BE(0x200, 12);
  ftyp.write("isomiso2", 16, "latin1");
  const body = Buffer.from(note.padEnd(64, " "), "utf8");
  const free = Buffer.alloc(8);
  free.writeUInt32BE(8 + body.length, 0);
  free.write("free", 4, "latin1");
  return Buffer.concat([ftyp, free, body]);
}

/** The smallest thing that reads as an MP3: an empty ID3 tag, then the note. Nothing plays it. */
function tinyMp3(note: string): Buffer {
  const header = Buffer.alloc(10);
  header.write("ID3", 0, "latin1");
  header.writeUInt8(4, 3);
  return Buffer.concat([header, Buffer.from(note.padEnd(32, " "), "utf8")]);
}

/**
 * Makes files without a model, for tests (needs SIMULATIONS_ENABLED). A picture is one flat colour,
 * taken from the prompt, in the size and format asked; a 3D model is an empty GLB; a clip and a
 * joined video are the opening of an MP4 and padding, and a join takes only clips this simulator
 * made (`joinFailWith` fails it, as a prompt's markers cannot: a join has no prompt). Music and a
 * voice are the opening of an MP3 and a note (a voice's text takes the same markers as a prompt);
 * a mix takes only a joined video, music and a voice this simulator made, or a video's own bytes,
 * and answers an MP4 whose note says what was mixed (`mixFailWith` fails it). Markers in the
 * prompt: `+unavailable` fails before the task is taken; `+nofunds` and `+refused` are refused (an
 * empty balance, the content rules); `+failed` is a task that was taken and could not finish;
 * `+nocost` reports no cost; `+costly` reports 5 US dollars. A request with no prompt fails with
 * `failWith` when a test sets it. Any model named `simulated-…` exists, except `simulated-missing`.
 * Tests read `requests` to see what was asked (never logged).
 */
export class SimulatedMediaModel implements MediaProvider {
  readonly name = "simulated";
  readonly defaultModels = SIMULATED_MEDIA_MODELS;
  readonly soundModels = SIMULATED_SOUND_MODELS;
  /** Fails every call with this, as a provider that is down would. */
  failWith: Error | null = null;
  factsFailWith: Error | null = null;
  /** Fails every join with this. */
  joinFailWith: Error | null = null;
  /** Fails every mix with this. */
  mixFailWith: Error | null = null;
  /** The clips made, by their `ref`: what a join may be asked for. */
  private readonly clips = new Set<string>();
  /** The joined videos, music and voices made, by their `ref`: what a mix may be asked for. */
  private readonly sounds = new Set<string>();
  /** Replaces what a model's facts say, by model. */
  readonly factsNow = new Map<string, Omit<MediaModelFacts, "model">>();
  readonly requests: Array<{ kind: MediaKind; model: string; prompt: string | null; width?: number; height?: number; format?: string; quality?: string; inputs: number; materials?: boolean; detail?: string; seed?: number; seconds?: number; resolution?: string; text?: string; language?: string; voice?: string }> = [];
  /** The joins asked for: how many clips, and the size. */
  readonly joins: Array<{ refs: string[]; width: number; height: number; overlay: Buffer | null; ending: { picture: Buffer; seconds: number } | null; scrub: boolean }> = [];
  /** The mixes asked for: whether the video came as its own bytes, and what was put on it. */
  readonly mixes: Array<{ video: "ref" | "bytes"; music: boolean; voice: boolean; seconds: number }> = [];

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

  async generateVideo(request: VideoRequest): Promise<MediaResult> {
    this.requests.push({ kind: "video", model: request.model, prompt: request.prompt, inputs: request.last ? 2 : 1, seconds: request.seconds, resolution: request.resolution });
    await this.take(MediaOperation.video, request.prompt, request.signal);
    const ref = `${CLIP_REF}${randomUUID()}`;
    this.clips.add(ref);
    const perSecond = request.resolution === SIMULATED_VIDEO_RESOLUTIONS[0] ? SIMULATED_MEDIA_COST.videoSecondLow : SIMULATED_MEDIA_COST.videoSecond;
    return { ...this.done(MediaOperation.video, { bytes: tinyMp4(`clip ${request.seconds}s`), ...VIDEO_MIME }, request.prompt, perSecond * request.seconds), ref };
  }

  async joinVideos(request: JoinRequest): Promise<MediaResult> {
    this.joins.push({ refs: [...request.refs], width: request.width, height: request.height, overlay: request.overlay?.bytes ?? null, ending: request.ending ? { picture: request.ending.picture.bytes, seconds: request.ending.seconds } : null, scrub: request.scrub ?? false });
    await this.take(MediaOperation.join, "", request.signal);
    if (this.joinFailWith) throw this.joinFailWith;
    const base = { provider: this.name, operation: MediaOperation.join };
    // One clip alone is joined only to have something put on it, or for a scroll.
    const fewest = request.overlay || request.ending || request.scrub ? 1 : JOIN_MIN;
    const known = request.refs.length >= fewest && request.refs.length <= JOIN_MAX && request.refs.every((ref) => this.clips.has(ref));
    const marked = (!request.overlay || looksLike(request.overlay.bytes, "png")) && (!request.ending || (Number.isInteger(request.ending.seconds) && request.ending.seconds >= 1 && request.ending.seconds <= ENDING_SECONDS_MAX));
    if (!known || !marked || !Number.isInteger(request.width) || !Number.isInteger(request.height) || request.width < 2 || request.height < 2) {
      this.options.log.warn({ ...base, event: ProviderEvent.callRejected, attempt: 1, durationMs: 0, errorCode: ProviderErrorCode.invalidRequest }, "Provider refused the call");
      throw new ProviderRejected(ProviderErrorCode.invalidRequest, { ...base, vendorCode: !known ? "refs" : !marked ? "marks" : "size" });
    }
    const ref = `${JOINED_REF}${randomUUID()}`;
    this.sounds.add(ref);
    return { ...this.done(MediaOperation.join, { bytes: tinyMp4(`joined ${request.refs.length} clips ${request.width}x${request.height}`), ...VIDEO_MIME }, "", SIMULATED_MEDIA_COST.join), ref };
  }

  async generateMusic(request: MusicRequest): Promise<MediaResult> {
    this.requests.push({ kind: "music", model: request.model, prompt: request.prompt, inputs: 0, seconds: request.seconds });
    await this.take(MediaOperation.music, request.prompt, request.signal);
    if (request.profile.kind !== "music" || !Number.isFinite(request.seconds) || request.seconds < 1) this.refuse(MediaOperation.music, "profile");
    const ref = `${MUSIC_REF}${randomUUID()}`;
    this.sounds.add(ref);
    return { ...this.done(MediaOperation.music, { bytes: tinyMp3(`music ${request.seconds}s`), ...AUDIO_MIME }, request.prompt, SIMULATED_MEDIA_COST.music), ref };
  }

  async generateSpeech(request: SpeechRequest): Promise<MediaResult> {
    this.requests.push({ kind: "speech", model: request.model, prompt: null, inputs: 0, text: request.text, language: request.language, voice: request.voice });
    await this.take(MediaOperation.speech, request.text, request.signal);
    const voice = SIMULATED_VOICES.find((each) => each.key === request.voice);
    if (request.profile.kind !== "speech" || request.text.trim() === "" || request.text.length > SIMULATED_SPEECH_TEXT_MAX) this.refuse(MediaOperation.speech, "text");
    if (!voice || !(voice.languages as readonly string[]).includes(request.language)) this.refuse(MediaOperation.speech, voice ? "language" : "voice");
    const ref = `${VOICE_REF}${randomUUID()}`;
    this.sounds.add(ref);
    return { ...this.done(MediaOperation.speech, { bytes: tinyMp3(`voice ${request.voice} ${request.language}`), ...AUDIO_MIME }, request.text, SIMULATED_MEDIA_COST.speechCharacter * request.text.length), ref };
  }

  /** Ten seconds of talk, whatever the recording. */
  async transcribe(request: TranscriptRequest): Promise<TranscriptResult> {
    const heard = request.audio.bytes.toString("utf8");
    const at = heard.indexOf(SAYS);
    const text = at < 0 ? SIMULATED_TRANSCRIPT : heard.slice(at + SAYS.length).trim();
    this.requests.push({ kind: "transcript", model: request.model, prompt: null, inputs: 1 });
    await this.take(MediaOperation.transcript, text, request.signal);
    if (request.profile.kind !== "transcript" || request.audio.bytes.length === 0) this.refuse(MediaOperation.transcript, "audio");
    const { taskId, costMicroUsd } = this.done(MediaOperation.transcript, { bytes: Buffer.alloc(0), ...AUDIO_MIME }, text, SIMULATED_MEDIA_COST.transcriptSecond * 10);
    return { taskId, text, costMicroUsd };
  }

  async mixVideo(request: MixRequest): Promise<MediaResult> {
    const own = "bytes" in request.video;
    this.mixes.push({ video: own ? "bytes" : "ref", music: request.music !== null, voice: request.voice !== null, seconds: request.seconds });
    await this.take(MediaOperation.mix, "", request.signal);
    if (this.mixFailWith) throw this.mixFailWith;
    if (request.music === null && request.voice === null) this.refuse(MediaOperation.mix, "nothing_to_mix");
    const video = request.video;
    const known =
      // A video of one clip is that clip: its ref is a video's too.
      ("bytes" in video ? video.bytes.length > 0 : (video.ref.startsWith(JOINED_REF) && this.sounds.has(video.ref)) || this.clips.has(video.ref)) &&
      (request.music === null || (request.music.startsWith(MUSIC_REF) && this.sounds.has(request.music))) &&
      (request.voice === null || (request.voice.startsWith(VOICE_REF) && this.sounds.has(request.voice)));
    if (!known || !Number.isFinite(request.seconds) || request.seconds <= 0) this.refuse(MediaOperation.mix, known ? "seconds" : "refs");
    const what = [request.music !== null ? "music" : null, request.voice !== null ? "voice" : null].filter(Boolean).join("+");
    return this.done(MediaOperation.mix, { bytes: tinyMp4(`mixed ${what} ${request.seconds}s`), ...VIDEO_MIME }, "", SIMULATED_MEDIA_COST.mix);
  }

  private refuse(operation: string, vendorCode: string): never {
    const base = { provider: this.name, operation };
    this.options.log.warn({ ...base, event: ProviderEvent.callRejected, attempt: 1, durationMs: 0, errorCode: ProviderErrorCode.invalidRequest }, "Provider refused the call");
    throw new ProviderRejected(ProviderErrorCode.invalidRequest, { ...base, vendorCode });
  }

  async facts(model: string): Promise<MediaModelFacts> {
    const base = { provider: this.name, operation: MediaOperation.facts };
    await simulatedWait(this.options.callDelayMs);
    if (this.factsFailWith) throw this.factsFailWith;
    const like = model.includes("3d") ? SIMULATED_MEDIA_MODELS.model3d : model.includes("video") ? SIMULATED_MEDIA_MODELS.video : model.includes("music") ? SIMULATED_SOUND_MODELS.music : model.includes("transcript") ? SIMULATED_SOUND_MODELS.transcript : model.includes("speech") ? SIMULATED_SOUND_MODELS.speech : SIMULATED_MEDIA_MODELS.image;
    const facts = this.factsNow.get(model) ?? FACTS[model] ?? (model.startsWith("simulated-") && model !== "simulated-missing" ? FACTS[like] : undefined);
    if (!facts) {
      this.options.log.warn({ ...base, event: ProviderEvent.callRejected, attempt: 1, durationMs: 0, errorCode: MediaErrorCode.modelMissing }, "Provider refused the call");
      throw new ProviderRejected(MediaErrorCode.modelMissing, base);
    }
    this.options.log.info({ ...base, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    return { model, ...facts, prices: facts.prices.map((item) => ({ ...item })), seconds: facts.seconds ? { ...facts.seconds } : null, voices: facts.voices.map((voice) => ({ ...voice, languages: [...voice.languages] })), profile: { ...facts.profile } };
  }

  async models(kind: MediaKind): Promise<MediaModelOption[]> {
    await simulatedWait(this.options.callDelayMs);
    if (this.factsFailWith) throw this.factsFailWith;
    this.options.log.info({ provider: this.name, operation: MediaOperation.models, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    const all: MediaModelOption[] = [
      { model: SIMULATED_MEDIA_MODELS.image, name: "Simulated image", creator: "Orvistra tests", kind: "image" },
      { model: SIMULATED_TIERED_IMAGE_MODEL, name: "Simulated image, tiered", creator: null, kind: "image" },
      { model: SIMULATED_MEDIA_MODELS.model3d, name: "Simulated 3D", creator: "Orvistra tests", kind: "model3d" },
      { model: SIMULATED_MEDIA_MODELS.video, name: "Simulated video", creator: "Orvistra tests", kind: "video" },
      { model: SIMULATED_SOUND_MODELS.music, name: "Simulated music", creator: "Orvistra tests", kind: "music" },
      { model: SIMULATED_SOUND_MODELS.speech, name: "Simulated speech", creator: "Orvistra tests", kind: "speech" },
      { model: SIMULATED_SOUND_MODELS.transcript, name: "Simulated transcript", creator: "Orvistra tests", kind: "transcript" },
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
    return { taskId: randomUUID(), file, costMicroUsd: prompt.includes("+nocost") ? null : prompt.includes("+costly") ? 5_000_000 : costMicroUsd, ref: null };
  }
}
