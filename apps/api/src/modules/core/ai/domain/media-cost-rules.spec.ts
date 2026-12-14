import type { MediaPrice } from "@/infra/providers/media/media.port";
import { expectedBytes, mediaAskProblem, mediaHoldOf, megapixelsOf } from "./media-cost-rules";

const price = (microUsd: number, more: Partial<MediaPrice> = {}): MediaPrice => ({ microUsd, unit: "output", extra: false, measured: false, mode: null, quality: null, maxMegapixels: null, aboveMegapixels: null, megapixels: null, after: null, label: null, ...more });
const ask = (more: Partial<Parameters<typeof mediaHoldOf>[1]> = {}) => ({ megapixels: megapixelsOf(1024, 1024), inputs: 0, quality: null, ...more });

/** A model priced by text or pictures, quality and size, as its provider publishes it. */
const tiers = [
  price(8_000, { mode: "text", quality: "very_low", maxMegapixels: 4.19 }),
  price(30_000, { mode: "text", quality: "low", maxMegapixels: 4.19 }),
  price(60_000, { mode: "text", quality: "low", aboveMegapixels: 4.19 }),
  price(100_000, { mode: "text", quality: "high", maxMegapixels: 4.19 }),
  price(200_000, { mode: "text", quality: "high", aboveMegapixels: 4.19 }),
  price(220_000, { mode: "image", quality: "high", maxMegapixels: 4.19 }),
  price(600_000, { mode: "image", quality: "high", aboveMegapixels: 4.19 }),
];

describe("mediaHoldOf", () => {
  it("holds the one price of a model that has one", () => {
    expect(mediaHoldOf([price(35_000)], ask())).toBe(35_000);
    expect(mediaHoldOf([price(35_000)], ask({ megapixels: 16, inputs: 3, quality: "high" }))).toBe(35_000);
  });

  it("holds the dearest price the request can reach: its quality, its size, with or without pictures", () => {
    expect(mediaHoldOf(tiers, ask({ quality: "low" }))).toBe(30_000);
    expect(mediaHoldOf(tiers, ask({ quality: "low", megapixels: megapixelsOf(4096, 4096) }))).toBe(60_000);
    expect(mediaHoldOf(tiers, ask({ quality: "high", inputs: 1 }))).toBe(220_000);
    // The edge of a tier belongs to the lower one.
    expect(mediaHoldOf(tiers, ask({ quality: "low", megapixels: 4.19 }))).toBe(30_000);
  });

  it("assumes the dearest quality when none is asked for", () => {
    expect(mediaHoldOf(tiers, ask())).toBe(100_000);
    expect(mediaHoldOf(tiers, ask({ inputs: 2, megapixels: 8 }))).toBe(600_000);
  });

  it("holds the dearest listed price when no tier fits the request", () => {
    expect(mediaHoldOf(tiers, ask({ quality: "very_low", megapixels: 8 }))).toBe(600_000);
  });

  it("adds every extra, each megapixel, and each picture that is charged for", () => {
    const model3d = [price(225_000, { label: "Geometry" }), price(375_000, { label: "Normal" }), price(150_000, { extra: true }), price(150_000, { extra: true })];
    expect(mediaHoldOf(model3d, ask({ megapixels: null, inputs: 1 }))).toBe(675_000);

    const byArea = [price(10_000), price(20_000, { unit: "megapixel" }), price(30_000, { unit: "megapixel", after: 1 })];
    expect(mediaHoldOf(byArea, ask({ megapixels: 2.5 }))).toBe(10_000 + 30_000 * 3);

    const perPicture = [price(40_000), price(5_000, { unit: "input", extra: true, after: 1 })];
    expect(mediaHoldOf(perPicture, ask({ inputs: 0 }))).toBe(40_000);
    expect(mediaHoldOf(perPicture, ask({ inputs: 1 }))).toBe(40_000);
    expect(mediaHoldOf(perPicture, ask({ inputs: 4 }))).toBe(55_000);
  });

  it("reads a model billed by the time it takes from its measured runs", () => {
    const runs = [price(1_200, { measured: true, megapixels: 0.262144 }), price(2_400, { measured: true, megapixels: 1.048576 }), price(13_200, { measured: true, megapixels: 4.194304 })];
    expect(mediaHoldOf(runs, ask({ megapixels: megapixelsOf(512, 512) }))).toBe(1_200);
    expect(mediaHoldOf(runs, ask({ megapixels: megapixelsOf(768, 768) }))).toBe(2_400);
    expect(mediaHoldOf(runs, ask())).toBe(2_400);
    // Larger than anything measured: scaled up by the pixels.
    expect(mediaHoldOf(runs, ask({ megapixels: 8.388608 }))).toBe(26_400);
    // Runs with no size, as for a 3D model: the dearest.
    expect(mediaHoldOf([price(19_300, { measured: true }), price(59_500, { measured: true })], ask({ megapixels: null, inputs: 1 }))).toBe(59_500);
  });

  it("never holds nothing", () => {
    expect(mediaHoldOf([price(0)], ask())).toBe(1);
  });
});

