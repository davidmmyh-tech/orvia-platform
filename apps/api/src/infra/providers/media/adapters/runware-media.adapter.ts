import { randomUUID } from "node:crypto";
import { usdToMicroUp } from "../../ai/text-model.port";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderError, ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import {
  AUDIO_MIME,
  ENDING_SECONDS_MAX,
  type FileKind,
  GLB_MIME,
  IMAGE_MIME,
  type ImageFormat,
  type ImageRequest,
  JOIN_MAX,
  JOIN_MIN,
  type JoinRequest,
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
  type MediaVoice,
  type MixRequest,
  type Model3dRequest,
  type MusicRequest,
  type SoundKind,
  type TranscriptRequest,
  type TranscriptResult,
  SPEECH_LANGUAGES,
  type SpeechLanguage,
  type SpeechRequest,
  VIDEO_MIME,
  type VideoRequest,
} from "../media.port";

export const RUNWARE_MEDIA_API_URL = "https://api.runware.ai/v1";
/** Runware's public model catalog: every model with its AIR id, status and the address of its schema. */
export const RUNWARE_MEDIA_CATALOG_URL = "https://runware.ai/docs/models/index.json";
/** A model's schema is only ever read from here, whatever the catalog says. */
const SCHEMA_PREFIX = "https://runware.ai/docs/models/";
/** The defaults (plan 08, section 17), until staff choose others in the admin. */
export const RUNWARE_DEFAULT_MEDIA_MODELS: Record<FileKind, string> = { image: "ideogram:4.6@0", model3d: "microsoft:trellis-2@4b", video: "minimax:h3@max-turbo" };
/**
 * A music model and a speech model this adapter was written against (docs/providers/runware/README.md,
 * Sound): the first takes a length and an instrumental setting, the second lists Egyptian Arabic.
 * Not defaults: nothing uses one until staff choose it.
 */
export const RUNWARE_SOUND_MODELS: Record<SoundKind, string> = { music: "runware:ace-step@v1.5-turbo", speech: "xai:tts@0", transcript: "microsoft:mai-transcribe@2.5" };
/** Runware's own tool that runs one FFmpeg command over files at public addresses: how clips are joined, and how sound is put on a video. */
export const RUNWARE_JOIN_MODEL = "runware:ffmpeg@0";

/** How long Runware keeps the finished file open at its address (no key is needed there). We fetch it at once. */
const OUTPUT_TTL_SECONDS = 600;
/** A clip's address is also what the join reads it from, after the video's other clips are made: kept open longer. */
const CLIP_TTL_SECONDS = 2 * 60 * 60;
/** Every clip is brought to this many frames a second before the join: clips that differ cannot be joined. */
const JOIN_FPS = 24;
/**
 * A video a page's scroll moves through (`scrub`): every picture whole (`-g 1`), so any moment is
 * shown without working out the ones before it, half as many of them, which a hand on a scrollbar
 * does not see, and none that waits for a later one.
 */
const SCRUB_FPS = 12;
const SCRUB_OPTIONS = ["-g", "1", "-bf", "0", "-crf", "24"];
/**
 * The levels of a mix (`mixFilter`). Music alone plays at a quarter of its level (about 12 dB
 * down); under a voice it is pressed down further while the voice speaks, and comes back when it
 * stops. The music fades out over the video's last moments. To be set by ear on real files
 * (docs/providers/runware/README.md, Live checks owed).
 */
export const MIX = { musicLevel: 0.25, fadeSeconds: 1.5, duck: { threshold: 0.05, ratio: 8, attackMs: 20, releaseMs: 500 } } as const;
const SUBMIT_DELAYS_MS = [1_000, 4_000];
/** Between two looks at a running task; the last value repeats. */
const POLL_DELAYS_MS = [1_000, 2_000, 3_000, 5_000];
/** A task whose arrival is not known is given this many looks before it is taken as lost. */
const LOST_AFTER_LOOKS = 4;
/** What one call makes: a file of a kind, the join of several clips, or a video with its sound mixed on. */
type Made = MediaKind | "join" | "mix";
const MAX_BYTES: Record<Made, number> = { image: 40 * 1024 * 1024, model3d: 150 * 1024 * 1024, video: 200 * 1024 * 1024, join: 200 * 1024 * 1024, mix: 200 * 1024 * 1024, music: 40 * 1024 * 1024, speech: 40 * 1024 * 1024, transcript: 0 };
const WAIT_MS: Record<Made, number> = { image: 5 * 60_000, model3d: 20 * 60_000, video: 20 * 60_000, join: 10 * 60_000, mix: 10 * 60_000, music: 10 * 60_000, speech: 5 * 60_000, transcript: 2 * 60_000 };

