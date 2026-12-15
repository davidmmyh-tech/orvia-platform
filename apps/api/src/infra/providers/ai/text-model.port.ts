/**
 * The text-model capability (docs/features/ai-and-chat.md): one port, adapters chosen by config
 * (`AI_TEXT_PROVIDER`), so switching provider is a setting, never a code change in a module.
 * Modules inject TEXT_MODEL and never import an adapter.
 */
export const TEXT_MODEL = Symbol("TEXT_MODEL");

/** `disabled`: no provider; AI actions are refused (`ai_unavailable`). */
export const TEXT_MODEL_ADAPTER_NAMES = ["runware", "simulated", "disabled"] as const;
/** The real provider used when only the key is configured. */
export const TEXT_MODEL_DEFAULT_PROVIDER = TEXT_MODEL_ADAPTER_NAMES[0];
export type TextModelAdapterName = (typeof TEXT_MODEL_ADAPTER_NAMES)[number];

export const TextModelOperation = {
  stream: "ai.text.stream",
  rates: "ai.text.rates",
  models: "ai.text.models",
} as const;

export const TextModelErrorCode = {
  /** The model is not offered: unknown, not live, not a text model, or not priced by the token. */
  modelMissing: "ai_model_missing",
  /** The answer stopped before the provider said it was done. */
  streamBroken: "ai_stream_broken",
  /** The provider refused what was asked or what was written (its content rules). */
  contentRejected: "ai_content_rejected",
  /** The provider's prepaid balance is too low to run the call. */
  balanceEmpty: "ai_provider_balance_empty",
} as const;

export interface TextTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

/** The picture formats a model reads. */
export const TEXT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** A picture the model reads. Never logged. */
export interface TextImage {
  mimeType: (typeof TEXT_IMAGE_TYPES)[number];
  data: Buffer;
}

export interface TextRequest {
  /** The model that answers, in the provider's naming (Runware: an AIR id). */
  model: string;
  /** System turns first, then the conversation; the last turn is the person's. */
  turns: TextTurn[];
  /** The most tokens the model may write. */
  maxOutputTokens: number;
  /** Pictures the model reads with the conversation; they count as input. Only for a model whose rates say `images`. */
  images?: TextImage[];
  /** Asks the provider to keep the system turns in its cache this long. Only for a model whose rates say `cache`. */
  cache?: "5m" | "1h";
  /** How much the model reasons first. Only for a model whose rates say `thinking`. */
  thinking?: "off" | "low";
  /** Stops the call: the person stopped the reply, or left. */
  signal?: AbortSignal;
}

export interface TextUsage {
  /** Every input token, cached ones included. */
  inputTokens: number;
  /** Every output token, reasoning included. */
  outputTokens: number;
  /** Input tokens read from the provider's cache; part of `inputTokens`. */
  cachedTokens: number;
  /** Input tokens written into the provider's cache; part of `inputTokens`. */
  cacheWriteTokens: number;
  /** Output tokens spent reasoning; part of `outputTokens`. */
  reasoningTokens: number;
  /**
   * The call's cost in millionths of a US dollar, when the provider reports it. Null: the cost is
   * the tokens at the model's rates.
   */
  costMicroUsd: number | null;
}

/** Why the model stopped writing. `length`: it reached `maxOutputTokens`. */
export type TextFinish = "stop" | "length" | "content_filter" | "unknown";

export type TextPiece =
  /** The provider accepted the call: its id there, for the ledger. Before any text. */
  | { type: "start"; taskId: string }
  | { type: "text"; text: string }
  | { type: "done"; usage: TextUsage; finish: TextFinish };

/** A model's published prices, in millionths of a US dollar per million tokens (whole numbers, rounded up). */
export interface TextModelRates {
  model: string;
  inputMicroUsdPerMTok: number;
  outputMicroUsdPerMTok: number;
  /** Input read from the cache. Null: the model lists no such rate. */
  cachedInputMicroUsdPerMTok: number | null;
  /** Input written into the cache. Null: the model lists no such rate. */
  cacheWriteMicroUsdPerMTok: number | null;
  /** The model takes `cache` in a request. */
  cache: boolean;
  /** The model takes `thinking` in a request. */
  thinking: boolean;
  /** The model takes `images` in a request. */
  images: boolean;
}

/** A model staff can choose for a use case. */
export interface TextModelOption {
  /** The id sent in a request. */
  model: string;
  /** For people, for example `Claude Haiku 4.5`. */
  name: string;
  /** Who makes it, when the provider says. */
  creator: string | null;
}

export interface TextModelProvider {
  /** For logs and the ledger, for example `runware`. */
  readonly name: string;
  /** The model used until staff choose another in the admin. */
  readonly defaultModel: string;
  /**
   * The reply as it is written: `start`, text pieces, then one `done` with the usage. Throws a
   * ProviderError (unavailable, rejected) before or during the stream; an aborted signal ends it
   * with an error and no `done`.
   */
  stream(request: TextRequest): AsyncIterable<TextPiece>;
  /**
   * The model's published prices and what it accepts. Where a price depends on the size or kind of
   * the input, the highest is given. Throws ProviderRejected (`ai_model_missing`) for a model that
   * cannot be used, ProviderUnavailable when the prices cannot be read.
   */
  rates(model: string): Promise<TextModelRates>;
  /**
   * The text models the provider offers now (live ones only), for staff to choose from. Whether one
   * can be held for is checked by `rates` when it is chosen. Throws ProviderUnavailable when the
   * list cannot be read.
   */
  models(): Promise<TextModelOption[]>;
}

/** The provider in use, or null when it is `disabled`. */
export type TextModelSlot = TextModelProvider | null;

/** US dollars as the provider reports them, to whole micro-dollars, rounded up (never under-charged). */
export const usdToMicroUp = (usd: number): number => Math.ceil(Number((usd * 1_000_000).toFixed(6)));
