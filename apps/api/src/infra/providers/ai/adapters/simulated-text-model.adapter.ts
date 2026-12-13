import type { ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderUnavailable } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { type TextModelProvider, TextModelErrorCode, TextModelOperation, type TextPiece, type TextRequest } from "../text-model.port";

/** Tokens, roughly: four characters each. */
const tokensOf = (text: string) => Math.ceil(text.length / 4);

/**
 * Answers without a model, for tests (needs SIMULATIONS_ENABLED). The reply repeats the last
 * message, a word per piece, up to `maxOutputTokens` words. A last message with `+unavailable`
 * fails before any text; with `+break`, after the first word. `delayMs` spaces the pieces.
 */
export class SimulatedTextModel implements TextModelProvider {
  readonly name = "simulated";
  readonly model = "simulated-chat";

  constructor(private readonly options: { log: ProviderLog; delayMs?: number }) {}

  async *stream(request: TextRequest): AsyncIterable<TextPiece> {
    const last = request.turns.at(-1)?.content ?? "";
    const base = { provider: this.name, operation: TextModelOperation.stream };
    if (last.includes("+unavailable")) {
      this.options.log.error({ ...base, event: ProviderEvent.callFailed, attempt: 1, durationMs: 0, errorCode: ProviderErrorCode.unreachable }, "Provider call failed");
      throw new ProviderUnavailable(ProviderErrorCode.unreachable, base);
    }
    this.options.log.info({ ...base, event: ProviderEvent.callSucceeded, attempt: 1, durationMs: 0 }, "Provider call succeeded");
    const words = `Test reply: ${last}`.split(/\s+/).slice(0, request.maxOutputTokens);
    for (const [index, word] of words.entries()) {
      request.signal?.throwIfAborted();
      if (this.options.delayMs) await new Promise((resolve) => setTimeout(resolve, this.options.delayMs));
      request.signal?.throwIfAborted();
      yield { type: "text", text: index === 0 ? word : ` ${word}` };
      if (last.includes("+break")) throw new ProviderUnavailable(TextModelErrorCode.streamBroken, { ...base, retryable: false });
    }
    const input = request.turns.reduce((sum, turn) => sum + tokensOf(turn.content), 0);
    yield { type: "done", usage: { inputTokens: input, outputTokens: words.length, costMicroUsd: null } };
  }
}
