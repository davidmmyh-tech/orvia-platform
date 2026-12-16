import type { Env } from "@/config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { SimulatedSocialProvider } from "./adapters/simulated-social.adapter";
import { ZernioSocialProvider } from "./adapters/zernio.adapter";
import type { SocialSlot } from "./social.port";

export type SocialConfig = Pick<Env, "SIMULATIONS_ENABLED" | "SOCIAL_PROVIDER_SIMULATION_ENABLED" | "SOCIAL_PROVIDER" | "SOCIAL_PROVIDER_API_KEY" | "SOCIAL_PROVIDER_WEBHOOK_SECRET"> & { SIMULATIONS_DELAY_MS?: number };

/**
 * Builds the social provider `SOCIAL_PROVIDER` names. To add a provider: an adapter that passes the
 * social contract tests, its name in SOCIAL_ADAPTER_NAMES, a case here and its settings in the env
 * schema. Switching is then a config change.
 */
export function createSocialProvider(config: SocialConfig, log: ProviderLog): SocialSlot {
  switch (config.SOCIAL_PROVIDER) {
    case "disabled":
      return null;
    case "zernio":
      if (!config.SOCIAL_PROVIDER_API_KEY) throw new Error("SOCIAL_PROVIDER=zernio needs SOCIAL_PROVIDER_API_KEY");
      return new ZernioSocialProvider({ log, apiKey: config.SOCIAL_PROVIDER_API_KEY, webhookSecret: config.SOCIAL_PROVIDER_WEBHOOK_SECRET });
    case "simulated":
      assertSimulationsEnabled(config, "SOCIAL_PROVIDER_SIMULATION_ENABLED", "social");
      return new SimulatedSocialProvider({ log, webhookSecret: config.SOCIAL_PROVIDER_WEBHOOK_SECRET, callDelayMs: config.SIMULATIONS_DELAY_MS });
  }
}
