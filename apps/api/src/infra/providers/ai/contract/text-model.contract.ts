import type { ProviderLog } from "../../call-provider";
import { ProviderError, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { TextModelErrorCode, type TextModelProvider, type TextPiece, type TextRequest } from "../text-model.port";
import { recordingLog } from "../../contract/recording-log";

/**
 * Builds the adapter under test. Its backend (the simulator, or a fake vendor API) must answer by
 * repeating the last message a word per token, fail before any text for `+unavailable`, and break
 * off after the first word for `+break`, like the simulator. Its default model has published prices,
 * and the model `simulated-missing` (or any name the backend does not know) has none.
 */
export type TextModelContractSetup = (log: ProviderLog) => TextModelProvider;

const request = (provider: TextModelProvider, last: string, overrides: Partial<TextRequest> = {}): TextRequest => ({
  model: provider.defaultModel,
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
      const { text, pieces } = await collect(provider.stream(request(provider, "hello there friend")));
      expect(text).toContain("hello there friend");
      expect(pieces.filter((p) => p.type === "text").length).toBeGreaterThan(1);
      const done = pieces.at(-1);
      expect(done?.type).toBe("done");
      if (done?.type !== "done") return;
      expect(done.usage.inputTokens).toBeGreaterThan(0);
      expect(done.usage.outputTokens).toBeGreaterThan(0);
      expect(done.finish).toBe("stop");
      expect(pieces.filter((p) => p.type === "done")).toHaveLength(1);
    });

    it("names the call at the provider before any text", async () => {
      const provider = setup(recordingLog());
      const { pieces } = await collect(provider.stream(request(provider, "hello there")));
      expect(pieces[0]).toEqual({ type: "start", taskId: expect.stringMatching(/\S/) });
      expect(pieces.filter((p) => p.type === "start")).toHaveLength(1);
    });

    it("writes no more than maxOutputTokens, and says the reply was cut there", async () => {
      const provider = setup(recordingLog());
      const { pieces } = await collect(provider.stream(request(provider, "one two three four five six seven", { maxOutputTokens: 3 })));
      const done = pieces.at(-1);
      expect(done?.type === "done" && done.usage.outputTokens).toBeLessThanOrEqual(3);
      expect(done?.type === "done" && done.finish).toBe("length");
    });

    it("fails with ProviderUnavailable before any text when the provider is down", async () => {
      const provider = setup(recordingLog());
      const pieces: TextPiece[] = [];
      await expect(async () => {
        for await (const piece of provider.stream(request(provider, "+unavailable"))) pieces.push(piece);
      }).rejects.toBeInstanceOf(ProviderUnavailable);
      expect(pieces.filter((p) => p.type !== "start")).toHaveLength(0);
    });

    it("fails with a ProviderError when the stream breaks off, after the text so far", async () => {
      const provider = setup(recordingLog());
      const pieces: TextPiece[] = [];
      await expect(async () => {
        for await (const piece of provider.stream(request(provider, "+break one two three"))) pieces.push(piece);
      }).rejects.toBeInstanceOf(ProviderError);
      expect(pieces.some((p) => p.type === "text")).toBe(true);
      expect(pieces.some((p) => p.type === "done")).toBe(false);
    });

    it("stops when the signal aborts", async () => {
      const provider = setup(recordingLog());
      const controller = new AbortController();
      const pieces: TextPiece[] = [];
      await expect(async () => {
        for await (const piece of provider.stream(request(provider, "one two three four five six", { signal: controller.signal }))) {
          pieces.push(piece);
          if (piece.type === "text") controller.abort();
        }
      }).rejects.toThrow();
      expect(pieces.filter((p) => p.type === "text")).toHaveLength(1);
      expect(pieces.some((p) => p.type === "done")).toBe(false);
    });

    it("says whether its default model reads pictures, and counts one it is sent as input", async () => {
      const provider = setup(recordingLog());
      const { images } = await provider.rates(provider.defaultModel);
      expect(typeof images).toBe("boolean");
      if (!images) return;
      const inputOf = async (overrides: Partial<TextRequest>) => {
        const done = (await collect(provider.stream(request(provider, "what is in the picture", overrides)))).pieces.at(-1);
        return done?.type === "done" ? done.usage.inputTokens : Number.NaN;
      };
      // A PNG's first bytes are enough: no adapter decodes the picture.
      const picture = { mimeType: "image/png" as const, data: Buffer.from("89504e470d0a1a0a", "hex") };
      expect(await inputOf({ images: [picture] })).toBeGreaterThan(await inputOf({}));
    });

    it("names itself and its default model", () => {
      const provider = setup(recordingLog());
      expect(provider.name).not.toBe("");
      expect(provider.defaultModel).not.toBe("");
    });

    it("gives its default model's prices as whole micro-dollars per million tokens", async () => {
      const provider = setup(recordingLog());
      const rates = await provider.rates(provider.defaultModel);
      expect(rates.model).toBe(provider.defaultModel);
      for (const value of [rates.inputMicroUsdPerMTok, rates.outputMicroUsdPerMTok]) {
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThan(0);
      }
      for (const value of [rates.cachedInputMicroUsdPerMTok, rates.cacheWriteMicroUsdPerMTok]) expect(value === null || Number.isInteger(value)).toBe(true);
    });

    it("lists the models staff can choose, its default among them, each with a name", async () => {
      const provider = setup(recordingLog());
      const models = await provider.models();
      expect(models.map((option) => option.model)).toContain(provider.defaultModel);
      expect(models.map((option) => option.model)).not.toContain("simulated-missing");
      for (const option of models) {
        expect(option.name).not.toBe("");
        expect(option.creator === null || option.creator !== "").toBe(true);
      }
      expect(new Set(models.map((option) => option.model)).size).toBe(models.length);
    });

    it("refuses a model it does not offer with ProviderRejected", async () => {
      const provider = setup(recordingLog());
      await expect(provider.rates("simulated-missing")).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.rates("simulated-missing")).rejects.toMatchObject({ errorCode: TextModelErrorCode.modelMissing });
    });
  });
}
