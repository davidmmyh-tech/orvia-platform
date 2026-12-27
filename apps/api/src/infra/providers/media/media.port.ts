/**
 * The media capability (docs/features/ai-media.md, videos.md): images, 3D models, videos and a
 * video's sound (music, a voice). One port, adapters chosen
 * by config (`AI_MEDIA_PROVIDER`), so switching provider is a setting. Modules inject MEDIA_MODEL
 * and never import an adapter. One call makes one file: asking for several is several calls, so
 * each has its own id, cost and outcome. A video of several pictures is a clip per picture and one
 * more call that joins them; its sound is a call for the music, one for the voice and one that
 * mixes them onto it.
 */
export const MEDIA_MODEL = Symbol("MEDIA_MODEL");

/** `disabled`: no provider; designs and 3D models are refused (`ai_unavailable`). */
export const MEDIA_ADAPTER_NAMES = ["runware", "simulated", "disabled"] as const;
/** The real provider used when only the key is configured. */
export const MEDIA_DEFAULT_PROVIDER = MEDIA_ADAPTER_NAMES[0];
export type MediaAdapterName = (typeof MEDIA_ADAPTER_NAMES)[number];

export const MediaOperation = {
  image: "ai.media.image",
  model3d: "ai.media.3d",
  /** One clip, from its first frame. */
  video: "ai.media.video",
  /** Several clips made into one video. */
  join: "ai.media.join",
  /** A piece of instrumental music. */
  music: "ai.media.music",
  /** A text spoken by a voice. */
  speech: "ai.media.speech",
  /** A recording written down as text. */
  transcript: "ai.media.transcript",
  /** Music and a voice put on a video. */
  mix: "ai.media.mix",
  /** Handing the provider a file of ours, for a mix. */
  upload: "ai.media.upload",
  /** Fetching a finished file from the provider. */
  download: "ai.media.download",
  facts: "ai.media.facts",
  models: "ai.media.models",
} as const;

export const MediaErrorCode = {
  /** The model is not offered: unknown, not live, of another kind, or priced in a way a hold cannot cover. */
  modelMissing: "media_model_missing",
  /** The provider refused the prompt, an input or the result (its content rules). */
  contentRejected: "media_content_rejected",
  /** The provider could not use a file that was sent with the request. */
  inputRejected: "media_input_rejected",
  /** The provider took the task and could not finish it. Not charged. */
  generationFailed: "media_generation_failed",
  /** The task did not finish in the time allowed. It may still finish, and be billed, at the provider. */
  generationTimedOut: "media_generation_timed_out",
  /** The finished file is not what was asked for, or is larger than is kept. */
  badFile: "media_bad_file",
  /** The provider's prepaid balance is too low to run the call. The same code as for text. */
  balanceEmpty: "ai_provider_balance_empty",
} as const;

/** What a model makes. A model of a sound kind is used only once staff choose one: there is no default (videos.md, Sound). */
export type MediaKind = "image" | "model3d" | "video" | "music" | "speech" | "transcript";
/** The kinds that work with sound: `transcript` reads a recording into text (ai-and-chat.md, Speaking) and makes no file. */
export const SOUND_KINDS = ["music", "speech", "transcript"] as const;
export type SoundKind = (typeof SOUND_KINDS)[number];
export type FileKind = Exclude<MediaKind, SoundKind>;
export const isSoundKind = (kind: string): kind is SoundKind => (SOUND_KINDS as readonly string[]).includes(kind);
/** The languages a voice is asked to speak. What each is called at the provider is the adapter's knowledge; `ar` is asked as Egyptian Arabic where the model names it. */
export const SPEECH_LANGUAGES = ["ar", "en"] as const;
export type SpeechLanguage = (typeof SPEECH_LANGUAGES)[number];
export type Model3dDetail = "preview" | "full";
export type ImageFormat = "png" | "jpeg" | "webp";

/** A picture sent with a request: a photo of the product, a logo, the version to change. */
export interface MediaInput {
  bytes: Buffer;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}

export interface ImageRequest {
  /** The model that draws, in the provider's naming. */
  model: string;
  /** What `facts(model)` said about the model, passed back unchanged. */
  profile: MediaProfile;
  /** Never logged. */
  prompt: string;
  width: number;
  height: number;
  format: ImageFormat;
  /** One of the model's `qualities`; left out for a model that has none. */
  quality?: string;
  /** At most the model's `maxInputs`. The first is the picture to change, the rest guide it. */
  inputs?: MediaInput[];
  /** Stops waiting. The provider may still finish the task and bill it. */
  signal?: AbortSignal;
}