describe("mediaAskProblem", () => {
  const image = { kind: "image" as const, qualities: ["low", "high"], size: { min: 256, max: 2048, step: 32 }, maxInputs: 2, takesPrompt: true };
  const good = { width: 1024, height: 1024, inputs: 0, prompt: true };

  it("takes a request the model can make", () => {
    expect(mediaAskProblem(image, good)).toBeNull();
    expect(mediaAskProblem(image, { ...good, quality: "low", inputs: 2 })).toBeNull();
    expect(mediaAskProblem({ ...image, size: null }, { ...good, width: 5000 })).toBeNull();
  });

  it("names the field a picture request gets wrong", () => {
    expect(mediaAskProblem(image, { ...good, prompt: false })).toEqual({ field: "prompt", rule: "isNotEmpty" });
    expect(mediaAskProblem(image, { ...good, quality: "ultra" })).toEqual({ field: "quality", rule: "isIn" });
    expect(mediaAskProblem(image, { ...good, width: 128 })).toEqual({ field: "width", rule: "min" });
    expect(mediaAskProblem(image, { ...good, height: 4096 })).toEqual({ field: "height", rule: "max" });
    expect(mediaAskProblem(image, { ...good, width: 1000 })).toEqual({ field: "width", rule: "step" });
    expect(mediaAskProblem(image, { ...good, inputs: 3 })).toEqual({ field: "inputs", rule: "too_many" });
    expect(mediaAskProblem({ ...image, maxInputs: 0 }, { ...good, inputs: 1 })).toEqual({ field: "inputs", rule: "not_taken" });
  });

  it("asks a 3D model for a photo, or for words when it takes them", () => {
    const model3d = { kind: "model3d" as const, qualities: [], size: null, maxInputs: 1, takesPrompt: false };
    expect(mediaAskProblem(model3d, { inputs: 1, prompt: false })).toBeNull();
    expect(mediaAskProblem(model3d, { inputs: 0, prompt: true })).toEqual({ field: "inputs", rule: "isNotEmpty" });
    expect(mediaAskProblem({ ...model3d, takesPrompt: true }, { inputs: 0, prompt: true })).toBeNull();
    expect(mediaAskProblem({ ...model3d, takesPrompt: true }, { inputs: 0, prompt: false })).toEqual({ field: "prompt", rule: "isNotEmpty" });
  });
});

describe("expectedBytes", () => {
  it("expects two bytes a pixel for a picture and 30 MB for a 3D model", () => {
    expect(expectedBytes(megapixelsOf(1000, 1000))).toBe(2_100_000);
    expect(expectedBytes(null)).toBe(30 * 1024 * 1024);
  });
});
