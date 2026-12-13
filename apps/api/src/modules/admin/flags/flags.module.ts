import { Module } from "@nestjs/common";
import { FeatureFlags } from "./domain/feature-flags";
import { ListFlagsController } from "./features/list-flags/list-flags.controller";
import { SetFlagController } from "./features/set-flag/set-flag.controller";

export { flagsRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { FeatureFlags, FLAG_CACHE_MS } from "./domain/feature-flags";
export { CUSTOMER_FLAG_KEYS, type CustomerFlagKey, type FlagKey } from "./domain/flag-registry";

/** Feature flags: kill switches the admin turns on and off (docs/features/feature-flags-and-audit.md). */
@Module({
  controllers: [ListFlagsController, SetFlagController],
  providers: [FeatureFlags],
  exports: [FeatureFlags],
})
export class FlagsModule {}
