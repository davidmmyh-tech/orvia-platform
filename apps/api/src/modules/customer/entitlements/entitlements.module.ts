import { Module } from "@nestjs/common";
import { FlagsModule } from "../../admin/flags/flags.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { Entitlements } from "./domain/entitlements";
import { Trials } from "./domain/trials";

/** Public surface for other modules (they import only this file). */
export { Entitlements, fromLimitValue, toLimitValue } from "./domain/entitlements";
export { TRIAL_SETTING_ID, Trials } from "./domain/trials";
export { type CountedFeature, LIMIT_FEATURES, type Limits, parseLimits, type PlanSource, planSource, trialRunning } from "./domain/limit-rules";
export * from "./domain/entitlements.dto";

/**
 * Trial and limits (docs/features/billing/trial-and-limits.md): what an account may add, and its
 * trial. Imported by sign-in (trials start), accounts (limits checked) and billing (usage, and the
 * first payment ending the trial). Imports none of them.
 */
@Module({
  imports: [FlagsModule, NotificationsModule],
  providers: [Entitlements, Trials],
  exports: [Entitlements, Trials],
})
export class EntitlementsModule {}
