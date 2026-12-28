import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { describeTextModelContract } from "../contract/text-model.contract";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { TextModelErrorCode, type TextPiece, type TextRequest } from "../text-model.port";
import { RUNWARE_CATALOG_URL, RUNWARE_DEFAULT_TEXT_MODEL, RUNWARE_TEXT_API_URL, RunwareTextModel } from "./runware-text.adapter";

const KEY = "test-runware-key-0123456789";
const SCHEMA_URL = "https://runware.ai/docs/models/anthropic-claude-haiku-4-5/schema.json";

type Task = { taskUUID: string; model: string; messages: Array<{ role: string; content: string }>; settings: Record<string, unknown> } & Record<string, unknown>;

/** The catalog and schema as Runware publishes them, cut down to what is read. */
const catalog = (overrides: Record<string, unknown> = {}) => [
  { id: "other-model", air: "other:model@1", name: "Other Image Model", status: "live", capabilities: ["text-to-image"], creator: "Other", schema: "https://runware.ai/docs/models/other-model/schema.json" },
  { id: "old-text", air: "old:text@1", name: "Old Text Model", status: "deprecated", capabilities: ["text-to-text"], creator: "Other", schema: "https://runware.ai/docs/models/old-text/schema.json" },
  { id: "a-text", air: "a:text@1", name: "A Text Model", status: "live", capabilities: ["text-to-text"], schema: "https://runware.ai/docs/models/a-text/schema.json" },
  { id: "anthropic-claude-haiku-4-5", air: RUNWARE_DEFAULT_TEXT_MODEL, name: "Claude Haiku 4.5", creator: "Anthropic", status: "live", capabilities: ["text-to-text", "image-to-text"], schema: SCHEMA_URL, ...overrides },
];
const schema = (pricing: Record<string, unknown> = {}, settings: Record<string, unknown> = { systemPrompt: {}, cache: {}, maxTokens: {}, thinkingLevel: {} }, inputs: Record<string, unknown> | null = { images: {}, documents: {} }) => ({
  info: {
    "x-pricing": {
      currency: "USD",
      basis: "token",
      rates: [
        { amount: 0.000001, unit: "inputToken" },
        { amount: 0.000005, unit: "outputToken" },
        { amount: 1e-7, unit: "cachedInputToken" },
        { amount: 0.00000125, unit: "cacheWriteToken" },
      ],
      ...pricing,
    },
  },
  components: { schemas: { RequestBody: { items: { properties: { settings: { properties: settings }, ...(inputs ? { inputs: { properties: inputs } } : {}) } } } } },
});

interface Fake {
  /** Replaces the stream's events (each a JSON value, or a raw line). */
  events?: (task: Task) => Array<object | string>;
  /** Answers the task with this instead of a stream. */
  answer?: (task: Task) => Response;
  catalog?: unknown;
  schema?: unknown;
  pageStatus?: number;
}

/**
 * An in-memory stand-in for Runware: the text endpoint streamed as its documentation shows
 * (repeating the last message a word per token, like the simulator), and the two public pages.
 */
function fakeRunware(fake: Fake = {}) {
  const tasks: Task[] = [];
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    if (url !== RUNWARE_TEXT_API_URL) {
      if (fake.pageStatus) return json({}, fake.pageStatus);
      if (url === RUNWARE_CATALOG_URL) return json(fake.catalog ?? catalog());
      if (url === SCHEMA_URL) return json(fake.schema ?? schema());
      return json({}, 404);
    }
    const task = (JSON.parse(String(init?.body)) as Task[])[0]!;
    tasks.push(task);
    if (fake.answer) return fake.answer(task);
    const last = task.messages.at(-1)?.content ?? "";
    if (last.includes("+unavailable")) return json({ errors: [{ code: "serviceOverloaded", message: "Try again." }] }, 503);

    const event = (body: object) => ({ taskUUID: task.taskUUID, taskType: "textInference", ...body });
    const pictures = ((task.inputs as { images?: string[] } | undefined)?.images ?? []).length;
    const all = `Test reply: ${last}`.split(/\s+/);
    const words = all.slice(0, task.settings.maxTokens as number);
    const scripted: Array<object | string> = fake.events?.(task) ?? [
      ": ping",
      ...words.map((word, index) => event({ delta: { text: index === 0 ? word : ` ${word}` }, finishReason: null })),
      ...(last.includes("+break")
        ? []
        : [event({ delta: {}, finishReason: words.length < all.length ? "length" : "stop", usage: { promptTokens: 40 + pictures * 500, completionTokens: words.length, totalTokens: 40 + pictures * 500 + words.length }, cost: 0.000061 }), "data: [DONE]"]),
    ];
    const lines = (last.includes("+break") ? scripted.slice(0, 2) : scripted).map((item) => (typeof item === "string" ? item : `data: ${JSON.stringify(item)}`));
    const encoder = new TextEncoder();
    const signal = init?.signal;
    let index = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (signal?.aborted) return controller.error(signal.reason);
        if (index >= lines.length) return controller.close();
        controller.enqueue(encoder.encode(`${lines[index]}\n\n`));
        index += 1;
      },
    });
    return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
  }) as typeof globalThis.fetch;
  return { fetch, tasks, calls };
}

