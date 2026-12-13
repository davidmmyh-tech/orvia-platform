import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { type TextModelProvider, TextModelErrorCode, TextModelOperation, type TextPiece, type TextRequest } from "../text-model.port";

export interface OllamaOptions {
  log: ProviderLog;
  /** For example http://localhost:11434. */
  url: string;
  model: string;
  /** Tests pass a fake Ollama; everything else uses the global fetch. */
  fetch?: typeof fetch;
  /** Wait for the first answer (a cold model loads first) and between pieces. */
  connectTimeoutMs?: number;
  idleTimeoutMs?: number;
}

/** One line of Ollama's streamed /api/chat answer (newline-delimited JSON). */
interface OllamaLine {
  message?: { content?: string };
  done?: boolean;
  prompt_eval_count?: number;
  eval_count?: number;
  error?: string;
}

/**
 * Ollama (https://github.com/ollama/ollama/blob/main/docs/api.md#generate-a-chat-completion):
 * the chat endpoint, streamed. Ollama reports tokens, not money, so `costMicroUsd` is null and the
 * cost comes from the AI settings' token prices. Thinking is off: only the reply is streamed.
 */
export class OllamaTextModel implements TextModelProvider {
  readonly name = "ollama";
  readonly model: string;
  private readonly fetch: typeof fetch;

  constructor(private readonly options: OllamaOptions) {
    this.model = options.model;
    this.fetch = options.fetch ?? globalThis.fetch;
  }

  async *stream(request: TextRequest): AsyncIterable<TextPiece> {
    const url = `${this.options.url.replace(/\/+$/, "")}/api/chat`;
    const body = JSON.stringify({
      model: this.model,
      messages: request.turns,
      stream: true,
      think: false,
      options: { num_predict: request.maxOutputTokens },
    });
    // Retried while nothing has been streamed yet: only the start of the call.
    const res = await callProvider(
      { provider: this.name, operation: TextModelOperation.stream, log: this.options.log, policy: { attempts: 2, timeoutMs: this.options.connectTimeoutMs ?? 120_000 } },
      async (timeout) => {
        const signal = request.signal ? AbortSignal.any([timeout, request.signal]) : timeout;
        const answer = await this.fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, signal });
        if (answer.ok && answer.body) return answer;
        const text = await answer.text().catch(() => "");
        if (answer.status === 404) throw new ProviderRejected(TextModelErrorCode.modelMissing, { vendorCode: text.slice(0, 120) });
        if (answer.status === 400) throw new ProviderRejected(ProviderErrorCode.invalidRequest, { vendorCode: text.slice(0, 120) });
        throw new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${answer.status}`);
      },
    );

    let done = false;
    for await (const line of lines(res.body!, this.options.idleTimeoutMs ?? 60_000, request.signal)) {
      let parsed: OllamaLine;
      try {
        parsed = JSON.parse(line) as OllamaLine;
      } catch (cause) {
        throw new ProviderUnavailable(ProviderErrorCode.badResponse, { provider: this.name, operation: TextModelOperation.stream, cause, retryable: false });
      }
      if (parsed.error) throw new ProviderUnavailable(TextModelErrorCode.streamBroken, { provider: this.name, operation: TextModelOperation.stream, vendorCode: parsed.error.slice(0, 120), retryable: false });
      const text = parsed.message?.content ?? "";
      if (text) yield { type: "text", text };
      if (parsed.done) {
        done = true;
        yield { type: "done", usage: { inputTokens: parsed.prompt_eval_count ?? 0, outputTokens: parsed.eval_count ?? 0, costMicroUsd: null } };
        break;
      }
    }
    if (!done) throw new ProviderUnavailable(TextModelErrorCode.streamBroken, { provider: this.name, operation: TextModelOperation.stream, retryable: false });
  }
}

/** The body's lines; fails when nothing arrives for `idleMs`, and stops when `signal` aborts. */
async function* lines(body: ReadableStream<Uint8Array>, idleMs: number, signal?: AbortSignal): AsyncIterable<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      signal?.throwIfAborted();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const idle = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ProviderUnavailable(ProviderErrorCode.timeout, { retryable: false })), idleMs);
      });
      const aborted = signal
        ? new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error), { once: true }))
        : null;
      const { value, done } = await Promise.race([reader.read(), idle, ...(aborted ? [aborted] : [])]).finally(() => clearTimeout(timer));
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        if (line) yield line;
      }
    }
    if (buffer.trim()) yield buffer.trim();
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
