/**
 * The guard every simulator passes before it is built. The env schema already refuses a simulator
 * without SIMULATIONS_ENABLED (and that switch in production); this second check means no code
 * path that skips the schema can build one either.
 */
export function assertSimulationsEnabled(enabled: boolean, capability: string): void {
  if (!enabled) throw new Error(`The ${capability} simulator needs SIMULATIONS_ENABLED=true; it is off, so nothing simulated may run.`);
}
