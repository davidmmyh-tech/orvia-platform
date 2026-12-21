import type { Env } from "@/config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { CloudflareStoreDomains } from "./adapters/cloudflare.adapter";
import { SimulatedStoreDomains } from "./adapters/simulated-store-domains.adapter";
import { systemDns } from "./dns-records";
import type { StoreDomainSlot } from "./store-domains.port";

export type StoreDomainsConfig = Pick<Env, "SIMULATIONS_ENABLED" | "STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED" | "STORE_DOMAINS_PROVIDER" | "STORE_DOMAINS_PROVIDER_API_KEY" | "STORE_DOMAINS_PROVIDER_ZONE" | "STORE_DOMAINS_TARGET"> & { SIMULATIONS_DELAY_MS?: number };

/** Builds the service `STORE_DOMAINS_PROVIDER` names. To add one: an adapter that passes the contract tests, its name in STORE_DOMAIN_ADAPTER_NAMES and a case here. */
export function createStoreDomains(config: StoreDomainsConfig, log: ProviderLog): StoreDomainSlot {
  switch (config.STORE_DOMAINS_PROVIDER) {
    case "disabled":
      return null;
    case "cloudflare": {
      const { STORE_DOMAINS_PROVIDER_API_KEY: apiToken, STORE_DOMAINS_PROVIDER_ZONE: zoneId, STORE_DOMAINS_TARGET: target } = config;
      if (!apiToken || !zoneId || !target) throw new Error("STORE_DOMAINS_PROVIDER=cloudflare needs STORE_DOMAINS_PROVIDER_API_KEY, STORE_DOMAINS_PROVIDER_ZONE and STORE_DOMAINS_TARGET");
      return new CloudflareStoreDomains({ log, apiToken, zoneId, target, dns: systemDns() });
    }
    case "simulated":
      assertSimulationsEnabled(config, "STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED", "store domains");
      return new SimulatedStoreDomains({ log, callDelayMs: config.SIMULATIONS_DELAY_MS });
  }
}
