import { describeTextModelContract } from "../../contract/text-model.contract";
import { createTextModel } from "../text-model.registry";
import { SimulatedTextModel } from "./simulated-text-model.adapter";
import { recordingLog } from "../../contract/recording-log";

describeTextModelContract("simulated", (log) => new SimulatedTextModel({ log }));

describe("createTextModel", () => {
  const base = { SIMULATIONS_ENABLED: true, OLLAMA_URL: "http://localhost:11434", OLLAMA_MODEL: "test-model", AI_SIMULATOR_DELAY_MS: 0 };

  it("builds the provider the setting names: switching is a config change", () => {
    expect(createTextModel({ ...base, AI_TEXT_PROVIDER: "ollama" }, recordingLog())?.name).toBe("ollama");
    expect(createTextModel({ ...base, AI_TEXT_PROVIDER: "ollama" }, recordingLog())?.model).toBe("test-model");
    expect(createTextModel({ ...base, AI_TEXT_PROVIDER: "simulated" }, recordingLog())?.name).toBe("simulated");
    expect(createTextModel({ ...base, AI_TEXT_PROVIDER: "disabled" }, recordingLog())).toBeNull();
  });

  it("refuses to build the simulator while simulations are off", () => {
    expect(() => createTextModel({ ...base, SIMULATIONS_ENABLED: false, AI_TEXT_PROVIDER: "simulated" }, recordingLog())).toThrow(/SIMULATIONS_ENABLED/);
  });
});
