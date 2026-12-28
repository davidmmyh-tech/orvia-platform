import { randomUUID } from "node:crypto";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderError, ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { streamLines } from "../stream-lines";
import {
  type TextFinish,
  TextModelErrorCode,
  type TextModelOption,
  TextModelOperation,
  type TextModelProvider,
  type TextModelRates,
  type TextPiece,
  type TextRequest,
  type TextUsage,
  usdToMicroUp,
} from "../text-model.port";

export const RUNWARE_TEXT_API_URL = "https://api.runware.ai/v1";
/** Runware's public model catalog: every model with its AIR id, status and the address of its schema. */
export const RUNWARE_CATALOG_URL = "https://runware.ai/docs/models/index.json";
/** A model's schema is only ever read from here, whatever the catalog says. */
const RUNWARE_SCHEMA_PREFIX = "https://runware.ai/docs/models/";
/** The text default (plan 08, section 17), until staff choose another in the admin. */
export const RUNWARE_DEFAULT_TEXT_MODEL = "anthropic:claude@haiku-4.5";

export interface RunwareTextOptions {
  /** Never logged. */
  apiKey: string;
  log: ProviderLog;
  /** Tests pass a fake Runware; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** The longest wait for an answer to begin, and between two pieces of it. How long a whole answer takes has no limit here. */
  connectTimeoutMs?: number;
  idleTimeoutMs?: number;
}

/** One event of the stream. Only these fields are read. */
interface RunwareChunk {
  resultIndex?: number;
  delta?: { text?: unknown };
  text?: unknown;
  finishReason?: unknown;
  cost?: unknown;
  usage?: {
    promptTokens?: unknown;
    completionTokens?: unknown;
    thinkingTokens?: unknown;
    promptTokensDetails?: { cachedTokens?: unknown; cacheCreationTokens?: unknown };
    completionTokensDetails?: { reasoningTokens?: unknown };
  };
  errors?: RunwareError[];
}
interface RunwareError {
  code?: unknown;
}
interface CatalogEntry {
  air?: unknown;
  name?: unknown;
  creator?: unknown;
  status?: unknown;
  capabilities?: unknown;
  schema?: unknown;
}
interface ModelSchema {
  info?: { "x-pricing"?: { basis?: unknown; rates?: Array<{ amount?: unknown; unit?: unknown; addon?: unknown }> } };
  components?: { schemas?: { RequestBody?: { items?: { properties?: { settings?: { properties?: Record<string, unknown> }; inputs?: { properties?: Record<string, unknown> } } } } } };
}

/** Whether an answer came as one body and not as a stream of pieces. */
const isWhole = (res: Response): boolean => (res.headers.get("content-type") ?? "").includes("application/json");
const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
const FINISH: Record<string, TextFinish> = { stop: "stop", length: "length", content_filter: "content_filter" };
/** Runware's own refusals of what was asked or written. */
const CONTENT_CODES = new Set(["rejectedContent", "rejectedRequest"]);
/** Prices that follow the tokens used. Other bases (a floor, a pass-through) cannot be held for from the rates. */
const TOKEN_BASES = new Set(["token", "plusTokens"]);

/**
 * Runware text (docs/providers/runware/README.md; reference/models-api.md, textInference): one
 * task, streamed as server-sent events, with its real cost and token counts in the last event.
 * The only file that calls Runware for text. Prompts and replies are never logged.
 */
export class RunwareTextModel implements TextModelProvider {
  readonly name = "runware";
  readonly defaultModel = RUNWARE_DEFAULT_TEXT_MODEL;
  private readonly fetch: typeof fetch;

  constructor(private readonly options: RunwareTextOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
  }

