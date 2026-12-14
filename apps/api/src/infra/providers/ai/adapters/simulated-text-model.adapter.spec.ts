import { describeTextModelContract } from "../../contract/text-model.contract";
import { recordingLog } from "../../contract/recording-log";
import type { TextPiece } from "../text-model.port";
import { createTextModel } from "../text-model.registry";
import { SimulatedTextModel } from "./simulated-text-model.adapter";

describeTextModelContract("simulated", (log) => new SimulatedTextModel({ log }));

describe("createTextModel", () => {
  const base = { SIMULATIONS_ENABLED: true, AI_PROVIDER_SIMULATION_ENABLED: true, AI_PROVIDER_API_KEY: "test-runware-key-0123456789", AI_SIMULATOR_DELAY_MS: 0 };

  it("builds the provider the setting names: switching is a config change", () => {
    expect(createTextModel({ ...base, AI_TEXT_PROVIDER: "runware" }, recordingLog())?.name).toBe("runware");
    expect(createTextModel({ ...base, AI_TEXT_PROVIDER: "simulated" }, recordingLog())?.name).toBe("simulated");
    expect(createTextModel({ ...base, AI_TEXT_PROVIDER: "disabled" }, recordingLog())).toBeNull();
  });

  it("refuses to build the simulator while simulations are off", () => {
    expect(() => createTextModel({ ...base, SIMULATIONS_ENABLED: false, AI_PROVIDER_SIMULATION_ENABLED: true, AI_TEXT_PROVIDER: "simulated" }, recordingLog())).toThrow(/SIMULATIONS_ENABLED/);
  });

  it("refuses to build Runware without its key", () => {
    expect(() => createTextModel({ ...base, AI_PROVIDER_API_KEY: undefined, AI_TEXT_PROVIDER: "runware" }, recordingLog())).toThrow(/AI_PROVIDER_API_KEY/);
  });
});

describe("SimulatedTextModel", () => {
  const done = async (last: string) => {
    const model = new SimulatedTextModel({ log: recordingLog() });
    const pieces: TextPiece[] = [];
    for await (const piece of model.stream({ model: model.defaultModel, turns: [{ role: "system", content: "You are a test." }, { role: "user", content: last }], maxOutputTokens: 50 })) pieces.push(piece);
    const end = pieces.at(-1);
    if (end?.type !== "done") throw new Error("no done piece");
    return end.usage;
  };

  it("reports no cost unless asked, so the model's rates price the reply", async () => {
    expect((await done("hello")).costMicroUsd).toBeNull();
    const costed = await done("hello +costed");
    expect(costed.costMicroUsd).toBe((costed.inputTokens + costed.outputTokens) * 2);
    expect((await done("hello +costly")).costMicroUsd).toBe(5_000_000);
  });

  it("reports the system turn as read from the cache when asked", async () => {
    expect((await done("hello")).cachedTokens).toBe(0);
    expect((await done("hello +cached")).cachedTokens).toBe(4);
  });
});
