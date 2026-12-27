import type { MediaPrice } from "@/infra/providers/media/media.port";
import { mediaAskProblem, mediaHoldOf, megapixelsOf, musicHoldOf, pictureQuality, speechHoldOf, videoResolutionFor } from "./media-cost-rules";

const price = (microUsd: number, more: Partial<MediaPrice> = {}): MediaPrice => ({ microUsd, unit: "output", extra: false, measured: false, mode: null, quality: null, maxMegapixels: null, aboveMegapixels: null, megapixels: null, after: null, label: null, ...more });
const ask = (more: Partial<Parameters<typeof mediaHoldOf>[1]> = {}) => ({ megapixels: megapixelsOf(1024, 1024), inputs: 0, quality: null, seconds: null, ...more });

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

describe("a video's sound", () => {
  it("holds a piece of music at its price: by the piece, by the second, or what measured runs cost", () => {
    expect(musicHoldOf([price(150_000)], 15)).toBe(150_000);
    expect(musicHoldOf([price(1_000, { unit: "second" })], 14.2)).toBe(15_000);
    // Billed by the time it takes: the dearest measured run.
    expect(musicHoldOf([price(2_250, { measured: true }), price(4_500, { measured: true })], 15)).toBe(4_500);
  });

  it("holds a voice for every character of its text, or every byte of it, at the dearest rate", () => {
    expect(speechHoldOf([price(15, { unit: "character" })], "x".repeat(195))).toBe(2_925);
    expect(speechHoldOf([price(100, { unit: "character", label: "HD" }), price(60, { unit: "character", label: "Turbo" })], "Hello")).toBe(500);
    // Arabic letters are two bytes each: a price by the byte counts them so.
    expect(speechHoldOf([price(20, { unit: "byte" })], "أهلا")).toBe(160);
    expect(speechHoldOf([price(20, { unit: "character" })], "أهلا")).toBe(80);
    // Never nothing.
    expect(speechHoldOf([price(0, { unit: "character" })], "Hello")).toBe(1);
    // A text is no part of a picture's hold.
    expect(mediaHoldOf([price(35_000), price(15, { unit: "character" })], ask())).toBe(35_000);
  });
});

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

  it("asks for the quality a picture's use is worth, among the model's own, and leaves the choice to a model that has none of them", () => {
    const all = ["very_low", "low", "medium", "high"];
    for (const use of ["post", "product", "product_reference", "store", "logo"] as const) expect(pictureQuality(all, use)).toBe("medium");
    expect(pictureQuality(all, "video_still")).toBe("low");
    expect(pictureQuality(["medium", "high"], "video_still")).toBe("medium");
    expect(pictureQuality(["low", "high"], "product")).toBeUndefined();
    expect(pictureQuality([], "video_still")).toBeUndefined();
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

  it("holds every second of a clip at the dearest price its resolution can reach", () => {
    const perSecond = [price(25_000, { unit: "second", quality: "480p" }), price(40_000, { unit: "second", quality: "768p" })];
    const clip = (more: Partial<Parameters<typeof mediaHoldOf>[1]> = {}) => ask({ megapixels: null, inputs: 1, seconds: 5, ...more });
    expect(mediaHoldOf(perSecond, clip({ quality: "480p" }))).toBe(125_000);
    expect(mediaHoldOf(perSecond, clip({ quality: "768p", seconds: 10 }))).toBe(400_000);
    // No resolution said: the dearest. One the prices do not name: the dearest too, so the hold is not short.
    expect(mediaHoldOf(perSecond, clip())).toBe(200_000);
    expect(mediaHoldOf(perSecond, clip({ quality: "1080p" }))).toBe(200_000);
    // One price for every resolution, and a price for the file beside the seconds.
    expect(mediaHoldOf([price(30_000, { unit: "second" })], clip({ quality: "720p" }))).toBe(150_000);
    expect(mediaHoldOf([price(10_000), price(30_000, { unit: "second" })], clip())).toBe(160_000);
    // A price a second is nothing to a picture or a 3D model.
    expect(mediaHoldOf([price(10_000), price(30_000, { unit: "second" })], ask())).toBe(10_000);
  });

  it("never holds nothing", () => {
    expect(mediaHoldOf([price(0)], ask())).toBe(1);
  });
});

describe("mediaAskProblem", () => {
  const image = { kind: "image" as const, qualities: ["low", "high"], size: { min: 256, max: 2048, step: 32 }, seconds: null, maxInputs: 2, takesPrompt: true };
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
    const model3d = { kind: "model3d" as const, qualities: [], size: null, seconds: null, maxInputs: 1, takesPrompt: false };
    expect(mediaAskProblem(model3d, { inputs: 1, prompt: false })).toBeNull();
    expect(mediaAskProblem(model3d, { inputs: 0, prompt: true })).toEqual({ field: "inputs", rule: "isNotEmpty" });
    expect(mediaAskProblem({ ...model3d, takesPrompt: true }, { inputs: 0, prompt: true })).toBeNull();
    expect(mediaAskProblem({ ...model3d, takesPrompt: true }, { inputs: 0, prompt: false })).toEqual({ field: "prompt", rule: "isNotEmpty" });
  });
  it("asks a clip for exactly one picture, words, whole seconds in the model's range and one of its resolutions", () => {
    const video = { kind: "video" as const, qualities: ["480p", "768p"], size: null, seconds: { min: 5, max: 15 }, maxInputs: 1, takesPrompt: true };
    const good = { inputs: 1, prompt: true, seconds: 5 };
    expect(mediaAskProblem(video, good)).toBeNull();
    expect(mediaAskProblem(video, { ...good, seconds: 15, resolution: "768p" })).toBeNull();
    expect(mediaAskProblem(video, { ...good, inputs: 0 })).toEqual({ field: "inputs", rule: "isNotEmpty" });
    expect(mediaAskProblem(video, { ...good, inputs: 2 })).toEqual({ field: "inputs", rule: "too_many" });
    expect(mediaAskProblem(video, { ...good, prompt: false })).toEqual({ field: "prompt", rule: "isNotEmpty" });
    expect(mediaAskProblem(video, { inputs: 1, prompt: true })).toEqual({ field: "seconds", rule: "isInt" });
    expect(mediaAskProblem(video, { ...good, seconds: 5.5 })).toEqual({ field: "seconds", rule: "isInt" });
    expect(mediaAskProblem(video, { ...good, seconds: 4 })).toEqual({ field: "seconds", rule: "min" });
    expect(mediaAskProblem(video, { ...good, seconds: 16 })).toEqual({ field: "seconds", rule: "max" });
    expect(mediaAskProblem(video, { ...good, resolution: "1080p" })).toEqual({ field: "resolution", rule: "isIn" });
  });
});

describe("videoResolutionFor", () => {
  it("takes the smallest resolution that is not below the clip's short side, else the largest", () => {
    expect(videoResolutionFor(["360p", "540p", "720p", "1080p"], 720, 1280)).toBe("720p");
    expect(videoResolutionFor(["480p", "768p"], 720, 1280)).toBe("768p");
    expect(videoResolutionFor(["768p", "480p"], 1280, 720)).toBe("768p");
    expect(videoResolutionFor(["480p", "720p"], 1080, 1080)).toBe("720p");
    expect(videoResolutionFor(["480p", "720p"], 480, 480)).toBe("480p");
  });

  it("leaves it to a model that names none, and takes the first of names it cannot read", () => {
    expect(videoResolutionFor([], 720, 1280)).toBeUndefined();
    expect(videoResolutionFor(["standard", "high"], 720, 1280)).toBe("standard");
  });
});
