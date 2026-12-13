import type { ProviderLog } from "../call-provider";
import { ProviderError, ProviderUnavailable } from "../provider-error";
import type { TextModelProvider, TextPiece, TextRequest } from "../ai/text-model.port";
import { recordingLog } from "./recording-log";

/**
 * Builds the adapter under test. Its backend (the simulator, or a fake vendor API) must answer by
 * repeating the last message a word per token, fail before any text for `+unavailable`, and break
 * off after the first word for `+break`, like the simulator.
 */
export type TextModelContractSetup = (log: ProviderLog) => TextModelProvider;

const request = (last: string, overrides: Partial<TextRequest> = {}): TextRequest => ({
  turns: [
    { role: "system", content: "You are a test assistant." },
    { role: "user", content: last },
  ],
  maxOutputTokens: 50,
  ...overrides,
});

async function collect(stream: AsyncIterable<TextPiece>): Promise<{ text: string; pieces: TextPiece[] }> {
  const pieces: TextPiece[] = [];
  for await (const piece of stream) pieces.push(piece);
  return { text: pieces.map((p) => (p.type === "text" ? p.text : "")).join(""), pieces };
}

/** One suite every text-model adapter passes (plans/04, "Every adapter passes the same contract tests"). */
export function describeTextModelContract(name: string, setup: TextModelContractSetup): void {
  describe(`${name}: text model contract`, () => {
    it("streams the reply in pieces, then one done with the token counts", async () => {
      const provider = setup(recordingLog());
      const { text, pieces } = await collect(provider.stream(request("hello there friend")));
      expect(text).toContain("hello there friend");
      expect(pieces.filter((p) => p.type === "text").length).toBeGreaterThan(1);
      const done = pieces.at(-1);
      expect(done?.type).toBe("done");
      if (done?.type !== "done") return;
      expect(done.usage.inputTokens).toBeGreaterThan(0);
      expect(done.usage.outputTokens).toBeGreaterThan(0);
      expect(pieces.filter((p) => p.type === "done")).toHaveLength(1);
    });

    it("writes no more than maxOutputTokens", async () => {
      const provider = setup(recordingLog());
      const { pieces } = await collect(provider.stream(request("one two three four five six seven", { maxOutputTokens: 3 })));
      const done = pieces.at(-1);
      expect(done?.type === "done" && done.usage.outputTokens).toBeLessThanOrEqual(3);
    });

    it("fails with ProviderUnavailable before any text when the provider is down", async () => {
      const provider = setup(recordingLog());
      const pieces: TextPiece[] = [];
      await expect(async () => {
        for await (const piece of provider.stream(request("+unavailable"))) pieces.push(piece);
      }).rejects.toBeInstanceOf(ProviderUnavailable);
      expect(pieces).toHaveLength(0);
    });

    it("fails with a ProviderError when the stream breaks off, after the text so far", async () => {
      const provider = setup(recordingLog());
      const pieces: TextPiece[] = [];
      await expect(async () => {
        for await (const piece of provider.stream(request("+break one two three"))) pieces.push(piece);
      }).rejects.toBeInstanceOf(ProviderError);
      expect(pieces.some((p) => p.type === "text")).toBe(true);
      expect(pieces.some((p) => p.type === "done")).toBe(false);
    });

    it("stops when the signal aborts", async () => {
      const provider = setup(recordingLog());
      const controller = new AbortController();
      const pieces: TextPiece[] = [];
      await expect(async () => {
        for await (const piece of provider.stream(request("one two three four five six", { signal: controller.signal }))) {
          pieces.push(piece);
          controller.abort();
        }
      }).rejects.toThrow();
      expect(pieces.filter((p) => p.type === "text")).toHaveLength(1);
    });

    it("names itself and its model", () => {
      const provider = setup(recordingLog());
      expect(provider.name).not.toBe("");
      expect(provider.model).not.toBe("");
    });
  });
}
