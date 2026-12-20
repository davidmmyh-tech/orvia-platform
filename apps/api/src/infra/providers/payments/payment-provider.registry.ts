import type { Env } from "@/config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { SimulatedPaymentsProvider } from "./adapters/simulated-payments.adapter";
import { XPayPaymentsProvider } from "./adapters/xpay.adapter";
import type { PaymentAdapters, PaymentProvider } from "./payment-provider.port";

export type PaymentsConfig = Pick<Env, "SIMULATIONS_ENABLED" | "PAYMENTS_PROVIDER_SIMULATION_ENABLED" | "PAYMENTS_PROVIDER" | "PAYMENTS_SIMULATOR_SECRET"> &
  Partial<Pick<Env, "PAYMENTS_PROVIDER_API_KEY" | "PAYMENTS_PROVIDER_WEBHOOK_SECRET">> & { SIMULATIONS_DELAY_MS?: number };

/** Builds the adapter config names. A simulator needs SIMULATIONS_ENABLED, which production refuses. */
export function createPaymentAdapters(config: PaymentsConfig, log: ProviderLog): PaymentAdapters {
  const build = (): PaymentProvider | null => {
    switch (config.PAYMENTS_PROVIDER) {
      case "disabled":
        return null;
      case "simulated":
        assertSimulationsEnabled(config, "PAYMENTS_PROVIDER_SIMULATION_ENABLED", "payments");
        return new SimulatedPaymentsProvider({ log, callDelayMs: config.SIMULATIONS_DELAY_MS, eventSecret: config.PAYMENTS_SIMULATOR_SECRET });
      case "xpay":
        // The env schema refuses it without its key.
        if (!config.PAYMENTS_PROVIDER_API_KEY) throw new Error("xpay needs PAYMENTS_PROVIDER_API_KEY");
        return new XPayPaymentsProvider({ apiKey: config.PAYMENTS_PROVIDER_API_KEY, webhookSecret: config.PAYMENTS_PROVIDER_WEBHOOK_SECRET, log });
    }
  };
  const active = build();
  return { active, byName: (name) => (active?.name === name ? active : null) };
}