  async *stream(request: TextRequest): AsyncIterable<TextPiece> {
    const system = request.turns.filter((turn) => turn.role === "system").map((turn) => turn.content).join("\n\n");
    const task = {
      taskType: "textInference",
      model: request.model,
      deliveryMethod: "stream",
      messages: request.turns.filter((turn) => turn.role !== "system").map((turn) => ({ role: turn.role, content: turn.content })),
      // Sent inside the request as data URIs: nothing is stored at Runware, and no address of ours is given out.
      ...(request.images?.length ? { inputs: { images: request.images.map((image) => `data:${image.mimeType};base64,${image.data.toString("base64")}`) } } : {}),
      settings: {
        ...(system ? { systemPrompt: system } : {}),
        maxTokens: request.maxOutputTokens,
        // The system turn only: it is the same from call to call, the history is not.
        ...(system && request.cache ? { cache: { scope: "system", ttl: request.cache } } : {}),
        ...(request.thinking ? { thinkingLevel: request.thinking } : {}),
      },
      includeCost: true,
      includeUsage: true,
    };

    // Tried again only while Runware has not taken the task (down, overloaded, rate limited). A call
    // that timed out may be running and billed, so it is not sent twice. A new task id per attempt.
    const { res, taskId } = await callProvider(
      { provider: this.name, operation: TextModelOperation.stream, log: this.options.log, sleep: this.options.sleep, policy: { attempts: 3, timeoutMs: this.options.connectTimeoutMs ?? 60_000, delaysMs: [1_000, 4_000] } },
      async (timeout) => {
        const taskUUID = randomUUID();
        // The signal of a fetch also ends its body, so the timer is not handed over itself: it would cut an answer that takes longer to write than to begin.
        const waiting = new AbortController();
        const late = () => waiting.abort(timeout.reason);
        timeout.addEventListener("abort", late, { once: true });
        let answer: Response;
        try {
          answer = await this.fetch(RUNWARE_TEXT_API_URL, {
            method: "POST",
            headers: { authorization: `Bearer ${this.options.apiKey}`, "content-type": "application/json", accept: "text/event-stream" },
            body: JSON.stringify([{ ...task, taskUUID }]),
            signal: request.signal ? AbortSignal.any([waiting.signal, request.signal]) : waiting.signal,
          });
        } catch (cause) {
          const name = (cause as Error | undefined)?.name;
          if (request.signal?.aborted || name === "TimeoutError" || name === "AbortError") throw new ProviderUnavailable(ProviderErrorCode.timeout, { cause, retryable: false });
          throw cause;
        }
        if (!answer.ok) throw failure(answer.status, ((await answer.json().catch(() => null)) as RunwareChunk | null)?.errors);
        if (!answer.body) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
        // The stream began: from here only silence ends it (streamLines). An answer in one body stays under the timer.
        if (!isWhole(answer)) timeout.removeEventListener("abort", late);
        return { res: answer, taskId: taskUUID };
      },
    );
    yield { type: "start", taskId };

    const broken = (code: string, vendorCode?: string) => new ProviderUnavailable(code, { provider: this.name, operation: TextModelOperation.stream, vendorCode, retryable: false });
    // What the last event carries. Kept in one object: it is filled from inside `read`.
    const end: { finish: TextFinish | null; usage: RunwareChunk["usage"]; cost: number | null } = { finish: null, usage: undefined, cost: null };

    const read = (chunk: RunwareChunk): string => {
      if (chunk.errors?.length) throw streamFailure(chunk.errors, this.name);
      if ((chunk.resultIndex ?? 0) !== 0) return "";
      if (typeof chunk.finishReason === "string") end.finish = FINISH[chunk.finishReason] ?? "unknown";
      if (chunk.usage) end.usage = chunk.usage;
      if (typeof chunk.cost === "number" && Number.isFinite(chunk.cost) && chunk.cost >= 0) end.cost = usdToMicroUp(chunk.cost);
      const text = chunk.delta?.text ?? chunk.text;
      return typeof text === "string" ? text : "";
    };
    const parse = (json: string): RunwareChunk => {
      try {
        return JSON.parse(json) as RunwareChunk;
      } catch (cause) {
        throw new ProviderUnavailable(ProviderErrorCode.badResponse, { provider: this.name, operation: TextModelOperation.stream, cause, retryable: false });
      }
    };

    if (isWhole(res)) {
      // Not a stream after all: one body with the whole answer, or the errors.
      const body = parse(await res.text()) as RunwareChunk & { data?: RunwareChunk[] };
      if (body.errors?.length) throw streamFailure(body.errors, this.name);
      const text = read(body.data?.[0] ?? {});
      if (text) yield { type: "text", text };
    } else {
      for await (const line of streamLines(res.body!, this.options.idleTimeoutMs ?? 60_000, request.signal)) {
        // Server-sent events: `data: <json>`; `: ping` comments and other fields are skipped.
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") break;
        const text = read(parse(data));
        if (text) yield { type: "text", text };
      }
    }
    if (end.finish === null) throw broken(TextModelErrorCode.streamBroken);
    yield { type: "done", finish: end.finish, usage: toUsage(end.usage, end.cost) };
  }