const model = (fake: ReturnType<typeof fakeRunware>, log: ProviderLog = recordingLog()) => new RunwareTextModel({ apiKey: KEY, log, fetch: fake.fetch, sleep: async () => undefined });
const request = (overrides: Partial<TextRequest> = {}): TextRequest => ({
  model: RUNWARE_DEFAULT_TEXT_MODEL,
  turns: [
    { role: "system", content: "You are part of the team of Test Business." },
    { role: "user", content: "hello there" },
  ],
  maxOutputTokens: 50,
  ...overrides,
});
async function collect(stream: AsyncIterable<TextPiece>) {
  const pieces: TextPiece[] = [];
  for await (const piece of stream) pieces.push(piece);
  return pieces;
}

describeTextModelContract("runware", (log) => model(fakeRunware(), log));

describe("RunwareTextModel: the call", () => {
  it("sends one streamed textInference task, asking for its cost and usage, with the key as a bearer token", async () => {
    const fake = fakeRunware();
    const pieces = await collect(model(fake).stream(request()));
    expect(fake.calls[0]).toMatchObject({ url: RUNWARE_TEXT_API_URL, headers: { authorization: `Bearer ${KEY}` } });
    expect(fake.tasks).toHaveLength(1);
    expect(fake.tasks[0]).toEqual({
      taskType: "textInference",
      taskUUID: expect.stringMatching(/^[0-9a-f-]{36}$/),
      model: RUNWARE_DEFAULT_TEXT_MODEL,
      deliveryMethod: "stream",
      messages: [{ role: "user", content: "hello there" }],
      settings: { systemPrompt: "You are part of the team of Test Business.", maxTokens: 50 },
      includeCost: true,
      includeUsage: true,
    });
    expect(pieces[0]).toEqual({ type: "start", taskId: fake.tasks[0]?.taskUUID });
  });

  it("sends pictures inside the task as data URIs, and no inputs without any", async () => {
    const fake = fakeRunware();
    const data = Buffer.from("89504e470d0a1a0a", "hex");
    await collect(model(fake).stream(request({ images: [{ mimeType: "image/png", data }, { mimeType: "image/jpeg", data }] })));
    expect(fake.tasks[0]?.inputs).toEqual({ images: [`data:image/png;base64,${data.toString("base64")}`, `data:image/jpeg;base64,${data.toString("base64")}`] });
    await collect(model(fake).stream(request({ images: [] })));
    expect(fake.tasks[1]).not.toHaveProperty("inputs");
  });

  it("asks for the system turn to be cached, and for no reasoning, only when told to", async () => {
    const fake = fakeRunware();
    await collect(model(fake).stream(request({ cache: "1h", thinking: "off" })));
    expect(fake.tasks[0]?.settings).toEqual({ systemPrompt: "You are part of the team of Test Business.", maxTokens: 50, cache: { scope: "system", ttl: "1h" }, thinkingLevel: "off" });
  });

  it("sends the same system turn for the same request, so the provider's cache can hit", async () => {
    const fake = fakeRunware();
    await collect(model(fake).stream(request({ cache: "1h" })));
    await collect(model(fake).stream(request({ cache: "1h", turns: [...request().turns, { role: "assistant", content: "Hi." }, { role: "user", content: "another question" }] })));
    expect(fake.tasks[1]?.settings.systemPrompt).toBe(fake.tasks[0]?.settings.systemPrompt);
    expect(fake.tasks[1]?.taskUUID).not.toBe(fake.tasks[0]?.taskUUID);
  });

  it("reads the cost (rounded up to a micro-dollar) and every token count from the last event", async () => {
    const usage = { promptTokens: 700, completionTokens: 38, totalTokens: 738, promptTokensDetails: { cachedTokens: 600, cacheCreationTokens: 20 }, completionTokensDetails: { reasoningTokens: 5 } };
    const fake = fakeRunware({ events: () => [{ delta: { text: "Hi" }, finishReason: null }, { delta: {}, finishReason: "stop", usage, cost: 0.0000615 }, "data: [DONE]"] });
    const pieces = await collect(model(fake).stream(request()));
    expect(pieces.at(-1)).toEqual({ type: "done", finish: "stop", usage: { inputTokens: 700, outputTokens: 38, cachedTokens: 600, cacheWriteTokens: 20, reasoningTokens: 5, costMicroUsd: 62 } });
  });

  it("reports no cost when Runware sends none, so the rates price the reply", async () => {
    const fake = fakeRunware({ events: () => [{ delta: { text: "Hi" }, finishReason: null }, { delta: {}, finishReason: "stop", usage: { promptTokens: 9, completionTokens: 1 } }, "data: [DONE]"] });
    const done = (await collect(model(fake).stream(request()))).at(-1);
    expect(done).toMatchObject({ type: "done", usage: { inputTokens: 9, outputTokens: 1, costMicroUsd: null } });
  });

  it("skips reasoning text, keepalives and other results", async () => {
    const fake = fakeRunware({
      events: () => [": ping", { delta: { reasoningContent: "thinking about it" } }, { resultIndex: 1, delta: { text: "other" }, finishReason: null }, { delta: { text: "Four" }, finishReason: null }, { delta: {}, finishReason: "tool_calls", usage: { promptTokens: 9, completionTokens: 1 }, cost: 0.00001 }, "data: [DONE]"],
    });
    const pieces = await collect(model(fake).stream(request()));
    expect(pieces.filter((p) => p.type === "text")).toEqual([{ type: "text", text: "Four" }]);
    expect(pieces.at(-1)).toMatchObject({ type: "done", finish: "unknown" });
  });

  it("reads an answer that came whole instead of streamed", async () => {
    const fake = fakeRunware({ answer: (task) => new Response(JSON.stringify({ data: [{ taskType: "textInference", taskUUID: task.taskUUID, text: "Hello.", finishReason: "stop", usage: { promptTokens: 9, completionTokens: 2 }, cost: 0.00002 }] }), { status: 200, headers: { "content-type": "application/json" } }) });
    const pieces = await collect(model(fake).stream(request()));
    expect(pieces.map((p) => p.type)).toEqual(["start", "text", "done"]);
    expect(pieces.at(-1)).toMatchObject({ usage: { costMicroUsd: 20 } });
  });
});

