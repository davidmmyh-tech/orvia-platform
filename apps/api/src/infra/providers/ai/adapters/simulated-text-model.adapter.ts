import { simulatedWait } from "../../simulations";
import { randomUUID } from "node:crypto";
import type { ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { TextModelErrorCode, type TextModelOption, TextModelOperation, type TextModelProvider, type TextModelRates, type TextPiece, type TextRequest } from "../text-model.port";

/** What is said with every message (chat-rules.ts: to propose work asked for, and what language to reply in): instructions, so no part of what is repeated. */
const LANGUAGE_NOTE = /(?:\n+\[(?:If this asks for work|Reply to this in) [^\]]*\])+$/;

/** Tokens, roughly: four characters each. */
const tokensOf = (text: string) => Math.ceil(text.length / 4);

export const SIMULATED_TEXT_MODEL = "simulated-chat";
/** What the simulated models cost until a test says otherwise: a micro-dollar a token, both ways. */
export const SIMULATED_RATES: Omit<TextModelRates, "model"> = {
  inputMicroUsdPerMTok: 1_000_000,
  outputMicroUsdPerMTok: 1_000_000,
  cachedInputMicroUsdPerMTok: null,
  cacheWriteMicroUsdPerMTok: null,
  cache: false,
  thinking: false,
  images: true,
};
/** What the simulator counts for each picture it is sent. */
export const SIMULATED_IMAGE_TOKENS = 300;

/** How many pieces of a reply `delayMs` spaces; the rest come at once. A site's fill repeats 2,000 words, a minute of waiting that shows nothing. */
const SPACED_PIECES = 300;

/**
 * Answers without a model, for tests (needs SIMULATIONS_ENABLED). The reply repeats the last
 * message, a word per piece and per token, up to `maxOutputTokens` words. Markers in the last message:
 * `+unavailable` fails before any text; `+nofunds` and `+refused` are refused by the provider (an
 * empty balance, a bad request); `+break` fails after the first word; `+costed` reports its own
 * cost (two micro-dollars a token); `+costly` reports a cost of 5 US dollars; `+cached` reports the
 * system turn as read from the cache. `delayMs` spaces the first pieces (`SPACED_PIECES`). Each picture sent counts as
 * SIMULATED_IMAGE_TOKENS of input.
 * Any model named `simulated-…` exists, except `simulated-missing`. Tests set `ratesNow` to change
 * the published prices, and read `requests` to see what was asked (never logged).
 */
export class SimulatedTextModel implements TextModelProvider {
  readonly name = "simulated";
  readonly defaultModel = SIMULATED_TEXT_MODEL;
  ratesNow: Omit<TextModelRates, "model"> = SIMULATED_RATES;
  ratesFailWith: Error | null = null;
  readonly requests: Array<Omit<TextRequest, "signal">> = [];

  /** `delayMs` spaces the pieces of a reply; `callDelayMs` is the wait before any call answers (SIMULATIONS_DELAY_MS). */
  constructor(private readonly options: { log: ProviderLog; delayMs?: number; callDelayMs?: number }) {}

  async *stream(request: TextRequest): AsyncIterable<TextPiece> {
    const { signal, ...asked } = request;
    this.requests.push(asked);
    await simulatedWait(this.options.callDelayMs);
    const last = request.turns.at(-1)?.content ?? "";
    const base = { provider: this.name, operation: TextModelOperation.stream };
    if (last.includes("+unavailable")) {
      this.options.log.error({ ...base, event: ProviderEvent.callFailed, attempt: 1, durationMs: 0, errorCode: ProviderErrorCode.unreachable }, "Provider call failed");
      throw new ProviderUnavailable(ProviderErrorCode.unreachable, base);
    }
    const refusal = last.includes("+nofunds") ? TextModelErrorCode.balanceEmpty : last.includes("+refused") ? ProviderErrorCode.invalidRequest : null;
    if (refusal) {
      this.options.log.warn({ ...base, event: ProviderEvent.callRejected, attempt: 1, durationMs: 0, errorCode: refusal }, "Provider refused the call");
      throw new ProviderRejected(refusal, { ...base, vendorCode: "simulatedRefusal" });
    }
    this.options.log.info({ ...base, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    yield { type: "start", taskId: randomUUID() };
    // `+read:<name>=<question>` answers with read lines (docs/features/ai-and-chat.md, Reading), as a model that wants to read first does.
    const reads = last.startsWith("What you read") ? [] : [...last.matchAll(/\+read:([A-Za-z_]+)(?:=(\S+))?/g)].map(([, name, query]) => `READ ${name}: ${(query ?? "").replace(/_/g, " ")}`);
    const all = reads.length > 0 ? reads.join("\n").split(/(?<=\n)| /).filter(Boolean) : `Test reply: ${last.replace(LANGUAGE_NOTE, "")}`.split(/\s+/);
    const words = all.slice(0, request.maxOutputTokens);
    for (const [index, word] of words.entries()) {
      signal?.throwIfAborted();
      if (this.options.delayMs && index < SPACED_PIECES) await new Promise((resolve) => setTimeout(resolve, this.options.delayMs));
      signal?.throwIfAborted();
      yield { type: "text", text: index === 0 ? word : ` ${word}` };
      if (last.includes("+break")) throw new ProviderUnavailable(TextModelErrorCode.streamBroken, { ...base, retryable: false });
    }
    const input = request.turns.reduce((sum, turn) => sum + tokensOf(turn.content), 0) + (request.images?.length ?? 0) * SIMULATED_IMAGE_TOKENS;
    const system = request.turns.filter((turn) => turn.role === "system").reduce((sum, turn) => sum + tokensOf(turn.content), 0);
    const costMicroUsd = last.includes("+costly") ? 5_000_000 : last.includes("+costed") ? (input + words.length) * 2 : null;
    yield {
      type: "done",
      finish: words.length < all.length ? "length" : "stop",
      usage: { inputTokens: input, outputTokens: words.length, cachedTokens: last.includes("+cached") ? system : 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd },
    };
  }

  /** Two models to choose from. `ratesFailWith` also fails this list, as a provider that is down would. */
  async models(): Promise<TextModelOption[]> {
    await simulatedWait(this.options.callDelayMs);
    if (this.ratesFailWith) throw this.ratesFailWith;
    this.options.log.info({ provider: this.name, operation: TextModelOperation.models, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    return [
      { model: SIMULATED_TEXT_MODEL, name: "Simulated chat", creator: "Orvistra tests" },
      { model: "simulated-pro", name: "Simulated pro", creator: null },
    ];
  }

  async rates(model: string): Promise<TextModelRates> {
    const base = { provider: this.name, operation: TextModelOperation.rates };
    await simulatedWait(this.options.callDelayMs);
    if (this.ratesFailWith) throw this.ratesFailWith;
    if (!model.startsWith("simulated-") || model === "simulated-missing") {
      this.options.log.warn({ ...base, event: ProviderEvent.callRejected, attempt: 1, durationMs: 0, errorCode: TextModelErrorCode.modelMissing }, "Provider refused the call");
      throw new ProviderRejected(TextModelErrorCode.modelMissing, base);
    }
    this.options.log.info({ ...base, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    return { model, ...this.ratesNow };
  }
}