  /** Read from Runware's public catalog and the model's schema (`x-pricing`). No key is sent: they are public pages. */
  rates(model: string): Promise<TextModelRates> {
    const { log, sleep } = this.options;
    return callProvider({ provider: this.name, operation: TextModelOperation.rates, log, sleep, policy: { timeoutMs: 20_000 } }, async (signal) => {
      const catalog = await this.page<CatalogEntry[]>(RUNWARE_CATALOG_URL, signal);
      const entry = Array.isArray(catalog) ? catalog.find((item) => item?.air === model) : undefined;
      if (!entry) throw new ProviderRejected(TextModelErrorCode.modelMissing, { vendorCode: "unknown" });
      if (entry.status !== "live") throw new ProviderRejected(TextModelErrorCode.modelMissing, { vendorCode: "not_live" });
      if (!Array.isArray(entry.capabilities) || !entry.capabilities.includes("text-to-text")) throw new ProviderRejected(TextModelErrorCode.modelMissing, { vendorCode: "not_text" });
      if (typeof entry.schema !== "string" || !entry.schema.startsWith(RUNWARE_SCHEMA_PREFIX)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });

      const schema = await this.page<ModelSchema>(entry.schema, signal);
      const pricing = schema?.info?.["x-pricing"];
      if (typeof pricing?.basis !== "string" || !TOKEN_BASES.has(pricing.basis)) throw new ProviderRejected(TextModelErrorCode.modelMissing, { vendorCode: "not_token_priced" });
      // Several rates for one unit (by input kind or context size): the highest, so a hold is never short.
      const highest = (unit: string): number | null => {
        const amounts = (pricing.rates ?? []).filter((rate) => rate.unit === unit && rate.addon !== true && typeof rate.amount === "number" && rate.amount >= 0).map((rate) => perMillion(rate.amount as number));
        return amounts.length ? Math.max(...amounts) : null;
      };
      const input = highest("inputToken");
      const output = highest("outputToken");
      if (input === null || output === null) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      const task = schema.components?.schemas?.RequestBody?.items?.properties;
      const settings = task?.settings?.properties ?? {};
      return {
        model,
        inputMicroUsdPerMTok: input,
        outputMicroUsdPerMTok: output,
        cachedInputMicroUsdPerMTok: highest("cachedInputToken"),
        cacheWriteMicroUsdPerMTok: highest("cacheWriteToken"),
        cache: "cache" in settings,
        thinking: "thinkingLevel" in settings,
        images: "images" in (task?.inputs?.properties ?? {}),
      };
    });
  }

  /** Every live text model in Runware's public catalog, by name. */
  models(): Promise<TextModelOption[]> {
    const { log, sleep } = this.options;
    return callProvider({ provider: this.name, operation: TextModelOperation.models, log, sleep, policy: { timeoutMs: 20_000 } }, async (signal) => {
      const catalog = await this.page<CatalogEntry[]>(RUNWARE_CATALOG_URL, signal);
      if (!Array.isArray(catalog)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      return catalog
        .filter((item) => typeof item?.air === "string" && item.status === "live" && Array.isArray(item.capabilities) && item.capabilities.includes("text-to-text"))
        .map((item) => ({ model: item.air as string, name: typeof item.name === "string" && item.name ? item.name : (item.air as string), creator: typeof item.creator === "string" && item.creator ? item.creator : null }))
        .sort((a, b) => a.name.localeCompare(b.name));
    });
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

/** US dollars per token, as published, to micro-dollars per million tokens, rounded up. */
const perMillion = (usdPerToken: number): number => Math.ceil(Number((usdPerToken * 1e12).toFixed(3)));

function toUsage(usage: RunwareChunk["usage"], costMicroUsd: number | null): TextUsage {
  return {
    inputTokens: count(usage?.promptTokens),
    outputTokens: count(usage?.completionTokens),
    cachedTokens: count(usage?.promptTokensDetails?.cachedTokens),
    cacheWriteTokens: count(usage?.promptTokensDetails?.cacheCreationTokens),
    reasoningTokens: count(usage?.completionTokensDetails?.reasoningTokens ?? usage?.thinkingTokens),
    costMicroUsd,
  };
}

const vendorCodeOf = (errors: RunwareError[] | undefined): string | undefined => {
  const code = errors?.[0]?.code;
  return typeof code === "string" ? code.slice(0, 80) : undefined;
};

/** A call Runware did not take (reference/models-api.md, Errors). */
function failure(status: number, errors: RunwareError[] | undefined): ProviderError {
  const vendorCode = vendorCodeOf(errors);
  if (status === 401 || status === 403) return new ProviderRejected(ProviderErrorCode.authFailed, { vendorCode });
  if (status === 402) return new ProviderRejected(TextModelErrorCode.balanceEmpty, { vendorCode });
  if (status === 429) return new ProviderUnavailable(ProviderErrorCode.rateLimited, { vendorCode });
  if (status >= 500) return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, { vendorCode });
  if (vendorCode && CONTENT_CODES.has(vendorCode)) return new ProviderRejected(TextModelErrorCode.contentRejected, { vendorCode });
  return new ProviderRejected(ProviderErrorCode.invalidRequest, { vendorCode });
}

/** A task Runware took and then failed: never sent again, since it may be billed. */
function streamFailure(errors: RunwareError[], provider: string): ProviderError {
  const vendorCode = vendorCodeOf(errors);
  const options = { provider, operation: TextModelOperation.stream, vendorCode };
  if (vendorCode && CONTENT_CODES.has(vendorCode)) return new ProviderRejected(TextModelErrorCode.contentRejected, options);
  return new ProviderUnavailable(TextModelErrorCode.streamBroken, { ...options, retryable: false });
}
