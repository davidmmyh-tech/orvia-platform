import type { Env } from "@/config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { RunwareMediaModel } from "./adapters/runware-media.adapter";
import { SimulatedMediaModel } from "./adapters/simulated-media.adapter";
import type { MediaSlot } from "./media.port";

export type MediaConfig = Pick<Env, "SIMULATIONS_ENABLED" | "AI_PROVIDER_SIMULATION_ENABLED" | "AI_MEDIA_PROVIDER" | "AI_PROVIDER_API_KEY"> & { SIMULATIONS_DELAY_MS?: number };

/**
 * Builds the media model `AI_MEDIA_PROVIDER` names. To add a provider: an adapter that passes the
 * media contract tests, its name in MEDIA_ADAPTER_NAMES, a case here and its settings in the env
 * schema. Switching is then a config change.
 */
export function createMediaModel(config: MediaConfig, log: ProviderLog): MediaSlot {
  switch (config.AI_MEDIA_PROVIDER) {
    case "disabled":
      return null;
    case "runware":
      if (!config.AI_PROVIDER_API_KEY) throw new Error("AI_MEDIA_PROVIDER=runware needs AI_PROVIDER_API_KEY");
      return new RunwareMediaModel({ log, apiKey: config.AI_PROVIDER_API_KEY });
    case "simulated":
      assertSimulationsEnabled(config, "AI_PROVIDER_SIMULATION_ENABLED", "AI media");
      return new SimulatedMediaModel({ log, callDelayMs: config.SIMULATIONS_DELAY_MS });
  }
}