export interface Model3dRequest {
  model: string;
  profile: MediaProfile;
  /** For a model that `takesPrompt`. Never logged. */
  prompt?: string;
  /** Photos of the object, at most the model's `maxInputs`. */
  inputs?: MediaInput[];
  /** Real-looking materials, for a model that has `materials`. Costs more. */
  materials?: boolean;
  /**
   * `preview`: the cheapest file the model makes, to judge the shape before paying for more.
   * `full`: its detailed file, with textures where it has them. Left out: the model's own defaults.
   * What each means for a model is the adapter's knowledge.
   */
  detail?: Model3dDetail;
  /** The same number again asks for the same shape, on a model that takes one: a full file after its preview. Ignored by the others. */
  seed?: number;
  signal?: AbortSignal;
}

export interface VideoRequest {
  model: string;
  profile: MediaProfile;
  /** What moves and how. Never logged. */
  prompt: string;
  /** The clip's first frame, already cut to the shape: the clip takes its shape from it. */
  input: MediaInput;
  /** The clip's last frame, of the same shape: the clip then moves from the first to this one. Only for a model with `lastFrame`. */
  last?: MediaInput;
  /** How long the clip is, within the model's `seconds`. */
  seconds: number;
  /** One of the model's `qualities` (its resolutions); left out: the model's own default. */
  resolution?: string;
  signal?: AbortSignal;
}

/** One piece of instrumental music, as an MP3 file: never a voice, never lyrics. */
export interface MusicRequest {
  model: string;
  profile: MediaProfile;
  /** The mood, and the rules of the music. Never logged. */
  prompt: string;
  /** How long the video it goes under is, in whole seconds. A model makes the nearest length it can (its `seconds`), or its one fixed length: the mix cuts or repeats it to the video. */
  seconds: number;
  signal?: AbortSignal;
}

/** One text spoken by one voice, as an MP3 file. */
export interface SpeechRequest {
  model: string;
  profile: MediaProfile;
  /** What is said, at most the model's `textMax` characters. Never logged. */
  text: string;
  /** One of the languages the voice is offered for. */
  language: SpeechLanguage;
  /** The `key` of one of the model's `voices`. */
  voice: string;
  signal?: AbortSignal;
}

/** A person's recording, to be written down. */
export interface TranscriptRequest {
  model: string;
  profile: MediaProfile;
  /** The recording as the browser made it. Never logged, and taken away from the provider once it is read. */
  audio: { bytes: Buffer; mimeType: string };
  signal?: AbortSignal;
}
export interface TranscriptResult {
  /** The call's id at the provider, for the ledger. */
  taskId: string;
  /** What was said, in the language it was said in. Empty when nothing was heard. Never logged. */
  text: string;
  /** As for a file (`MediaResult`). */
  costMicroUsd: number | null;
}

/**
 * A video with its sound put on it. The picture is not made again. The music lies low under the
 * whole video, cut or repeated to its length, and fades out at its end; under a voice it drops
 * further while the voice speaks. A voice starts with the video and is cut where the video ends.
 */
export interface MixRequest {
  /** The video without sound: the `ref` this provider gave it, while it lasts; or the file itself, which the adapter hands the provider its own way. */
  video: { ref: string } | { bytes: Buffer };
  /** The `ref` of the music (`generateMusic`). Null: none. */
  music: string | null;
  /** The `ref` of the voice (`generateSpeech`). Null: none. At least one of the two. */
  voice: string | null;
  /** How long the video is, in seconds. */
  seconds: number;
  signal?: AbortSignal;
}

/**
 * Clips to make into one silent MP4, every one scaled to the same size. Two pictures of ours may
 * be put on by the same work (docs/features/videos.md, What goes on a video): one laid over every
 * frame of the clips, and one shown as a still after the last clip. Neither is drawn by a model.
 */
export interface JoinRequest {
  /** The `ref` of each clip, 2 to 10 (`JOIN_MIN`, `JOIN_MAX`), in the order they play; one alone only with `overlay`, `ending` or `scrub`. Only refs this provider gave, while they last. */
  refs: string[];
  width: number;
  height: number;
  /** A PNG of the video's size, see-through but for what it shows (a logo): laid over every frame of the clips, not over the ending. */
  overlay?: MediaInput;
  /** A picture of the video's size shown after the last clip for `seconds` (whole, 1 to `ENDING_SECONDS_MAX`): an end card. The video is that much longer. */
  ending?: { picture: MediaInput; seconds: number };
  /** The video is moved through by a page's scroll, forward and back, and never played (docs/features/videos.md, A film played by the scroll): every picture in it is whole, so any moment shows at once, and there are fewer of them, so the file stays small enough to hold in memory. */
  scrub?: boolean;
  signal?: AbortSignal;
}
/** The longest an ending is shown, in seconds. */
export const ENDING_SECONDS_MAX = 10;

