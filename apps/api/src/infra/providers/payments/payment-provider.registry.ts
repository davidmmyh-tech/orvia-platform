import type { Env } from "../../../config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { SimulatedPaymentsProvider } from "./adapters/simulated-payments.adapter";
import type { PaymentAdapterName, PaymentProvider, PaymentSlot, PaymentSlots } from "./payment-provider.port";

export type PaymentsConfig = Pick<Env, "SIMULATIONS_ENABLED" | "PAYMENTS_PROVIDER_SIMULATION_ENABLED" | "PAYMENTS_EGYPT_PROVIDER" | "PAYMENTS_GLOBAL_PROVIDER" | "PAYMENTS_SIMULATOR_SECRET"> & { SIMULATIONS_DELAY_MS?: number };

/** The country of the cards each slot's simulator reports. */
const SIMULATED_CARD_COUNTRY: Record<PaymentSlot, string> = { egypt: "EG", global: "US" };

/** Fills each slot from config. A simulator needs SIMULATIONS_ENABLED, which production refuses. */
export function createPaymentSlots(config: PaymentsConfig, log: ProviderLog): PaymentSlots {
  const build = (slot: PaymentSlot, name: PaymentAdapterName): PaymentProvider | null => {
    switch (name) {
      case "disabled":
        return null;
      case "simulated":
        assertSimulationsEnabled(config, "PAYMENTS_PROVIDER_SIMULATION_ENABLED", "payments");
        return new SimulatedPaymentsProvider({ log, callDelayMs: config.SIMULATIONS_DELAY_MS, cardCountry: SIMULATED_CARD_COUNTRY[slot], eventSecret: config.PAYMENTS_SIMULATOR_SECRET });
    }
  };
  const slots: Record<PaymentSlot, PaymentProvider | null> = {
    egypt: build("egypt", config.PAYMENTS_EGYPT_PROVIDER),
    global: build("global", config.PAYMENTS_GLOBAL_PROVIDER),
  };
  return {
    forSlot: (slot) => slots[slot],
    // Both slots may run the same adapter; either one reads its events.
    byName: (name) => slots.egypt?.name === name ? slots.egypt : slots.global?.name === name ? slots.global : null,
  };
}
