/** The switch of each capability's own simulator. A simulator runs only with it and SIMULATIONS_ENABLED both on. */
export type SimulationKey = "EMAIL_PROVIDER_SIMULATION_ENABLED" | "PAYMENTS_PROVIDER_SIMULATION_ENABLED" | "AI_PROVIDER_SIMULATION_ENABLED" | "STORAGE_PROVIDER_SIMULATION_ENABLED" | "SOCIAL_PROVIDER_SIMULATION_ENABLED" | "STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED" | "STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED";

/**
 * The guard every simulator passes before it is built: two switches, both on. SIMULATIONS_ENABLED
 * is the one for all of them (production refuses it); the other is the capability's own. The env
 * schema already refuses a simulator without both; this second check means no code path that
 * skips the schema can build one either.
 */
export function assertSimulationsEnabled(config: { SIMULATIONS_ENABLED: boolean } & Partial<Record<SimulationKey, boolean>>, own: SimulationKey, capability: string): void {
  if (!config.SIMULATIONS_ENABLED) throw new Error(`The ${capability} simulator needs SIMULATIONS_ENABLED=true; it is off, so nothing simulated may run.`);
  if (!config[own]) throw new Error(`The ${capability} simulator needs ${own}=true; it is off, so this one may not run.`);
}

/**
 * The wait before a simulated call answers (SIMULATIONS_DELAY_MS), so loading states can be seen.
 * The same for every simulator. 0 or unset: no wait.
 */
export function simulatedWait(ms: number | undefined): Promise<void> {
  return ms ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}
