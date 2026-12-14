import sharp from "sharp";
import { recordingLog } from "../../contract/recording-log";
import { ProviderUnavailable } from "../../provider-error";
import { describeMediaContract } from "../contract/media.contract";
import { createMediaModel } from "../media.registry";
import { SIMULATED_MEDIA_COST, SIMULATED_TIERED_IMAGE_MODEL, SimulatedMediaModel } from "./simulated-media.adapter";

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