describe("RunwareTextModel: failures", () => {
  const refused = (status: number, code: string) => fakeRunware({ answer: () => new Response(JSON.stringify({ errors: [{ code, message: "Message from Runware." }] }), { status, headers: { "content-type": "application/json" } }) });

  it("maps what Runware refuses to our codes, keeping its code for debug, and does not retry", async () => {
    const cases: Array<[number, string, string]> = [
      [401, "invalidApiKey", ProviderErrorCode.authFailed],
      [402, "insufficientBalance", TextModelErrorCode.balanceEmpty],
      [400, "rejectedContent", TextModelErrorCode.contentRejected],
      [400, "invalidModel", ProviderErrorCode.invalidRequest],
    ];
    for (const [status, code, errorCode] of cases) {
      const fake = refused(status, code);
      const error = await collect(model(fake).stream(request())).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ProviderRejected);
      expect(error).toMatchObject({ errorCode, vendorCode: code });
      expect(fake.tasks).toHaveLength(1);
    }
  });

  it("tries again with a new task id while Runware has not taken the task", async () => {
    const fake = refused(429, "inferenceRateLimitExceeded");
    await expect(collect(model(fake).stream(request()))).rejects.toMatchObject({ errorCode: ProviderErrorCode.rateLimited });
    expect(fake.tasks).toHaveLength(3);
    expect(new Set(fake.tasks.map((task) => task.taskUUID)).size).toBe(3);
  });

  it("does not send a call that timed out again: it may be running, and billed", async () => {
    let calls = 0;
    const fetch = (async () => {
      calls += 1;
      throw Object.assign(new Error("The operation timed out"), { name: "TimeoutError" });
    }) as unknown as typeof globalThis.fetch;
    const provider = new RunwareTextModel({ apiKey: KEY, log: recordingLog(), fetch, sleep: async () => undefined });
    await expect(collect(provider.stream(request()))).rejects.toMatchObject({ errorCode: ProviderErrorCode.timeout });
    expect(calls).toBe(1);
  });

  describe("the time an answer takes", () => {
    /** An answer whose pieces come `everyMs` apart, ended by its request's signal as a real fetch's body is. */
    const slow = (everyMs: number, pieces: number) =>
      (async (_input: string | URL | Request, init?: RequestInit) => {
        const encoder = new TextEncoder();
        const event = (body: object) => encoder.encode(`data: ${JSON.stringify(body)}\n\n`);
        const body = new ReadableStream<Uint8Array>({
          async start(controller) {
            init!.signal!.addEventListener("abort", () => controller.error(init!.signal!.reason));
            for (let piece = 0; piece < pieces && !init!.signal!.aborted; piece += 1) {
              controller.enqueue(event({ delta: { text: `${String(piece)} ` } }));
              await new Promise((resolve) => setTimeout(resolve, everyMs));
            }
            if (init!.signal!.aborted) return;
            controller.enqueue(event({ finishReason: "stop", cost: 0.001 }));
            controller.close();
          },
        });
        return new Response(body, { headers: { "content-type": "text/event-stream" } });
      }) as typeof globalThis.fetch;
    const waits = (fetch: typeof globalThis.fetch, times: { connectTimeoutMs: number; idleTimeoutMs: number }) => new RunwareTextModel({ apiKey: KEY, log: recordingLog(), fetch, sleep: async () => undefined, ...times });

    it("is as long as the answer needs, once it has begun: the wait for it to begin does not cut it", async () => {
      const pieces = await collect(waits(slow(20, 6), { connectTimeoutMs: 40, idleTimeoutMs: 1_000 }).stream(request()));
      expect(pieces.filter((piece) => piece.type === "text")).toHaveLength(6);
      expect(pieces.at(-1)).toMatchObject({ type: "done", finish: "stop" });
    });

    it("ends when it falls silent, and when whoever asked stops it", async () => {
      await expect(collect(waits(slow(500, 2), { connectTimeoutMs: 1_000, idleTimeoutMs: 30 }).stream(request()))).rejects.toMatchObject({ errorCode: ProviderErrorCode.timeout });
      const stop = new AbortController();
      const read: TextPiece[] = [];
      const reading = (async () => {
        for await (const piece of waits(slow(20, 50), { connectTimeoutMs: 1_000, idleTimeoutMs: 1_000 }).stream(request({ signal: stop.signal }))) {
          read.push(piece);
          if (piece.type === "text") stop.abort(new Error("stopped"));
        }
      })();
      await expect(reading).rejects.toThrow("stopped");
      expect(read.filter((piece) => piece.type === "text")).toHaveLength(1);
    });
  });

  it("fails on an errors event in the stream, after the text so far, without sending the task again", async () => {
    const fake = fakeRunware({ events: () => [{ delta: { text: "The" }, finishReason: null }, { errors: [{ code: "timeoutProvider", message: "The provider timed out." }] }] });
    const pieces: TextPiece[] = [];
    const error = await (async () => {
      for await (const piece of model(fake).stream(request())) pieces.push(piece);
    })().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderUnavailable);
    expect(error).toMatchObject({ errorCode: TextModelErrorCode.streamBroken, vendorCode: "timeoutProvider" });
    expect(pieces.map((p) => p.type)).toEqual(["start", "text"]);
    expect(fake.tasks).toHaveLength(1);
  });

  it("an event that is not JSON is a bad response", async () => {
    const fake = fakeRunware({ events: () => ["data: {not json"] });
    await expect(collect(model(fake).stream(request()))).rejects.toMatchObject({ errorCode: ProviderErrorCode.badResponse });
  });

  it("never logs a picture", async () => {
    const log = recordingLog();
    const data = Buffer.from("a picture nobody should see in a log");
    await collect(model(fakeRunware(), log).stream(request({ images: [{ mimeType: "image/png", data }] })));
    expect(log.text()).not.toContain(data.toString("base64"));
  });

  it("never logs the key, the prompt or the reply", async () => {
    const log = recordingLog();
    await collect(model(fakeRunware(), log).stream(request({ turns: [{ role: "system", content: "Secret brief of Test Business." }, { role: "user", content: "private question" }] })));
    await collect(model(refused(401, "invalidApiKey"), log).stream(request())).catch(() => undefined);
    for (const secret of [KEY, "Secret brief", "private question", "Test reply", "Message from Runware"]) expect(log.text()).not.toContain(secret);
  });
});