/** The fewest and the most clips one join takes. */
export const JOIN_MIN = 2;
export const JOIN_MAX = 10;

export interface MediaFile {
  bytes: Buffer;
  mimeType: string;
  /** Without the dot: `png`, `jpg`, `webp`, `glb`, `mp4`, `mp3`. */
  extension: string;
}

export interface MediaResult {
  /** The call's id at the provider, for the ledger. */
  taskId: string;
  file: MediaFile;
  /** The call's cost in millionths of a US dollar, when the provider reports it. Null: the hold's price is charged. */
  costMicroUsd: number | null;
  /**
   * A short-lived handle the provider can take the file by, opaque to modules and never stored: a
   * clip's (`joinVideos`), and a joined video's, a piece of music's and a voice's (`mixVideo`).
   * Null for a picture, a 3D model and a mixed video.
   */
  ref: string | null;
}

/** What the provider needs to remember about a model to build a request. Kept with the model's facts; opaque to modules. */
export type MediaProfile = Record<string, unknown>;

/**
 * One published price, in millionths of a US dollar (whole numbers, rounded up). A price with
 * nothing narrowing it applies to every request. The hold takes the highest price a request can
 * reach, plus every extra.
 */
export interface MediaPrice {
  microUsd: number;
  /** `output`: for the file made. `input`: for each picture sent. `megapixel`: for each million pixels of the file made. `second`: for each second of a video or of music. `character`, `byte`: for each character, or each UTF-8 byte, of a text spoken. */
  unit: "output" | "input" | "megapixel" | "second" | "character" | "byte";
  /** Added on top of the price of the file, when the request uses what it names. */
  extra: boolean;
  /** Not a listed price: what one real run cost, for a model billed by the time it takes. */
  measured: boolean;
  /** Only for a request with no pictures (`text`) or with some (`image`). Null: both. */
  mode: "text" | "image" | null;
  /** Only for this quality (a video: this resolution, for example `720p`). Null: any. */
  quality: string | null;
  /** Only for a file of at most this many megapixels. Null: no upper bound. */
  maxMegapixels: number | null;
  /** Only for a file of more than this many megapixels. Null: no lower bound. */
  aboveMegapixels: number | null;
  /** A measured run: the size of the file it made, when known. */
  megapixels: number | null;
  /** For `input`: charged only from the picture after this many. Null: from the first. */
  after: number | null;
  /** The provider's own words for it, for staff. */
  label: string | null;
}

/** A model's published prices and what it accepts. */
export interface MediaModelFacts {
  model: string;
  kind: MediaKind;
  prices: MediaPrice[];
  /** Images: the qualities it can be asked for, cheapest first as published. Videos: its resolutions, cheapest first. Empty: it has none. */
  qualities: string[];
  /** Images: the sides it draws, in pixels. Null: the provider does not say. */
  size: { min: number; max: number; step: number } | null;
  /** Videos: the shortest and the longest clip it makes, in whole seconds. Music: the shortest and the longest piece, or null when it makes one fixed length. Null for the other kinds. */
  seconds: { min: number; max: number } | null;
  /** How many pictures a request may send. 0: none. A video takes one: its first frame. */
  maxInputs: number;
  /** Videos: a clip can be given its last frame too, and moves from one to the other. False for the other kinds. */
  lastFrame: boolean;
  /** 3D: it can be asked in words. Images always can. */
  takesPrompt: boolean;
  /** 3D: it can make real-looking materials. */
  materials: boolean;
  /** Speech: the voices it speaks in. Empty for the other kinds. */
  voices: MediaVoice[];
  /** Speech: the longest text one request takes, in characters. Null: it names none, and the other kinds. */
  textMax: number | null;
  profile: MediaProfile;
}

/** One voice of a speech model. */
export interface MediaVoice {
  /** What a request names it by. */
  key: string;
  /** For people: the provider's own words for it, else its key. */
  name: string;
  /** The languages it is offered for, among those the model speaks. */
  languages: SpeechLanguage[];
}

/** A model staff can choose for a use case. */
export interface MediaModelOption {
  model: string;
  /** For people, for example `Ideogram 4.6`. */
  name: string;
  creator: string | null;
  kind: MediaKind;
}

