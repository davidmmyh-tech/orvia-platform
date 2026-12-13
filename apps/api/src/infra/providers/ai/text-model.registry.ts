import type { Env } from "../../../config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { OllamaTextModel } from "./adapters/ollama.adapter";
import { SimulatedTextModel } from "./adapters/simulated-text-model.adapter";
import type { TextModelSlot } from "./text-model.port";

export type TextModelConfig = Pick<Env, "SIMULATIONS_ENABLED" | "AI_TEXT_PROVIDER" | "OLLAMA_URL" | "OLLAMA_MODEL" | "AI_SIMULATOR_DELAY_MS">;

/**
 * Builds the text model `AI_TEXT_PROVIDER` names. To add a provider: an adapter that passes the
 * text-model contract tests, its name in TEXT_MODEL_ADAPTER_NAMES, a case here and its settings in
 * the env schema. Switching is then a config change.
 */
export function createTextModel(config: TextModelConfig, log: ProviderLog): TextModelSlot {
  switch (config.AI_TEXT_PROVIDER) {
    case "disabled":
      return null;
    case "ollama":
      return new OllamaTextModel({ log, url: config.OLLAMA_URL, model: config.OLLAMA_MODEL });
    case "simulated":
      assertSimulationsEnabled(config.SIMULATIONS_ENABLED, "AI text");
      return new SimulatedTextModel({ log, delayMs: config.AI_SIMULATOR_DELAY_MS });
  }
}
