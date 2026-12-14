import type { Env } from "../../../config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { RunwareAccount } from "./adapters/runware-account.adapter";
import { SimulatedAiAccount } from "./adapters/simulated-ai-account.adapter";
import type { AiAccountSlot } from "./ai-account.port";

export type AiAccountConfig = Pick<Env, "SIMULATIONS_ENABLED" | "AI_ACCOUNT_PROVIDER" | "RUNWARE_API_KEY">;

/** Builds the account reader `AI_ACCOUNT_PROVIDER` names. */
export function createAiAccount(config: AiAccountConfig, log: ProviderLog): AiAccountSlot {
  switch (config.AI_ACCOUNT_PROVIDER) {
    case "disabled":
      return null;
    case "runware":
      if (!config.RUNWARE_API_KEY) throw new Error("AI_ACCOUNT_PROVIDER=runware needs RUNWARE_API_KEY");
      return new RunwareAccount({ log, apiKey: config.RUNWARE_API_KEY });
    case "simulated":
      assertSimulationsEnabled(config.SIMULATIONS_ENABLED, "AI account");
      return new SimulatedAiAccount({ log });
  }
}