export interface RunwareMediaOptions {
  /** Never logged. */
  apiKey: string;
  log: ProviderLog;
  /** Tests pass a fake Runware; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** The longest a task is waited for, by kind (`join`: joining a video's clips; `mix`: putting sound on one). */
  waitMs?: Partial<Record<MediaKind | "join" | "mix", number>>;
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
  videoURL?: unknown;
  audioURL?: unknown;
  /** A file handed over with `mediaStorage`: where it then is. */
  mediaURL?: unknown;
  mediaUUID?: unknown;
  outputs?: { files?: Array<{ role?: unknown; url?: unknown }> };
  /** What was said in a recording. */
  text?: unknown;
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
  oneOf?: Array<{ const?: unknown; type?: unknown; minimum?: unknown; maximum?: unknown; description?: unknown }>;
  anyOf?: Array<{ const?: unknown; description?: unknown }>;
  type?: unknown;
  maxLength?: unknown;
  minimum?: unknown;
  maximum?: unknown;
  multipleOf?: unknown;
  maxItems?: unknown;
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
}
interface ModelSchema {
  info?: {
    "x-modes"?: Array<{ inputs?: unknown; frames?: unknown }>;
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
  inputs: "referenceImages" | "images" | "image" | "frameImages" | null;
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
  /** Video: it is asked for a resolution by name. */
  resolution: boolean;
  /** Video: it takes a last frame beside the first. */
  lastFrame: boolean;
  /** Video: it can add sound, so it is told not to. */
  audio: boolean;
  /** Music: how it is asked for no voice. `flag`: its `settings.instrumental`. `language`: its `settings.vocalLanguage` set to `unknown`, with no lyrics sent. */
  instrumental: "flag" | "language" | null;
  /** Music: it is asked for a length in seconds, between these. Null: it makes one fixed length. */
  duration: { min: number; max: number } | null;
  /** Speech: where the language goes (`speech.language`, or `settings.languageBoost`), and what each of ours is called there. Null: it takes none, and reads it from the text. */
  language: { field: "speech" | "settings"; codes: Partial<Record<SpeechLanguage, string>> } | null;
  /** Speech: the keys of its voices. */
  voices: string[];
  /** A recording written down: it can leave out "um" and words said twice. */
  clean: boolean;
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
const UNIT: Record<string, MediaPrice["unit"]> = { output: "output", inputImage: "input", outputMegapixel: "megapixel", durationSecond: "second", character: "character", utf8Byte: "byte" };
/** A video model is one that starts from a picture: a video is never made from words alone (videos.md). The catalog does not tell music from speech: both are `text-to-audio`, and a model's schema says which it is. */
const CAPABILITIES: Record<FileKind | "audio" | "transcript", string[]> = { image: ["text-to-image", "image-to-image"], model3d: ["text-to-3d", "image-to-3d"], video: ["image-to-video"], audio: ["text-to-audio"], transcript: ["audio-to-text"] };
const TASK_TYPE: Record<MediaKind, string> = { image: "imageInference", model3d: "3dInference", video: "videoInference", music: "audioInference", speech: "audioInference", transcript: "caption" };
const JOIN_TASK_TYPE = "tools";
const STORAGE_TASK_TYPE = "mediaStorage";
const OPERATION: Record<Made, string> = { image: MediaOperation.image, model3d: MediaOperation.model3d, video: MediaOperation.video, join: MediaOperation.join, mix: MediaOperation.mix, music: MediaOperation.music, speech: MediaOperation.speech, transcript: MediaOperation.transcript };
/** What Runware calls each of our languages, the first a model lists being used: Egyptian Arabic where it is named, else Arabic. */
const LANGUAGE_CODES: Record<SpeechLanguage, RegExp[]> = { ar: [/^ar-EG$/i, /^ar$/i, /^ar-/i, /^arabic$/i], en: [/^en$/i, /^en-US$/i, /^en-/i, /^english$/i] };
/** A voice named after a language (`Arabic_CalmWoman`) is offered for that language alone; after another language, for none of ours. */
const VOICE_LANGUAGE = /^([a-z]+)[_ ]/i;
const VOICE_LANGUAGE_NAMES: Record<string, SpeechLanguage> = { arabic: "ar", english: "en" };
const OTHER_LANGUAGES = new Set(["chinese", "japanese", "cantonese", "korean", "spanish", "portuguese", "french", "indonesian", "german", "russian", "italian", "dutch", "vietnamese", "turkish", "ukrainian", "thai", "polish", "romanian", "greek", "czech", "finnish", "hindi"]);
/** Runware's own refusals of what was asked, sent or made. */
const CONTENT_CODES = new Set(["rejectedContent", "rejectedRequest"]);
const INPUT_CODES = new Set(["invalidMedia", "unreachableMedia"]);
/** A task Runware already has under this id: the first one keeps running. */
const CONFLICT_CODE = "conflictTaskUUID";

const letters = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const kindOf = (capabilities: unknown): FileKind | "audio" | "transcript" | null => {
  if (!Array.isArray(capabilities)) return null;
  // A chat model that also hears is a text model: only one made to write recordings down is offered.
  if (CAPABILITIES.transcript.some((name) => capabilities.includes(name)) && !capabilities.includes("text-to-text")) return "transcript";
  if (CAPABILITIES.model3d.some((name) => capabilities.includes(name))) return "model3d";
  if (CAPABILITIES.video.some((name) => capabilities.includes(name))) return "video";
  if (CAPABILITIES.audio.some((name) => capabilities.includes(name))) return "audio";
  return CAPABILITIES.image.some((name) => capabilities.includes(name)) ? "image" : null;
};
/** Whether a catalog entry may be a model of this kind: every model that makes sound from words is listed for music and for speech alike, and which it is shows when it is chosen (`facts`). */
const mayBe = (capabilities: unknown, kind: MediaKind): boolean => kindOf(capabilities) === (kind === "music" || kind === "speech" ? "audio" : kind);

/**
 * The filter graph that joins a video's clips (`joinVideos`): inputs 0 to n-1 are the clips, each
 * scaled to the video's size at one frame rate (`fps`; left out, the join's own) and played one after the other. Then, when there is
 * one, the overlay (the next input: a see-through picture of the video's size, a logo) is laid
 * over them at the top left, where it stays for every frame; and, when there is one, the ending
 * (the last input: a still read for as long as it is shown) follows, scaled the same way. Only
 * `scale`, `setsar`, `fps`, `concat` and `overlay`. Its one output is `[v]`.
 */
export function joinFilter(input: { clips: number; size: string; overlay: boolean; ending: boolean; fps?: number }): string {
  const shaped = (from: string, to: string) => `[${from}]scale=${input.size},setsar=1,fps=${String(input.fps ?? JOIN_FPS)}[${to}]`;
  const clips = Array.from({ length: input.clips }, (_, index) => shaped(`${String(index)}:v`, `v${String(index)}`));
  // What the clips are once joined: the video itself, unless something is still to be put on it.
  const joined = input.overlay ? "j" : input.ending ? "o" : "v";
  const graph = input.clips === 1 ? [shaped("0:v", joined)] : [...clips, `${clips.map((_, index) => `[v${String(index)}]`).join("")}concat=n=${String(input.clips)}:v=1:a=0[${joined}]`];
  if (input.overlay) graph.push(`[j][${String(input.clips)}:v]overlay=0:0[${input.ending ? "o" : "v"}]`);
  if (input.ending) graph.push(shaped(`${String(input.clips + (input.overlay ? 1 : 0))}:v`, "e"), "[o][e]concat=n=2:v=1:a=0[v]");
  return graph.join(";");
}

/**
 * The filter graph that puts sound on a video (`mixVideo`): input 0 is the video, then the music
 * when there is some, then the voice. The music is cut to the video's length (its input is asked
 * to repeat, so a shorter piece covers it), brought down to its level and faded out at the end; with
 * a voice it is also pressed down while the voice speaks (the voice is the compressor's key). The
 * voice is cut at the video's end and padded to it, and the two are added without either being
 * turned down again. Its one output is `[a]`.
 */
export function mixFilter(input: { music: boolean; voice: boolean; seconds: number }): string {
  const length = String(input.seconds);
  const fadeAt = String(Math.max(0, Math.round((input.seconds - MIX.fadeSeconds) * 100) / 100));
  const cut = `atrim=0:${length},asetpts=PTS-STARTPTS`;
  const fade = `afade=t=out:st=${fadeAt}:d=${String(MIX.fadeSeconds)}`;
  if (!input.voice) return `[1:a]${cut},volume=${String(MIX.musicLevel)},${fade}[a]`;
  const voice = `[${input.music ? "2" : "1"}:a]${cut},apad=whole_dur=${length}`;
  if (!input.music) return `${voice}[a]`;
  const { threshold, ratio, attackMs, releaseMs } = MIX.duck;
  return [
    `${voice},asplit=2[voice][key]`,
    `[1:a]${cut},volume=${String(MIX.musicLevel)}[bed]`,
    `[bed][key]sidechaincompress=threshold=${String(threshold)}:ratio=${String(ratio)}:attack=${String(attackMs)}:release=${String(releaseMs)},${fade}[low]`,
    "[low][voice]amix=inputs=2:duration=first:normalize=0[a]",
  ].join(";");
}

/**
 * Runware media (docs/providers/runware/README.md; reference/models-api.md): one task for one file,
 * sent to run on its own (`deliveryMethod: async`) and looked up by its id until it is done, then
 * the file is fetched at once. A task id is made once and never sent as a new task again: Runware
 * bills every task that runs. A video's clips are joined by Runware's own FFmpeg tool, read from the
 * addresses Runware gave them, and its sound (music and a voice, each an `audioInference` task) is
 * put on it by the same tool. The only file that calls Runware for media. Prompts, scripts and
 * pictures are never logged.
 */
export class RunwareMediaModel implements MediaProvider {
  readonly name = "runware";
  readonly defaultModels = RUNWARE_DEFAULT_MEDIA_MODELS;
  readonly soundModels = RUNWARE_SOUND_MODELS;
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

  async generateVideo(request: VideoRequest): Promise<MediaResult> {
    const profile = profileOf(request.profile, "video");
    if (profile.inputs !== "frameImages" || !profile.formats.includes("MP4")) throw refused(MediaOperation.video, "profile");
    if (!Number.isInteger(request.seconds) || request.seconds < 1) throw refused(MediaOperation.video, "seconds");
    if (request.last && !profile.lastFrame) throw refused(MediaOperation.video, "last");
    const task = {
      taskType: TASK_TYPE.video,
      model: request.model,
      positivePrompt: request.prompt,
      duration: request.seconds,
      // No width or height: with a first frame the clip takes its shape from the picture.
      ...(profile.resolution && request.resolution ? { resolution: request.resolution } : {}),
      inputs: { frameImages: [{ image: dataUri(request.input), frame: "first" }, ...(request.last ? [{ image: dataUri(request.last), frame: "last" }] : [])] },
      ...(profile.audio ? { settings: { audio: false } } : {}),
      outputFormat: "MP4",
    };
    return this.generate("video", task, "mp4", request.signal);
  }

  async joinVideos(request: JoinRequest): Promise<MediaResult> {
    const { refs, width, height, overlay, ending, scrub = false } = request;
    // One clip alone is joined only to have something put on it, or to be written again so a scroll can move through it.
    if (refs.length < (overlay || ending || scrub ? 1 : JOIN_MIN) || refs.length > JOIN_MAX) throw refused(MediaOperation.join, "refs");
    if ((overlay && !looksLike(overlay.bytes, "png")) || (ending && !(Number.isInteger(ending.seconds) && ending.seconds >= 1 && ending.seconds <= ENDING_SECONDS_MAX))) throw refused(MediaOperation.join, "marks");
    // Only what Runware itself made is handed back to it.
    if (!refs.every((ref) => ownAddress(ref) !== null)) throw refused(MediaOperation.join, "ref");
    if (![width, height].every((side) => Number.isInteger(side) && side >= 2)) throw refused(MediaOperation.join, "size");
    // H.264 in yuv420p takes even sides only.
    const size = `${width - (width % 2)}:${height - (height % 2)}`;
    const marks = (overlay ? 1 : 0) + (ending ? 1 : 0);
    // The tool takes ten inputs: when the clips and what is put on them are more, the clips are joined first and the marks put on that video.
    if (marks > 0 && refs.length + marks > JOIN_MAX) {
      const plain = await this.joinVideos({ refs, width, height, signal: request.signal });
      if (!plain.ref) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      const marked = await this.joinVideos({ ...request, refs: [plain.ref] });
      return { ...marked, costMicroUsd: plain.costMicroUsd === null || marked.costMicroUsd === null ? null : plain.costMicroUsd + marked.costMicroUsd };
    }
    // A picture of ours is private: it is handed to Runware's own storage for the join, and taken away after.
    const over = overlay ? await this.store(overlay.bytes, overlay.mimeType, request.signal) : null;
    let card: { url: string; uuid: string } | null = null;
    try {
      card = ending ? await this.store(ending.picture.bytes, ending.picture.mimeType, request.signal) : null;
      const task = {
        taskType: JOIN_TASK_TYPE,
        model: RUNWARE_JOIN_MODEL,
        inputs: {
          media: [
            ...refs.map((url) => ({ url })),
            ...(over ? [{ url: over.url }] : []),
            // A still read again and again for as long as it is shown.
            ...(card && ending ? [{ url: card.url, options: ["-loop", "1", "-t", String(ending.seconds)] }] : []),
          ],
        },
        settings: {
          filterComplex: joinFilter({ clips: refs.length, size, overlay: over !== null, ending: card !== null, ...(scrub ? { fps: SCRUB_FPS } : {}) }),
          maps: ["[v]"],
          outputOptions: ["-c:v", "libx264", ...(scrub ? SCRUB_OPTIONS : []), "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an"],
        },
        outputFormat: "MP4",
      };
      return await this.generate("join", task, "mp4", request.signal);
    } finally {
      if (over) await this.discard(over.uuid);
      if (card) await this.discard(card.uuid);
    }
  }

  async generateMusic(request: MusicRequest): Promise<MediaResult> {
    const profile = profileOf(request.profile, "music");
    // Only a model that can be told to leave voices out: music is instrumental, always.
    if (!profile.formats.includes("MP3") || profile.instrumental === null) throw refused(MediaOperation.music, "profile");
    if (!Number.isFinite(request.seconds) || request.seconds < 1) throw refused(MediaOperation.music, "seconds");
    const task = {
      taskType: TASK_TYPE.music,
      model: request.model,
      positivePrompt: request.prompt,
      // The nearest length the model makes: the mix cuts a longer piece and repeats a shorter one.
      ...(profile.duration ? { duration: Math.min(Math.max(Math.ceil(request.seconds), profile.duration.min), profile.duration.max) } : {}),
      // No lyrics are ever sent.
      settings: profile.instrumental === "flag" ? { instrumental: true } : { vocalLanguage: "unknown" },
      outputFormat: "MP3",
    };
    return this.generate("music", task, "mp3", request.signal);
  }

  async generateSpeech(request: SpeechRequest): Promise<MediaResult> {
    const profile = profileOf(request.profile, "speech");
    if (!profile.formats.includes("MP3")) throw refused(MediaOperation.speech, "profile");
    if (request.text.trim() === "") throw refused(MediaOperation.speech, "text");
    if (!profile.voices.includes(request.voice)) throw refused(MediaOperation.speech, "voice");
    const code = profile.language ? profile.language.codes[request.language] : undefined;
    // A model that lists its languages is asked only for one it lists.
    if (profile.language && code === undefined) throw refused(MediaOperation.speech, "language");
    const task = {
      taskType: TASK_TYPE.speech,
      model: request.model,
      speech: { text: request.text, voice: request.voice, ...(profile.language?.field === "speech" ? { language: code } : {}) },
      ...(profile.language?.field === "settings" ? { settings: { languageBoost: code } } : {}),
      outputFormat: "MP3",
    };
    return this.generate("speech", task, "mp3", request.signal);
  }

  async transcribe(request: TranscriptRequest): Promise<TranscriptResult> {
    const profile = profileOf(request.profile, "transcript");
    if (request.audio.bytes.length === 0) throw refused(MediaOperation.transcript, "audio");
    // A recording is private: it is handed to Runware's own storage to be read, and taken away after.
    const stored = await this.store(request.audio.bytes, request.audio.mimeType, request.signal);
    try {
      const waitMs = this.options.waitMs?.transcript ?? WAIT_MS.transcript;
      return await callProvider({ provider: this.name, operation: MediaOperation.transcript, log: this.options.log, sleep: this.sleep, now: this.now, policy: { attempts: 1, timeoutMs: waitMs + 60_000 } }, async (backstop) => {
        const stop = request.signal ? AbortSignal.any([backstop, request.signal]) : backstop;
        const taskUUID = randomUUID();
        const deadline = this.now() + waitMs;
        const task = { taskType: TASK_TYPE.transcript, taskUUID, model: request.model, inputs: { audio: stored.url }, ...(profile.clean ? { settings: { transcriptStyle: "clean" } } : {}), includeCost: true, deliveryMethod: "async" };
        const sent = await this.submit(MediaOperation.transcript, task, stop);
        const row = sent.row ?? (await this.wait(taskUUID, sent.arrived, deadline, stop));
        if (typeof row.text !== "string") throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
        return { taskId: taskUUID, text: row.text.trim(), costMicroUsd: typeof row.cost === "number" && Number.isFinite(row.cost) && row.cost >= 0 ? usdToMicroUp(row.cost) : null };
      });
    } finally {
      await this.discard(stored.uuid);
    }
  }

  async mixVideo(request: MixRequest): Promise<MediaResult> {
    const { music, voice, seconds } = request;
    if (music === null && voice === null) throw refused(MediaOperation.mix, "nothing_to_mix");
    if (!Number.isFinite(seconds) || seconds <= 0) throw refused(MediaOperation.mix, "seconds");
    // Only what Runware itself holds is handed back to it.
    if (![music, voice, "ref" in request.video ? request.video.ref : null].every((ref) => ref === null || ownAddress(ref) !== null)) throw refused(MediaOperation.mix, "ref");
    // A file of ours is private: it is handed to Runware's own storage for the mix, and taken away after.
    const stored = "bytes" in request.video ? await this.store(request.video.bytes, VIDEO_MIME.mimeType, request.signal) : null;
    const video = stored ? stored.url : (request.video as { ref: string }).ref;
    try {
      const task = {
        taskType: JOIN_TASK_TYPE,
        model: RUNWARE_JOIN_MODEL,
        inputs: {
          media: [
            { url: video },
            // Asked to repeat, so a piece shorter than the video still covers it; the filter cuts it to the video's length.
            ...(music !== null ? [{ url: music, options: ["-stream_loop", "-1"] }] : []),
            ...(voice !== null ? [{ url: voice }] : []),
          ],
        },
        settings: {
          filterComplex: mixFilter({ music: music !== null, voice: voice !== null, seconds }),
          maps: ["0:v", "[a]"],
          // The picture is copied as it is, never encoded again.
          outputOptions: ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", String(seconds), "-movflags", "+faststart"],
        },
        outputFormat: "MP4",
      };
      return await this.generate("mix", task, "mp4", request.signal);
    } finally {
      if (stored) await this.discard(stored.uuid);
    }
  }

  /** Hands Runware a file of ours (`mediaStorage`, upload) and answers where it then is: an address of Runware's own that its tool can read. */
  private store(bytes: Buffer, mimeType: string, signal: AbortSignal | undefined): Promise<{ url: string; uuid: string }> {
    return callProvider({ provider: this.name, operation: MediaOperation.upload, log: this.options.log, sleep: this.sleep, now: this.now, policy: { attempts: 1, timeoutMs: 5 * 60_000 } }, async (backstop) => {
      const stop = signal ? AbortSignal.any([backstop, signal]) : backstop;
      const taskUUID = randomUUID();
      const sent = await this.submit(MediaOperation.upload, { taskType: STORAGE_TASK_TYPE, taskUUID, operation: "upload", media: `data:${mimeType};base64,${bytes.toString("base64")}` }, stop, 5 * 60_000);
      const row = sent.row;
      if (!row || typeof row.mediaURL !== "string" || typeof row.mediaUUID !== "string" || ownAddress(row.mediaURL) === null) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      return { url: row.mediaURL, uuid: row.mediaUUID };
    });
  }

  /** Takes a file handed over for a mix away again. Never throws: the mix is done, and a file left behind is only untidy. */
  private async discard(mediaUUID: string): Promise<void> {
    try {
      await this.fetch(RUNWARE_MEDIA_API_URL, { method: "POST", headers: this.headers(), body: JSON.stringify([{ taskType: STORAGE_TASK_TYPE, taskUUID: randomUUID(), operation: "delete", media: mediaUUID }]), signal: AbortSignal.timeout(20_000) });
    } catch {
      this.options.log.warn({ provider: this.name, operation: MediaOperation.upload, event: ProviderEvent.callFailed, attempt: 1, errorCode: ProviderErrorCode.unreachable }, "A file handed to the provider was not taken away");
    }
  }

  /** Sends the task, waits for it, fetches its file. One log line for the whole call. */
  private generate(kind: Made, task: Record<string, unknown>, format: ImageFormat | "glb" | "mp4" | "mp3", signal: AbortSignal | undefined): Promise<MediaResult> {
    const operation = OPERATION[kind];
    const waitMs = this.options.waitMs?.[kind] ?? WAIT_MS[kind];
    // The wait is ended here, by the clock; the timeout below is only a backstop for a call that hangs.
    return callProvider({ provider: this.name, operation, log: this.options.log, sleep: this.sleep, now: this.now, policy: { attempts: 1, timeoutMs: waitMs + 5 * 60_000 } }, async (backstop) => {
      const stop = signal ? AbortSignal.any([backstop, signal]) : backstop;
      const taskUUID = randomUUID();
      const deadline = this.now() + waitMs;
      // The tool makes one file at an address, always: it takes neither of the two settings that say so.
      const delivery = kind === "join" || kind === "mix" ? {} : { outputType: "URL", numberResults: 1 };
      // What a later call reads from Runware's address (a clip, a joined video, music, a voice) is kept open longer.
      const handed = kind === "video" || kind === "join" || kind === "music" || kind === "speech";
      const sent = await this.submit(operation, { ...task, taskUUID, ...delivery, includeCost: true, deliveryMethod: "async", ttl: handed ? CLIP_TTL_SECONDS : OUTPUT_TTL_SECONDS }, stop);
      const row = sent.row ?? (await this.wait(taskUUID, sent.arrived, deadline, stop));
      const url = kind === "image" ? row.imageURL : kind === "video" ? row.videoURL : kind === "music" || kind === "speech" ? row.audioURL : (row.outputs?.files?.find((file) => file.role === undefined) ?? row.outputs?.files?.[0])?.url;
      if (typeof url !== "string") throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      const bytes = await this.download(url, MAX_BYTES[kind], stop);
      if (!looksLike(bytes, format)) throw new ProviderUnavailable(MediaErrorCode.badFile, { retryable: false, vendorCode: "format" });
      const file: MediaFile = { bytes, ...(format === "glb" ? GLB_MIME : format === "mp4" ? VIDEO_MIME : format === "mp3" ? AUDIO_MIME : IMAGE_MIME[format]) };
      return { taskId: taskUUID, file, costMicroUsd: typeof row.cost === "number" && Number.isFinite(row.cost) && row.cost >= 0 ? usdToMicroUp(row.cost) : null, ref: handed ? url : null };
    });
  }

  /**
   * Hands the task to Runware. Tried again, with the same id, only when Runware says it did not take
   * it (overloaded, rate limited, down). `arrived: false`: the answer never came, so it may be
   * running; it is looked up, never sent again.
   */
  private async submit(operation: string, task: Record<string, unknown> & { taskUUID: string }, signal: AbortSignal, timeoutMs = 30_000): Promise<{ arrived: boolean; row?: RunwareRow }> {
    for (let attempt = 1; ; attempt += 1) {
      let res: Response;
      try {
        res = await this.fetch(RUNWARE_MEDIA_API_URL, { method: "POST", headers: this.headers(), body: JSON.stringify([task]), signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) });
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
    if (ownAddress(address) === null) throw new ProviderUnavailable(MediaErrorCode.badFile, { retryable: false, vendorCode: "address" });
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
      const listed = kindOf(entry.capabilities);
      if (!listed) throw missing("not_media");
      if (typeof entry.schema !== "string" || !entry.schema.startsWith(SCHEMA_PREFIX)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });

      const schema = await this.page<ModelSchema>(entry.schema, signal);
      const body = schema?.components?.schemas?.RequestBody;
      const fields = (body?.items ?? body)?.properties ?? {};
      // A model that makes sound from words is a speech model when it is asked with a text to speak, else a music model.
      const kind: MediaKind = listed === "audio" ? ("speech" in fields ? "speech" : "music") : listed;
      if (fields.taskType?.const !== TASK_TYPE[kind]) throw missing("not_generation");
      if (kind === "transcript") return transcriptFacts(model, schema, fields, missing);
      if (kind === "music" || kind === "speech") return soundFacts(model, kind, schema, fields, missing);
      const settings = fields.settings?.properties ?? {};
      const inputs = fields.inputs?.properties ?? {};
      const formats = Array.isArray(fields.outputFormat?.enum) ? fields.outputFormat.enum.filter((value): value is string => typeof value === "string") : [];
      if (kind === "image" && (!("positivePrompt" in fields) || !Object.values(FORMAT).some((format) => formats.includes(format)))) throw missing("not_generation");
      if (kind === "model3d" && !formats.includes("GLB")) throw missing("not_generation");
      // A video model is used only as it is asked here: words and one picture as the first frame, an MP4 back.
      const firstFrame = (schema?.info?.["x-modes"] ?? []).some((mode) => Array.isArray(mode?.inputs) && mode.inputs.length === 1 && mode.inputs[0] === "frameImages" && (!Array.isArray(mode.frames) || (mode.frames.length === 1 && mode.frames[0] === "first")));
      if (kind === "video" && (!("positivePrompt" in fields) || !formats.includes("MP4") || !("frameImages" in inputs) || !firstFrame)) throw missing("not_generation");
      const lastFrame = kind === "video" && (schema?.info?.["x-modes"] ?? []).some((mode) => Array.isArray(mode?.inputs) && mode.inputs.length === 1 && mode.inputs[0] === "frameImages" && Array.isArray(mode.frames) && mode.frames.length === 2 && mode.frames.includes("first") && mode.frames.includes("last"));
      const seconds = kind === "video" ? secondsOf(fields.duration) : null;
      if (kind === "video" && seconds === null) throw missing("not_generation");

      const quality = settings.quality;
      // A video's qualities are its resolutions (`720p`), which is what its prices are listed by.
      const named = kind === "video" ? fields.resolution : quality;
      const names = (Array.isArray(named?.enum) ? named.enum : (named?.oneOf ?? []).map((option) => option.const)).filter((value): value is string => typeof value === "string" && value !== "auto");
      const prices = pricesOf(schema?.info?.["x-pricing"], names, missing);
      const qualities = kind === "video" ? cheapestFirst(names, prices) : names;
      const field: RunwareProfile["inputs"] = kind === "video" ? "frameImages" : kind === "image" ? ("referenceImages" in inputs ? "referenceImages" : null) : "images" in inputs ? "images" : "image" in inputs ? "image" : null;
      const most = field && field !== "image" && field !== "frameImages" ? inputs[field]?.maxItems : undefined;
      const side = (name: "width" | "height") => fields[name];
      const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);
      const [min, max, step] = [number(side("width")?.minimum), number(side("width")?.maximum), number(side("width")?.multipleOf)];
      const profile: RunwareProfile = {
        kind,
        inputs: field,
        quality: kind !== "video" && qualities.length > 0,
        pbr: settings.pbr?.type === "boolean",
        prompt: "positivePrompt" in fields,
        sized: "width" in fields && "height" in fields,
        formats,
        seed: kind === "model3d" && "seed" in fields,
        ...(kind === "model3d" ? detailsOf(settings) : { preview: {}, full: {} }),
        resolution: kind === "video" && qualities.length > 0,
        lastFrame,
        audio: kind === "video" && settings.audio?.type === "boolean",
        ...NO_SOUND,
      };
      return {
        model,
        kind,
        prices,
        qualities,
        // A clip takes its shape from its first frame, never from a width and a height.
        size: kind !== "video" && min !== null && max !== null ? { min, max, step: step ?? 1 } : null,
        seconds,
        // A video's pictures are its first frame and, where the model takes one, its last: `lastFrame` says so, and this stays the first alone.
        maxInputs: field === null ? 0 : kind === "video" ? 1 : (number(most) ?? 1),
        lastFrame,
        takesPrompt: profile.prompt,
        materials: profile.pbr,
        voices: [],
        textMax: null,
        profile: { ...profile },
      };
    });
  }

  /** Every live model of the kind in Runware's public catalog, by name. Whether one can really be used is read when it is chosen (`facts`). */
  models(kind: MediaKind): Promise<MediaModelOption[]> {
    const { log } = this.options;
    return callProvider({ provider: this.name, operation: MediaOperation.models, log, sleep: this.sleep, policy: { timeoutMs: 20_000 } }, async (signal) => {
      const catalog = await this.page<CatalogEntry[]>(RUNWARE_MEDIA_CATALOG_URL, signal);
      if (!Array.isArray(catalog)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      return catalog
        .filter((item) => typeof item?.air === "string" && item.status === "live" && mayBe(item.capabilities, kind))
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

const finished = (row: RunwareRow): boolean =>
  row.status === "success" || (row.status === undefined && (typeof row.imageURL === "string" || typeof row.videoURL === "string" || typeof row.audioURL === "string" || typeof row.mediaURL === "string" || typeof row.text === "string" || Array.isArray(row.outputs?.files)));

/** What a profile says of sound for a model that makes none. */
const NO_SOUND = { instrumental: null, duration: null, language: null, voices: [] as string[], clean: false } satisfies Partial<RunwareProfile>;

/** The values a schema lets a field take, each with the provider's words for it when it has some: an `enum`, or a list of constants. */
function choicesOf(node: SchemaNode | undefined): Array<{ value: string; words: string | null }> {
  const listed = Array.isArray(node?.enum) ? node.enum.map((value) => ({ const: value as unknown, description: undefined as unknown })) : [...(node?.oneOf ?? []), ...(node?.anyOf ?? [])];
  return listed.flatMap((option) => (typeof option.const === "string" && option.const !== "" ? [{ value: option.const, words: typeof option.description === "string" && option.description !== "" ? option.description.slice(0, 80) : null }] : []));
}

/**
 * A music or a speech model, from its schema (docs/providers/runware/README.md, Sound). Music: asked
 * in words, answers an MP3, and can be told to leave voices out (`settings.instrumental`, or
 * `settings.vocalLanguage` with `unknown`); a model with neither is refused, since music is
 * instrumental always. Its length is its `duration` when it takes one. Speech: asked with
 * `speech.text` and one of the voices it lists, answers an MP3; its languages are those it lists
 * among ours (`speech.language`, else `settings.languageBoost`), or both when it lists none and
 * reads the language from the text.
 */
function soundFacts(model: string, kind: Exclude<SoundKind, "transcript">, schema: ModelSchema, fields: Record<string, SchemaNode>, missing: (vendorCode: string) => ProviderError): MediaModelFacts {
  const settings = fields.settings?.properties ?? {};
  const formats = Array.isArray(fields.outputFormat?.enum) ? fields.outputFormat.enum.filter((value): value is string => typeof value === "string") : [];
  if (!formats.includes("MP3")) throw missing("not_generation");
  const prices = pricesOf(schema?.info?.["x-pricing"], [], missing);
  const base = { kind, inputs: null, quality: false, pbr: false, prompt: "positivePrompt" in fields, sized: false, formats, seed: false, preview: {}, full: {}, resolution: false, lastFrame: false, audio: false } satisfies Partial<RunwareProfile>;
  const shared = { model, kind, prices, qualities: [], size: null, maxInputs: 0, lastFrame: false, materials: false };
  if (kind === "music") {
    if (!("positivePrompt" in fields)) throw missing("not_generation");
    const instrumental: RunwareProfile["instrumental"] = settings.instrumental?.type === "boolean" ? "flag" : choicesOf(settings.vocalLanguage).some((choice) => choice.value === "unknown") ? "language" : null;
    if (instrumental === null) throw missing("not_instrumental");
    const seconds = secondsOf(fields.duration);
    const profile: RunwareProfile = { ...base, ...NO_SOUND, instrumental, duration: seconds };
    return { ...shared, seconds, takesPrompt: true, voices: [], textMax: null, profile: { ...profile } };
  }
  const speech = fields.speech?.properties ?? {};
  const keys = choicesOf(speech.voice);
  if (!("text" in speech) || keys.length === 0) throw missing("not_generation");
  const where = "language" in speech ? ("speech" as const) : "languageBoost" in settings ? ("settings" as const) : null;
  const offered = where ? choicesOf(where === "speech" ? speech.language : settings.languageBoost).map((choice) => choice.value) : [];
  const codes: Partial<Record<SpeechLanguage, string>> = {};
  for (const language of SPEECH_LANGUAGES) {
    const code = LANGUAGE_CODES[language].map((pattern) => offered.find((value) => pattern.test(value))).find((value) => value !== undefined);
    if (code !== undefined) codes[language] = code;
  }
  const spoken = where ? SPEECH_LANGUAGES.filter((language) => codes[language] !== undefined) : [...SPEECH_LANGUAGES];
  if (spoken.length === 0) throw missing("no_language");
  const voices: MediaVoice[] = keys.flatMap(({ value, words }) => {
    const named = VOICE_LANGUAGE.exec(value)?.[1]?.toLowerCase();
    const own = named ? VOICE_LANGUAGE_NAMES[named] : undefined;
    // A voice named after a language we do not offer is left out; one named after none is offered for every language the model speaks.
    if (!own && named && OTHER_LANGUAGES.has(named)) return [];
    const languages = own ? spoken.filter((language) => language === own) : spoken;
    return languages.length > 0 ? [{ key: value, name: words ?? value, languages }] : [];
  });
  if (voices.length === 0) throw missing("no_voice");
  const textMax = typeof speech.text?.maxLength === "number" && speech.text.maxLength > 0 ? Math.floor(speech.text.maxLength) : null;
  const profile: RunwareProfile = { ...base, ...NO_SOUND, language: where ? { field: where, codes } : null, voices: voices.map((voice) => voice.key) };
  return { ...shared, seconds: null, takesPrompt: false, voices, textMax, profile: { ...profile } };
}
/** A model that writes recordings down: asked with one recording, priced by its seconds. */
function transcriptFacts(model: string, schema: ModelSchema, fields: Record<string, SchemaNode>, missing: (vendorCode: string) => ProviderError): MediaModelFacts {
  if (!("audio" in (fields.inputs?.properties ?? {}))) throw missing("not_transcription");
  const clean = choicesOf(fields.settings?.properties?.transcriptStyle).some((choice) => choice.value === "clean");
  const profile: RunwareProfile = { kind: "transcript", inputs: null, quality: false, pbr: false, prompt: false, sized: false, formats: [], seed: false, preview: {}, full: {}, resolution: false, lastFrame: false, audio: false, ...NO_SOUND, clean };
  return { model, kind: "transcript", prices: pricesOf(schema?.info?.["x-pricing"], [], missing), qualities: [], size: null, seconds: null, maxInputs: 0, lastFrame: false, takesPrompt: false, materials: false, voices: [], textMax: null, profile: { ...profile } };
}

/** An address of Runware's own, over HTTPS: the only place a file is fetched from, and the only clips handed to its tool. Null: not one. */
function ownAddress(address: string): URL | null {
  try {
    const url = new URL(address);
    return url.protocol === "https:" && (url.hostname === "runware.ai" || url.hostname.endsWith(".runware.ai")) ? url : null;
  } catch {
    return null;
  }
}

/** The shortest and longest clip a model makes, from its `duration`: a range of whole seconds, alone or beside `auto`. Null: it gives none. */
function secondsOf(duration: SchemaNode | undefined): { min: number; max: number } | null {
  const range = [duration, ...(duration?.oneOf ?? [])].find((node) => typeof node?.minimum === "number" && typeof node.maximum === "number");
  if (!range) return null;
  const [min, max] = [Math.ceil(range.minimum as number), Math.floor(range.maximum as number)];
  return min >= 1 && max >= min ? { min, max } : null;
}

/** A video's resolutions, cheapest first by what a second costs; one with no price of its own stays where the model lists it, after the priced ones. */
function cheapestFirst(resolutions: string[], prices: MediaPrice[]): string[] {
  const cost = (resolution: string): number => {
    const own = prices.filter((price) => price.unit === "second" && price.quality === resolution).map((price) => price.microUsd);
    return own.length ? Math.min(...own) : Number.POSITIVE_INFINITY;
  };
  return resolutions.map((name, index) => ({ name, index, cost: cost(name) })).sort((a, b) => a.cost - b.cost || a.index - b.index).map((item) => item.name);
}

const dataUri = (input: MediaInput): string => `data:${input.mimeType};base64,${input.bytes.toString("base64")}`;
const refused = (operation: string, vendorCode: string) => new ProviderRejected(ProviderErrorCode.invalidRequest, { provider: "runware", operation, vendorCode });

/** The profile `facts` gave, checked: it comes back from a database row. */
function profileOf(profile: MediaProfile, kind: MediaKind): RunwareProfile {
  const inputs = profile.inputs;
  if (profile.kind !== kind || !(inputs === null || inputs === "referenceImages" || inputs === "images" || inputs === "image" || inputs === "frameImages") || !Array.isArray(profile.formats)) {
    throw refused(OPERATION[kind], "profile");
  }
  const range = settingsOf(profile.duration);
  const language = settingsOf(profile.language);
  const codes = settingsOf(language.codes);
  return {
    kind,
    inputs,
    quality: profile.quality === true,
    pbr: profile.pbr === true,
    prompt: profile.prompt === true,
    sized: profile.sized === true,
    formats: profile.formats.filter((value): value is string => typeof value === "string"),
    seed: profile.seed === true,
    preview: settingsOf(profile.preview),
    full: settingsOf(profile.full),
    resolution: profile.resolution === true,
    lastFrame: profile.lastFrame === true,
    audio: profile.audio === true,
    instrumental: profile.instrumental === "flag" || profile.instrumental === "language" ? profile.instrumental : null,
    duration: typeof range.min === "number" && typeof range.max === "number" ? { min: range.min, max: range.max } : null,
    language: language.field === "speech" || language.field === "settings" ? { field: language.field, codes: Object.fromEntries(SPEECH_LANGUAGES.flatMap((each) => (typeof codes[each] === "string" ? [[each, codes[each]]] : []))) } : null,
    voices: Array.isArray(profile.voices) ? profile.voices.filter((value): value is string => typeof value === "string") : [],
    clean: profile.clean === true,
  };
}

/** A kept profile's settings; one kept before they were read has none. */
const settingsOf = (value: unknown): Record<string, unknown> => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/**
 * The model's price list (reference/models-api.md, Pricing). Listed rates per file, per picture sent,
 * per megapixel, per second of video or of music and per character or byte of a text spoken; or, for a model billed by the time it takes, what its measured runs cost. What
 * a label says about the request (text or pictures, the quality, the size) narrows the price; a part
 * that is not understood narrows nothing, so the price counts for every request. Of a video's rates,
 * those for changing a video are left out (one is never sent), and so is a rate with sound where the
 * same resolution has one without: sound is never asked for.
 */
function pricesOf(pricing: NonNullable<ModelSchema["info"]>["x-pricing"], qualities: string[], missing: (vendorCode: string) => ProviderError): MediaPrice[] {
  // A basis means the rates are not what a request costs (by the token, a floor, the provider's own price).
  if (!pricing || pricing.basis !== undefined) throw missing("not_output_priced");
  const whole = (usd: unknown): number | null => (typeof usd === "number" && Number.isFinite(usd) && usd >= 0 ? usdToMicroUp(usd) : null);
  const base = { extra: false, measured: false, mode: null, quality: null, maxMegapixels: null, aboveMegapixels: null, megapixels: null, after: null, label: null } satisfies Partial<MediaPrice>;
  const prices: MediaPrice[] = [];
  /** By price: whether its label says the clip has sound. */
  const sound = new Map<MediaPrice, boolean>();

  for (const rate of pricing.rates ?? []) {
    const unit = typeof rate.unit === "string" ? UNIT[rate.unit] : undefined;
    const microUsd = whole(rate.amount);
    if (!unit || microUsd === null) throw missing("not_output_priced");
    const price: MediaPrice = { ...base, microUsd, unit, extra: rate.addon === true, after: typeof rate.after === "number" && rate.after > 0 ? rate.after : null, label: typeof rate.label === "string" ? rate.label.slice(0, 120) : null };
    const parts = (price.label ?? "").split(" · ").map((part) => part.trim());
    if (unit === "second" && parts.some((part) => /^video[- ]to[- ]video$/i.test(part))) continue;
    for (const part of parts) {
      const audio = /^(.*\S)\s+(with|without) audio$/i.exec(part);
      const resolution = unit === "second" ? qualities.find((name) => letters(name) === letters(audio ? audio[1]! : part)) : undefined;
      if (resolution) {
        price.quality = resolution;
        if (audio) sound.set(price, audio[2]!.toLowerCase() === "with");
        continue;
      }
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
  const silent = new Set(prices.filter((price) => sound.get(price) === false).map((price) => price.quality));
  for (const [price, withSound] of sound) if (withSound && silent.has(price.quality)) prices.splice(prices.indexOf(price), 1);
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
