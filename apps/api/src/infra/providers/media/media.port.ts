/**
 * The media capability (docs/features/ai-media.md): images and 3D models. One port, adapters chosen
 * by config (`AI_MEDIA_PROVIDER`), so switching provider is a setting. Modules inject MEDIA_MODEL
 * and never import an adapter. One call makes one file: asking for several is several calls, so
 * each has its own id, cost and outcome.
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

export type MediaKind = "image" | "model3d";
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

export interface MediaFile {
  bytes: Buffer;
  mimeType: string;
  /** Without the dot: `png`, `jpg`, `webp`, `glb`. */
  extension: string;
}

export interface MediaResult {
  /** The call's id at the provider, for the ledger. */
  taskId: string;
  file: MediaFile;
  /** The call's cost in millionths of a US dollar, when the provider reports it. Null: the hold's price is charged. */
  costMicroUsd: number | null;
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
  /** `output`: for the file made. `input`: for each picture sent. `megapixel`: for each million pixels of the file made. */
  unit: "output" | "input" | "megapixel";
  /** Added on top of the price of the file, when the request uses what it names. */
  extra: boolean;
  /** Not a listed price: what one real run cost, for a model billed by the time it takes. */
  measured: boolean;
  /** Only for a request with no pictures (`text`) or with some (`image`). Null: both. */
  mode: "text" | "image" | null;
  /** Only for this quality. Null: any. */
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
  /** Images: the qualities it can be asked for, cheapest first as published. Empty: it has none. */
  qualities: string[];
  /** Images: the sides it draws, in pixels. Null: the provider does not say. */
  size: { min: number; max: number; step: number } | null;
  /** How many pictures a request may send. 0: none. */
  maxInputs: number;
  /** 3D: it can be asked in words. Images always can. */
  takesPrompt: boolean;
  /** 3D: it can make real-looking materials. */
  materials: boolean;
  profile: MediaProfile;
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
  /** The models used until staff choose others in the admin. */
  readonly defaultModels: Record<MediaKind, string>;
  /**
   * One picture. Waits until it is made and fetched. Throws ProviderUnavailable (down, failed,
   * timed out) or ProviderRejected (content, input, key, balance, a request the model does not
   * take). A call that failed is not charged by the provider; one that timed out may be.
   */
  generateImage(request: ImageRequest): Promise<MediaResult>;
  /** One 3D model, as a GLB file. The same errors as `generateImage`. */
  generate3d(request: Model3dRequest): Promise<MediaResult>;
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

/** Whether the bytes are a file of that format, by its first bytes. */
export function looksLike(bytes: Buffer, format: ImageFormat | "glb"): boolean {
  if (format === "png") return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (format === "jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (format === "webp") return bytes.length > 12 && bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP";
  return bytes.length >= 12 && bytes.toString("latin1", 0, 4) === "glTF";
}
