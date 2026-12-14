import type { Env } from "../../../config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { RunwareTextModel } from "./adapters/runware-text.adapter";
import { SimulatedTextModel } from "./adapters/simulated-text-model.adapter";
import type { TextModelSlot } from "./text-model.port";

export type TextModelConfig = Pick<Env, "SIMULATIONS_ENABLED" | "AI_PROVIDER_SIMULATION_ENABLED" | "AI_TEXT_PROVIDER" | "AI_PROVIDER_API_KEY" | "AI_SIMULATOR_DELAY_MS"> & { SIMULATIONS_DELAY_MS?: number };

/**
 * Builds the text model `AI_TEXT_PROVIDER` names. To add a provider: an adapter that passes the
 * text-model contract tests, its name in TEXT_MODEL_ADAPTER_NAMES, a case here and its settings in
 * the env schema. Switching is then a config change.
 */
export function createTextModel(config: TextModelConfig, log: ProviderLog): TextModelSlot {
  switch (config.AI_TEXT_PROVIDER) {
    case "disabled":
      return null;
    case "runware":
      if (!config.AI_PROVIDER_API_KEY) throw new Error("AI_TEXT_PROVIDER=runware needs AI_PROVIDER_API_KEY");
      return new RunwareTextModel({ log, apiKey: config.AI_PROVIDER_API_KEY });
    case "simulated":
      assertSimulationsEnabled(config, "AI_PROVIDER_SIMULATION_ENABLED", "AI text");
      return new SimulatedTextModel({ log, callDelayMs: config.SIMULATIONS_DELAY_MS, delayMs: config.AI_SIMULATOR_DELAY_MS });
  }
}