export interface MediaProvider {
  /** For logs and the ledger, for example `runware`. */
  readonly name: string;
  /** The models used until staff choose others in the admin. A sound kind has none: music and a voice are made only by a model staff chose. */
  readonly defaultModels: Record<FileKind, string>;
  /** A model of each sound kind this adapter is known to work with: what its contract tests run. Nothing uses one until staff choose it. */
  readonly soundModels: Record<SoundKind, string>;
  /**
   * One picture. Waits until it is made and fetched. Throws ProviderUnavailable (down, failed,
   * timed out) or ProviderRejected (content, input, key, balance, a request the model does not
   * take). A call that failed is not charged by the provider; one that timed out may be.
   */
  generateImage(request: ImageRequest): Promise<MediaResult>;
  /** One 3D model, as a GLB file. The same errors as `generateImage`. */
  generate3d(request: Model3dRequest): Promise<MediaResult>;
  /** One silent clip as an MP4 file, starting from the picture sent, with the `ref` it can be joined by. The same errors as `generateImage`. */
  generateVideo(request: VideoRequest): Promise<MediaResult>;
  /**
   * One MP4 of the clips in order: H.264 (yuv420p) that starts playing before it is all fetched, no
   * sound, every clip scaled to `width` × `height`, with the `ref` sound is mixed onto it by. With
   * `overlay` that picture lies over every clip; with `ending` its still follows the last clip.
   * Throws ProviderRejected (`invalid_request`) for a ref it did not give, the wrong number of them,
   * an overlay that is not a PNG or an ending of no whole length; otherwise the same errors as `generateImage`.
   */
  joinVideos(request: JoinRequest): Promise<MediaResult>;
  /** One piece of instrumental music as an MP3 file, with the `ref` it is mixed by. The same errors as `generateImage`. */
  generateMusic(request: MusicRequest): Promise<MediaResult>;
  /** One text spoken as an MP3 file, with the `ref` it is mixed by. Throws ProviderRejected (`invalid_request`) for a voice or a language the model does not have; otherwise the same errors as `generateImage`. */
  generateSpeech(request: SpeechRequest): Promise<MediaResult>;
  /** What was said in a recording, as text; the language is told from the recording. Throws ProviderRejected (`invalid_request`) for one with nothing in it; otherwise the same errors as `generateImage`. */
  transcribe(request: TranscriptRequest): Promise<TranscriptResult>;
  /**
   * The video with its sound, as one MP4 that starts playing before it is all fetched: the picture
   * as it was, the sound as AAC. Throws ProviderRejected (`invalid_request`) for a ref it did not
   * give, or with neither music nor a voice; otherwise the same errors as `generateImage`.
   */
  mixVideo(request: MixRequest): Promise<MediaResult>;
  /**
   * The model's published prices and what it accepts. Throws ProviderRejected (`media_model_missing`)
   * for a model that cannot be used, ProviderUnavailable when they cannot be read.
   */
  facts(model: string): Promise<MediaModelFacts>;
  /** The models of a kind the provider offers now (live ones only), for staff to choose from. */
  models(kind: MediaKind): Promise<MediaModelOption[]>;
}

/** The provider in use, or null when it is `disabled`. */
export type MediaSlot = MediaProvider | null;

export const IMAGE_MIME: Record<ImageFormat, { mimeType: string; extension: string }> = {
  png: { mimeType: "image/png", extension: "png" },
  jpeg: { mimeType: "image/jpeg", extension: "jpg" },
  webp: { mimeType: "image/webp", extension: "webp" },
};
export const GLB_MIME = { mimeType: "model/gltf-binary", extension: "glb" } as const;
export const VIDEO_MIME = { mimeType: "video/mp4", extension: "mp4" } as const;
export const AUDIO_MIME = { mimeType: "audio/mpeg", extension: "mp3" } as const;

/** Whether the bytes are a file of that format, by its first bytes. */
export function looksLike(bytes: Buffer, format: ImageFormat | "glb" | "mp4" | "mp3"): boolean {
  // An MP3 opens with an ID3 tag, or straight with a frame: eleven set bits.
  if (format === "mp3") return bytes.length > 3 && (bytes.toString("latin1", 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0));
  if (format === "png") return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (format === "jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (format === "webp") return bytes.length > 12 && bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP";
  // An MP4 opens with a box whose type, after its four bytes of length, is `ftyp`.
  if (format === "mp4") return bytes.length >= 12 && bytes.toString("latin1", 4, 8) === "ftyp";
  return bytes.length >= 12 && bytes.toString("latin1", 0, 4) === "glTF";
}
