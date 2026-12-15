/**
 * Feature flags (docs/features/feature-flags-and-audit.md): one switch per key feature, read by any
 * module through FeatureFlags.
 */
import { Module } from "@nestjs/common";
import { FeatureFlags } from "./domain/feature-flags";

export { flagsRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { FeatureFlags, FLAG_CACHE_MS } from "./domain/feature-flags";
export { CUSTOMER_FLAG_KEYS, type CustomerFlagKey, type FlagKey } from "./domain/flag-registry";

/** Feature flags: kill switches the admin turns on and off (docs/features/feature-flags-and-audit.md). */
// For this module's features in the caller groups.
export { FLAG_KEYS, isFlagKey } from "./domain/flag-registry";
export { FlagDto, SetFlagDto, toFlag } from "./domain/flag.dto";

@Module({
  providers: [FeatureFlags],
  exports: [FeatureFlags],
})
export class FlagsModule {}
