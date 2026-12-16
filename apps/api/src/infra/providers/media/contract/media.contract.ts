import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderError, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { type ImageRequest, looksLike, MediaErrorCode, type MediaProvider, type Model3dRequest } from "../media.port";

/**
 * Builds the adapter under test. Its backend (the simulator, or a fake vendor API) must make a file
 * for any prompt, and follow the simulator's markers in the prompt: `+unavailable` fails before the
 * task is taken, `+refused` is refused for its content, `+nofunds` for an empty balance, `+failed`
 * is a task taken that could not finish. Its default models have published prices, and the model
 * `simulated-missing` (or any name the backend does not know) has none.
 */
export type MediaContractSetup = (log: ProviderLog) => MediaProvider;

const PROMPT = "a quiet test picture, nobody in it";

async function image(provider: MediaProvider, overrides: Partial<ImageRequest> = {}): Promise<ImageRequest> {
  const model = provider.defaultModels.image;
  const facts = await provider.facts(model);
  return { model, profile: facts.profile, prompt: PROMPT, width: 256, height: 256, format: "png", ...overrides };
}
async function model3d(provider: MediaProvider, overrides: Partial<Model3dRequest> = {}): Promise<Model3dRequest> {
  const model = provider.defaultModels.model3d;
  const facts = await provider.facts(model);
  // A 1×1 PNG: the smallest picture of the object.
  const photo = { bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"), mimeType: "image/png" as const };
  return { model, profile: facts.profile, ...(facts.takesPrompt ? { prompt: PROMPT } : {}), ...(facts.maxInputs > 0 ? { inputs: [photo] } : {}), ...overrides };
}

/** One suite every media adapter passes (plans/04, "Every adapter passes the same contract tests"). */
export function describeMediaContract(name: string, setup: MediaContractSetup): void {
  describe(`${name}: media contract`, () => {
    it("makes one picture in the format asked, with its id at the provider and its cost", async () => {
      const provider = setup(recordingLog());
      for (const format of ["png", "jpeg", "webp"] as const) {
        const result = await provider.generateImage(await image(provider, { format }));
        expect(looksLike(result.file.bytes, format)).toBe(true);
        expect(result.file.mimeType).toBe(`image/${format}`);
        expect(result.file.extension).toBe(format === "jpeg" ? "jpg" : format);
        expect(result.taskId).toMatch(/\S/);
        expect(result.costMicroUsd === null || (Number.isInteger(result.costMicroUsd) && result.costMicroUsd >= 0)).toBe(true);
      }
    });

    it("makes one 3D model, as a GLB file", async () => {
      const provider = setup(recordingLog());
      const result = await provider.generate3d(await model3d(provider));
      expect(looksLike(result.file.bytes, "glb")).toBe(true);
      expect(result.file).toMatchObject({ mimeType: "model/gltf-binary", extension: "glb" });
      expect(result.taskId).toMatch(/\S/);
    });

    it("makes a preview and a full 3D model, with a seed, from the same request", async () => {
      const provider = setup(recordingLog());
      const request = await model3d(provider);
      for (const detail of ["preview", "full"] as const) {
        const result = await provider.generate3d({ ...request, detail, seed: 7 });
        expect(looksLike(result.file.bytes, "glb")).toBe(true);
      }
    });

    it("gives each call its own id", async () => {
      const provider = setup(recordingLog());
      const request = await image(provider);
      const [first, second] = [await provider.generateImage(request), await provider.generateImage(request)];
      expect(first.taskId).not.toBe(second.taskId);
    });

    it("fails with ProviderUnavailable when the provider is down", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +unavailable` }))).rejects.toBeInstanceOf(ProviderUnavailable);
    });

    it("fails with ProviderRejected when the content is refused, or the balance is empty", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +refused` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.contentRejected });
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +refused` }))).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +nofunds` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.balanceEmpty });
    });

    it("fails with a ProviderError, and no file, when a task that was taken cannot finish", async () => {
      const provider = setup(recordingLog());
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +failed` }))).rejects.toMatchObject({ errorCode: MediaErrorCode.generationFailed });
      await expect(provider.generateImage(await image(provider, { prompt: `${PROMPT} +failed` }))).rejects.toBeInstanceOf(ProviderError);
    });

    it("stops waiting when the signal aborts", async () => {
      const provider = setup(recordingLog());
      const controller = new AbortController();
      controller.abort();
      await expect(provider.generateImage(await image(provider, { signal: controller.signal }))).rejects.toThrow();
    });

    it("never logs the prompt", async () => {
      const log = recordingLog();
      const provider = setup(log);
      await provider.generateImage(await image(provider));
      await provider.generateImage(await image(provider, { prompt: `${PROMPT} +refused` })).catch(() => undefined);
      expect(log.text()).not.toContain("quiet test picture");
      expect(log.lines.length).toBeGreaterThan(0);
    });

    it("names itself and a default model of each kind", () => {
      const provider = setup(recordingLog());
      expect(provider.name).not.toBe("");
      expect(provider.defaultModels.image).not.toBe("");
      expect(provider.defaultModels.model3d).not.toBe("");
    });

    it("gives its default models' prices as whole micro-dollars, with a price for the file itself", async () => {
      const provider = setup(recordingLog());
      for (const kind of ["image", "model3d"] as const) {
        const facts = await provider.facts(provider.defaultModels[kind]);
        expect(facts).toMatchObject({ model: provider.defaultModels[kind], kind });
        expect(facts.prices.some((price) => price.unit === "output" && !price.extra)).toBe(true);
        for (const price of facts.prices) {
          expect(Number.isInteger(price.microUsd)).toBe(true);
          expect(price.microUsd).toBeGreaterThanOrEqual(0);
        }
        expect(Number.isInteger(facts.maxInputs)).toBe(true);
        // What comes back from a database row: plain data only.
        expect(JSON.parse(JSON.stringify(facts.profile))).toEqual(facts.profile);
      }
    });

    it("lists the models of each kind staff can choose, its default among them", async () => {
      const provider = setup(recordingLog());
      for (const kind of ["image", "model3d"] as const) {
        const models = await provider.models(kind);
        expect(models.map((option) => option.model)).toContain(provider.defaultModels[kind]);
        expect(models.map((option) => option.model)).not.toContain("simulated-missing");
        for (const option of models) {
          expect(option.kind).toBe(kind);
          expect(option.name).not.toBe("");
        }
        expect(new Set(models.map((option) => option.model)).size).toBe(models.length);
      }
    });

    it("refuses a model it does not offer with ProviderRejected", async () => {
      const provider = setup(recordingLog());
      await expect(provider.facts("simulated-missing")).rejects.toBeInstanceOf(ProviderRejected);
      await expect(provider.facts("simulated-missing")).rejects.toMatchObject({ errorCode: MediaErrorCode.modelMissing });
    });
  });
}
