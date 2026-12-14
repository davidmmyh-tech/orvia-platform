import type { Env } from "../../../config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { RunwareAccount } from "./adapters/runware-account.adapter";
import { SimulatedAiAccount } from "./adapters/simulated-ai-account.adapter";
import type { AiAccountSlot } from "./ai-account.port";

export type AiAccountConfig = Pick<Env, "SIMULATIONS_ENABLED" | "AI_PROVIDER_SIMULATION_ENABLED" | "AI_ACCOUNT_PROVIDER" | "AI_PROVIDER_API_KEY"> & { SIMULATIONS_DELAY_MS?: number };

/** Builds the account reader `AI_ACCOUNT_PROVIDER` names. */
export function createAiAccount(config: AiAccountConfig, log: ProviderLog): AiAccountSlot {
  switch (config.AI_ACCOUNT_PROVIDER) {
    case "disabled":
      return null;
    case "runware":
      if (!config.AI_PROVIDER_API_KEY) throw new Error("AI_ACCOUNT_PROVIDER=runware needs AI_PROVIDER_API_KEY");
      return new RunwareAccount({ log, apiKey: config.AI_PROVIDER_API_KEY });
    case "simulated":
      assertSimulationsEnabled(config, "AI_PROVIDER_SIMULATION_ENABLED", "AI account");
      return new SimulatedAiAccount({ log, callDelayMs: config.SIMULATIONS_DELAY_MS });
  }
}
