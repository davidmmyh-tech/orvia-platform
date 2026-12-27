import sharp from "sharp";
import { recordingLog } from "../../contract/recording-log";
import { ProviderUnavailable } from "../../provider-error";
import { describeMediaContract } from "../contract/media.contract";
import { createMediaModel } from "../media.registry";
import { SIMULATED_MEDIA_COST, SIMULATED_SOUND_MODELS, SIMULATED_TIERED_IMAGE_MODEL, SimulatedMediaModel } from "./simulated-media.adapter";

describeMediaContract("simulated", (log) => new SimulatedMediaModel({ log }));

describe("createMediaModel", () => {
  const base = { SIMULATIONS_ENABLED: true, AI_PROVIDER_SIMULATION_ENABLED: true, AI_PROVIDER_API_KEY: "test-runware-key-0123456789" };

  it("builds the provider the setting names: switching is a config change", () => {
    expect(createMediaModel({ ...base, AI_MEDIA_PROVIDER: "runware" }, recordingLog())?.name).toBe("runware");
    expect(createMediaModel({ ...base, AI_MEDIA_PROVIDER: "simulated" }, recordingLog())?.name).toBe("simulated");
    expect(createMediaModel({ ...base, AI_MEDIA_PROVIDER: "disabled" }, recordingLog())).toBeNull();
  });

  it("refuses to build the simulator unless both switches are on", () => {
    expect(() => createMediaModel({ ...base, SIMULATIONS_ENABLED: false, AI_MEDIA_PROVIDER: "simulated" }, recordingLog())).toThrow(/SIMULATIONS_ENABLED/);
    expect(() => createMediaModel({ ...base, AI_PROVIDER_SIMULATION_ENABLED: false, AI_MEDIA_PROVIDER: "simulated" }, recordingLog())).toThrow(/AI_PROVIDER_SIMULATION_ENABLED/);
  });

  it("refuses to build the real provider without its key", () => {
    expect(() => createMediaModel({ ...base, AI_PROVIDER_API_KEY: undefined, AI_MEDIA_PROVIDER: "runware" }, recordingLog())).toThrow(/AI_PROVIDER_API_KEY/);
  });
});

describe("SimulatedMediaModel", () => {
  const model = () => new SimulatedMediaModel({ log: recordingLog() });
  const ask = { model: "simulated-image", profile: { kind: "image" }, width: 320, height: 192, format: "png" as const };

  it("draws the size asked, the same colour for the same prompt", async () => {
    const media = model();
    const first = await media.generateImage({ ...ask, prompt: "a red cup" });
    const again = await media.generateImage({ ...ask, prompt: "a red cup" });
    const other = await media.generateImage({ ...ask, prompt: "a blue cup" });
    expect(await sharp(first.file.bytes).metadata()).toMatchObject({ width: 320, height: 192, format: "png" });
    expect(first.file.bytes.equals(again.file.bytes)).toBe(true);
    expect(first.file.bytes.equals(other.file.bytes)).toBe(false);
  });

  it("charges a set cost, more at high quality and with materials, or what a marker says", async () => {
    const media = model();
    expect((await media.generateImage({ ...ask, prompt: "a cup" })).costMicroUsd).toBe(SIMULATED_MEDIA_COST.image);
    expect((await media.generateImage({ ...ask, prompt: "a cup", quality: "high" })).costMicroUsd).toBe(SIMULATED_MEDIA_COST.imageHigh);
    expect((await media.generateImage({ ...ask, prompt: "a cup +nocost" })).costMicroUsd).toBeNull();
    expect((await media.generateImage({ ...ask, prompt: "a cup +costly" })).costMicroUsd).toBe(5_000_000);
    const three = { model: "simulated-3d", profile: { kind: "model3d" }, prompt: "a cup" };
    expect((await media.generate3d(three)).costMicroUsd).toBe(SIMULATED_MEDIA_COST.model3d);
    expect((await media.generate3d({ ...three, materials: true })).costMicroUsd).toBe(SIMULATED_MEDIA_COST.model3d + SIMULATED_MEDIA_COST.materials);
  });

  it("makes sound for a set cost, keeps what was asked, and mixes only what it made", async () => {
    const media = model();
    const clip = { model: "simulated-video", profile: { kind: "video" }, prompt: "it turns", input: { bytes: Buffer.from("x"), mimeType: "image/png" as const }, seconds: 5 };
    const silent = await media.joinVideos({ refs: [(await media.generateVideo(clip)).ref!, (await media.generateVideo(clip)).ref!], width: 720, height: 1280 });
    const bed = await media.generateMusic({ model: SIMULATED_SOUND_MODELS.music, profile: { kind: "music" }, prompt: "calm", seconds: 10 });
    const voice = await media.generateSpeech({ model: SIMULATED_SOUND_MODELS.speech, profile: { kind: "speech" }, text: "Ten letters", language: "ar", voice: "nour" });
    expect(bed.costMicroUsd).toBe(SIMULATED_MEDIA_COST.music);
    expect(voice.costMicroUsd).toBe(SIMULATED_MEDIA_COST.speechCharacter * 11);
    expect(media.requests.slice(-2)).toEqual([
      { kind: "music", model: SIMULATED_SOUND_MODELS.music, prompt: "calm", inputs: 0, seconds: 10 },
      { kind: "speech", model: SIMULATED_SOUND_MODELS.speech, prompt: null, inputs: 0, text: "Ten letters", language: "ar", voice: "nour" },
    ]);

    const mixed = await media.mixVideo({ video: { ref: silent.ref! }, music: bed.ref, voice: voice.ref, seconds: 10 });
    expect(mixed.costMicroUsd).toBe(SIMULATED_MEDIA_COST.mix);
    expect(mixed.file.bytes.toString("utf8")).toContain("mixed music+voice 10s");
    await media.mixVideo({ video: { bytes: silent.file.bytes }, music: bed.ref, voice: null, seconds: 10 });
    expect(media.mixes).toEqual([{ video: "ref", music: true, voice: true, seconds: 10 }, { video: "bytes", music: true, voice: false, seconds: 10 }]);

    // A voice speaks only the languages it is offered for; a clip is not a joined video.
    await expect(media.generateSpeech({ model: SIMULATED_SOUND_MODELS.speech, profile: { kind: "speech" }, text: "Hello", language: "en", voice: "nour" })).rejects.toMatchObject({ vendorCode: "language" });
    await expect(media.mixVideo({ video: { ref: voice.ref! }, music: bed.ref, voice: null, seconds: 10 })).rejects.toMatchObject({ vendorCode: "refs" });
    media.mixFailWith = new ProviderUnavailable("unreachable");
    await expect(media.mixVideo({ video: { ref: silent.ref! }, music: bed.ref, voice: null, seconds: 10 })).rejects.toBeInstanceOf(ProviderUnavailable);
  });

  it("keeps what was asked for tests to read, without the pictures", async () => {
    const media = model();
    await media.generateImage({ ...ask, prompt: "a cup", inputs: [{ bytes: Buffer.from("x"), mimeType: "image/png" }] });
    expect(media.requests).toEqual([{ kind: "image", model: "simulated-image", prompt: "a cup", width: 320, height: 192, format: "png", quality: undefined, inputs: 1 }]);
  });

  it("fails every call, and the facts, when a test says so", async () => {
    const media = model();
    media.failWith = new ProviderUnavailable("provider_unreachable");
    await expect(media.generate3d({ model: "simulated-3d", profile: { kind: "model3d" }, inputs: [{ bytes: Buffer.from("x"), mimeType: "image/png" }] })).rejects.toBe(media.failWith);
    media.factsFailWith = new ProviderUnavailable("provider_status_503");
    await expect(media.facts("simulated-image")).rejects.toBe(media.factsFailWith);
    await expect(media.models("image")).rejects.toBe(media.factsFailWith);
  });

  it("has a model priced by quality and size, and lets a test change a model's facts", async () => {
    const media = model();
    const tiered = await media.facts(SIMULATED_TIERED_IMAGE_MODEL);
    expect(tiered.qualities).toEqual(["low", "high"]);
    expect(tiered.prices.filter((price) => price.unit === "output")).toHaveLength(4);
    expect(tiered.prices.find((price) => price.unit === "input")).toMatchObject({ extra: true, after: 1 });
    media.factsNow.set("simulated-image", { ...tiered, qualities: [] });
    expect((await media.facts("simulated-image")).prices).toHaveLength(5);
  });
});