describe("RunwareTextModel: models", () => {
  it("lists the live text models of the catalog by name, without sending the key", async () => {
    const fake = fakeRunware();
    expect(await model(fake).models()).toEqual([
      { model: "a:text@1", name: "A Text Model", creator: null },
      { model: RUNWARE_DEFAULT_TEXT_MODEL, name: "Claude Haiku 4.5", creator: "Anthropic" },
    ]);
    expect(fake.calls.map((call) => call.url)).toEqual([RUNWARE_CATALOG_URL]);
    expect(JSON.stringify(fake.calls)).not.toContain(KEY);
  });

  it("a catalog that is not a list is a bad response", async () => {
    await expect(model(fakeRunware({ catalog: { models: [] } })).models()).rejects.toMatchObject({ errorCode: ProviderErrorCode.badResponse });
  });
});

describe("RunwareTextModel: rates", () => {
  it("reads the published prices per million tokens and what the model accepts, without sending the key", async () => {
    const fake = fakeRunware();
    expect(await model(fake).rates(RUNWARE_DEFAULT_TEXT_MODEL)).toEqual({
      model: RUNWARE_DEFAULT_TEXT_MODEL,
      inputMicroUsdPerMTok: 1_000_000,
      outputMicroUsdPerMTok: 5_000_000,
      cachedInputMicroUsdPerMTok: 100_000,
      cacheWriteMicroUsdPerMTok: 1_250_000,
      cache: true,
      thinking: true,
      images: true,
    });
    expect(fake.calls.map((call) => call.url)).toEqual([RUNWARE_CATALOG_URL, SCHEMA_URL]);
    expect(JSON.stringify(fake.calls)).not.toContain(KEY);
  });

  it("takes the highest rate of a unit, leaves add-ons out, and reads no cache or thinking setting as none", async () => {
    const pricing = { rates: [{ amount: 5e-7, unit: "inputToken", label: "text" }, { amount: 0.000001, unit: "inputToken", label: "audio" }, { amount: 0.000003, unit: "outputToken" }, { amount: 0.014, unit: "use", addon: true }] };
    const fake = fakeRunware({ schema: schema(pricing, { maxTokens: {} }) });
    expect(await model(fake).rates(RUNWARE_DEFAULT_TEXT_MODEL)).toMatchObject({ inputMicroUsdPerMTok: 1_000_000, outputMicroUsdPerMTok: 3_000_000, cachedInputMicroUsdPerMTok: null, cacheWriteMicroUsdPerMTok: null, cache: false, thinking: false });
  });

  it("a model whose schema takes no images reads no pictures", async () => {
    expect(await model(fakeRunware({ schema: schema({}, undefined, { documents: {} }) })).rates(RUNWARE_DEFAULT_TEXT_MODEL)).toMatchObject({ images: false });
    expect(await model(fakeRunware({ schema: schema({}, undefined, null) })).rates(RUNWARE_DEFAULT_TEXT_MODEL)).toMatchObject({ images: false });
  });

  it("refuses a model that is not live, not a text model, or not priced by the token", async () => {
    const cases: Array<[Fake, string]> = [
      [{ catalog: catalog({ status: "deprecated" }) }, "not_live"],
      [{ catalog: catalog({ capabilities: ["text-to-image"] }) }, "not_text"],
      [{ schema: schema({ basis: "floor" }) }, "not_token_priced"],
    ];
    for (const [fake, vendorCode] of cases) await expect(model(fakeRunware(fake)).rates(RUNWARE_DEFAULT_TEXT_MODEL)).rejects.toMatchObject({ errorCode: TextModelErrorCode.modelMissing, vendorCode });
  });

  it("reads a schema only from Runware's own pages", async () => {
    const fake = fakeRunware({ catalog: catalog({ schema: "https://example.test/schema.json" }) });
    await expect(model(fake).rates(RUNWARE_DEFAULT_TEXT_MODEL)).rejects.toMatchObject({ errorCode: ProviderErrorCode.badResponse });
    expect(fake.calls.map((call) => call.url)).toEqual([RUNWARE_CATALOG_URL]);
  });

  it("pages that are down are unavailable, after retries", async () => {
    const fake = fakeRunware({ pageStatus: 503 });
    await expect(model(fake).rates(RUNWARE_DEFAULT_TEXT_MODEL)).rejects.toBeInstanceOf(ProviderUnavailable);
    expect(fake.calls.length).toBeGreaterThan(1);
  });
});
