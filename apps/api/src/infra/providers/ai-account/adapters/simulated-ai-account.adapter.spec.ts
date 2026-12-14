import { describeAiAccountContract } from "../../contract/ai-account.contract";
import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { createAiAccount } from "../ai-account.registry";
import { SIMULATED_BALANCE_MICRO_USD, SimulatedAiAccount } from "./simulated-ai-account.adapter";

describeAiAccountContract("simulated", (log, scenario) => {
  const account = new SimulatedAiAccount({ log, sleep: async () => undefined });
  if (scenario === "badKey") account.failWith = new ProviderRejected(ProviderErrorCode.authFailed);
  else if (scenario === "down") account.failWith = new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}503`);
  else if ("day" in scenario) account.spendByDay = { [scenario.day]: Object.entries(scenario.spendUsd).map(([model, usd]) => ({ model, costMicroUsd: Math.round(usd * 1_000_000) })) };
  else account.balanceMicroUsd = Math.round(scenario.balanceUsd * 1_000_000);
  return account;
});

describe("SimulatedAiAccount", () => {
  it("starts with a healthy balance", async () => {
    expect(await new SimulatedAiAccount({ log: recordingLog() }).balance()).toEqual({ balanceMicroUsd: SIMULATED_BALANCE_MICRO_USD });
  });
});

describe("createAiAccount", () => {
  const base = { SIMULATIONS_ENABLED: true, AI_PROVIDER_SIMULATION_ENABLED: true, AI_PROVIDER_API_KEY: "test-runware-key-0123456789" };

  it("builds the provider the setting names", () => {
    expect(createAiAccount({ ...base, AI_ACCOUNT_PROVIDER: "runware" }, recordingLog())?.name).toBe("runware");
    expect(createAiAccount({ ...base, AI_ACCOUNT_PROVIDER: "simulated" }, recordingLog())?.name).toBe("simulated");
    expect(createAiAccount({ ...base, AI_ACCOUNT_PROVIDER: "disabled" }, recordingLog())).toBeNull();
  });

  it("refuses the simulator while simulations are off, and Runware without its key", () => {
    expect(() => createAiAccount({ ...base, SIMULATIONS_ENABLED: false, AI_PROVIDER_SIMULATION_ENABLED: true, AI_ACCOUNT_PROVIDER: "simulated" }, recordingLog())).toThrow(/SIMULATIONS_ENABLED/);
    expect(() => createAiAccount({ SIMULATIONS_ENABLED: false, AI_PROVIDER_SIMULATION_ENABLED: true, AI_PROVIDER_API_KEY: undefined, AI_ACCOUNT_PROVIDER: "runware" }, recordingLog())).toThrow(/AI_PROVIDER_API_KEY/);
  });
});