describe("SimulatedMediaModel: a video", () => {
  const model = () => new SimulatedMediaModel({ log: recordingLog() });
  const clip = { model: "simulated-video", profile: { kind: "video" }, prompt: "the cup turns", input: { bytes: Buffer.from("x"), mimeType: "image/png" as const }, seconds: 5 };

  it("charges a clip by the second, less at its low resolution, and a set cost for a join", async () => {
    const media = model();
    const [first, second] = [await media.generateVideo(clip), await media.generateVideo({ ...clip, resolution: "480p", seconds: 6 })];
    expect(first.costMicroUsd).toBe(SIMULATED_MEDIA_COST.videoSecond * 5);
    expect(second.costMicroUsd).toBe(SIMULATED_MEDIA_COST.videoSecondLow * 6);
    expect((await media.generateVideo({ ...clip, prompt: "the cup turns +nocost" })).costMicroUsd).toBeNull();
    expect(first.ref).toMatch(/^simulated-clip:/);
    expect((await media.joinVideos({ refs: [first.ref!, second.ref!], width: 720, height: 1280 })).costMicroUsd).toBe(SIMULATED_MEDIA_COST.join);
  });

  it("keeps what was asked for tests to read: each clip, and each join", async () => {
    const media = model();
    const made = await media.generateVideo({ ...clip, resolution: "720p" });
    await media.joinVideos({ refs: [made.ref!, made.ref!], width: 1080, height: 1080 });
    expect(media.requests).toEqual([{ kind: "video", model: "simulated-video", prompt: "the cup turns", inputs: 1, seconds: 5, resolution: "720p" }]);
    expect(media.joins).toEqual([{ refs: [made.ref, made.ref], width: 1080, height: 1080, overlay: null, ending: null, scrub: false }]);
  });

  it("joins only the clips this simulator made, and fails a join when a test says so", async () => {
    const [media, other] = [model(), model()];
    const mine = await media.generateVideo(clip);
    const theirs = await other.generateVideo(clip);
    await expect(media.joinVideos({ refs: [mine.ref!, theirs.ref!], width: 720, height: 1280 })).rejects.toMatchObject({ errorCode: "provider_invalid_request" });
    media.joinFailWith = new ProviderUnavailable("media_generation_failed", { retryable: false });
    await expect(media.joinVideos({ refs: [mine.ref!, mine.ref!], width: 720, height: 1280 })).rejects.toBe(media.joinFailWith);
  });

  it("has a video model with two resolutions, the cheaper first, and clips of 5 to 15 seconds", async () => {
    const facts = await model().facts("simulated-video");
    expect(facts).toMatchObject({ kind: "video", qualities: ["480p", "720p"], seconds: { min: 5, max: 15 }, maxInputs: 1 });
    expect(facts.prices.map((price) => [price.unit, price.quality, price.microUsd])).toEqual([["second", "480p", SIMULATED_MEDIA_COST.videoSecondLow], ["second", "720p", SIMULATED_MEDIA_COST.videoSecond]]);
  });
});
