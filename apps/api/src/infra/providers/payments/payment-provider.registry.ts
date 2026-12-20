import type { Env } from "@/config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { SimulatedPaymentsProvider } from "./adapters/simulated-payments.adapter";
import type { PaymentAdapterName, PaymentProvider, PaymentSlot, PaymentSlots } from "./payment-provider.port";

export type PaymentsConfig = Pick<Env, "SIMULATIONS_ENABLED" | "PAYMENTS_PROVIDER_SIMULATION_ENABLED" | "PAYMENTS_EGYPT_PROVIDER" | "PAYMENTS_GLOBAL_PROVIDER" | "PAYMENTS_SIMULATOR_SECRET"> & { SIMULATIONS_DELAY_MS?: number };

/** Fills each slot from config. A simulator needs SIMULATIONS_ENABLED, which production refuses. */
export function createPaymentSlots(config: PaymentsConfig, log: ProviderLog): PaymentSlots {
  const build = (name: PaymentAdapterName): PaymentProvider | null => {
    switch (name) {
      case "disabled":
        return null;
      case "simulated":
        assertSimulationsEnabled(config, "PAYMENTS_PROVIDER_SIMULATION_ENABLED", "payments");
        return new SimulatedPaymentsProvider({ log, callDelayMs: config.SIMULATIONS_DELAY_MS, eventSecret: config.PAYMENTS_SIMULATOR_SECRET });
    }
  };
  const slots: Record<PaymentSlot, PaymentProvider | null> = {
    egypt: build(config.PAYMENTS_EGYPT_PROVIDER),
    global: build(config.PAYMENTS_GLOBAL_PROVIDER),
  };
  return {
    forSlot: (slot) => slots[slot],
    // Both slots may run the same adapter; either one reads its events.
    byName: (name) => slots.egypt?.name === name ? slots.egypt : slots.global?.name === name ? slots.global : null,
  };
}
