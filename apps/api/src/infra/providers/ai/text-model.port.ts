/**
 * The text-model capability (docs/features/ai-and-chat.md): one port, adapters chosen by config
 * (`AI_TEXT_PROVIDER`), so switching provider is a setting, never a code change in a module.
 * Modules inject TEXT_MODEL and never import an adapter.
 */
export const TEXT_MODEL = Symbol("TEXT_MODEL");

/** `disabled`: no provider; AI actions are refused (`ai_unavailable`). */
export const TEXT_MODEL_ADAPTER_NAMES = ["ollama", "simulated", "disabled"] as const;
export type TextModelAdapterName = (typeof TEXT_MODEL_ADAPTER_NAMES)[number];

export const TextModelOperation = {
  stream: "ai.text.stream",
} as const;

export const TextModelErrorCode = {
  /** The configured model is not installed or not offered. */
  modelMissing: "ai_model_missing",
  /** The answer stopped before the provider said it was done. */
  streamBroken: "ai_stream_broken",
} as const;

export interface TextTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface TextRequest {
  turns: TextTurn[];
  /** The most tokens the model may write. */
  maxOutputTokens: number;
  /** Stops the call: the person stopped the reply, or left. */
  signal?: AbortSignal;
}

export interface TextUsage {
  inputTokens: number;
  outputTokens: number;
  /**
   * The call's cost in millionths of a US dollar, when the provider reports it. Null: the cost is
   * the tokens priced by the AI settings (Ollama reports tokens only).
   */
  costMicroUsd: number | null;
}

export type TextPiece = { type: "text"; text: string } | { type: "done"; usage: TextUsage };

export interface TextModelProvider {
  /** For logs and the ledger, for example `ollama`. */
  readonly name: string;
  /** The model that answers, for example `qwen3:4b`. */
  readonly model: string;
  /**
   * The reply as it is written: text pieces, then one `done` with the usage. Throws a
   * ProviderError (unavailable, rejected) before or during the stream; an aborted signal ends it
   * with an AbortError.
   */
  stream(request: TextRequest): AsyncIterable<TextPiece>;
}

/** The provider in use, or null when it is `disabled`. */
export type TextModelSlot = TextModelProvider | null;
