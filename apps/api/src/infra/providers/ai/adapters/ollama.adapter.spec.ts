import { describeTextModelContract } from "../../contract/text-model.contract";
import { recordingLog } from "../../contract/recording-log";
import { ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { TextModelErrorCode } from "../text-model.port";
import { OllamaTextModel } from "./ollama.adapter";

const MODEL = "test-model";

interface ChatBody {
  model: string;
  messages: Array<{ role: string; content: string }>;
  stream: boolean;
  think: boolean;
  options: { num_predict: number };
}

/**
 * An in-memory stand-in for Ollama's streamed /api/chat: knows one model, repeats the last message
 * a word per line up to num_predict, is down (503) for `+unavailable`, and closes the stream after
 * the first word, without `done`, for `+break`.
 */
function fakeOllama() {
  const bodies: ChatBody[] = [];
  const fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as ChatBody;
    bodies.push(body);
    if (body.model !== MODEL) return new Response(JSON.stringify({ error: `model "${body.model}" not found` }), { status: 404 });
    const last = body.messages.at(-1)?.content ?? "";
    if (last.includes("+unavailable")) return new Response("down", { status: 503 });
    const words = `Test reply: ${last}`.split(/\s+/).slice(0, body.options.num_predict);
    const signal = init?.signal;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const encode = (line: object) => new TextEncoder().encode(`${JSON.stringify(line)}\n`);
        for (const [index, word] of words.entries()) {
          if (signal?.aborted) return controller.error(signal.reason);
          controller.enqueue(encode({ model: MODEL, message: { role: "assistant", content: index === 0 ? word : ` ${word}` }, done: false }));
          await new Promise((resolve) => setTimeout(resolve, 1));
          if (last.includes("+break")) return controller.close();
        }
        controller.enqueue(encode({ model: MODEL, message: { role: "assistant", content: "" }, done: true, prompt_eval_count: 12, eval_count: words.length }));
        controller.close();
      },
    });
    return new Response(stream, { status: 200, headers: { "content-type": "application/x-ndjson" } });
  }) as typeof globalThis.fetch;
  return { fetch, bodies };
}

describeTextModelContract("ollama", (log) => new OllamaTextModel({ log, url: "http://ollama.test", model: MODEL, fetch: fakeOllama().fetch }));

describe("OllamaTextModel", () => {
  it("asks for a streamed reply without thinking, capped at maxOutputTokens", async () => {
    const fake = fakeOllama();
    const provider = new OllamaTextModel({ log: recordingLog(), url: "http://ollama.test/", model: MODEL, fetch: fake.fetch });
    for await (const _piece of provider.stream({ turns: [{ role: "user", content: "hi" }], maxOutputTokens: 7 })) void _piece;
    expect(fake.bodies[0]).toMatchObject({ model: MODEL, stream: true, think: false, options: { num_predict: 7 } });
  });

  it("refuses a model that is not installed, without retrying", async () => {
    const fake = fakeOllama();
    const provider = new OllamaTextModel({ log: recordingLog(), url: "http://ollama.test", model: "missing-model", fetch: fake.fetch });
    const run = async () => {
      for await (const _piece of provider.stream({ turns: [{ role: "user", content: "hi" }], maxOutputTokens: 5 })) void _piece;
    };
    await expect(run()).rejects.toMatchObject({ errorCode: TextModelErrorCode.modelMissing });
    await expect(run()).rejects.toBeInstanceOf(ProviderRejected);
    expect(fake.bodies).toHaveLength(2);
  });

  it("retries the start once while Ollama is down", async () => {
    const fake = fakeOllama();
    const provider = new OllamaTextModel({ log: recordingLog(), url: "http://ollama.test", model: MODEL, fetch: fake.fetch });
    const run = async () => {
      for await (const _piece of provider.stream({ turns: [{ role: "user", content: "+unavailable" }], maxOutputTokens: 5 })) void _piece;
    };
    await expect(run()).rejects.toBeInstanceOf(ProviderUnavailable);
    expect(fake.bodies).toHaveLength(2);
  });
});
