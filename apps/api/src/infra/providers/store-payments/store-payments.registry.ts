import type { Env } from "@/config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { SimulatedStorePayments } from "./adapters/simulated-store-payments.adapter";
import type { StoreGateway, StoreGatewayName, StoreGateways } from "./store-payments.port";

export type StorePaymentsConfig = Pick<Env, "SIMULATIONS_ENABLED" | "STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED" | "STORE_PAYMENTS_PROVIDERS"> & { SIMULATIONS_DELAY_MS?: number };

/** Builds the gateways config offers merchants. The simulator needs both of its switches, which production refuses. */
export function createStoreGateways(config: StorePaymentsConfig, log: ProviderLog): StoreGateways {
  const build = (name: StoreGatewayName): StoreGateway => {
    switch (name) {
      case "simulated":
        assertSimulationsEnabled(config, "STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED", "store payments");
        return new SimulatedStorePayments({ log, callDelayMs: config.SIMULATIONS_DELAY_MS });
    }
  };
  const gateways = config.STORE_PAYMENTS_PROVIDERS.map(build);
  return {
    offered: () => gateways,
    byName: (name) => gateways.find((gateway) => gateway.name === name) ?? null,
  };
}
