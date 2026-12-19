import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { Credits } from "./domain/credits";
import { Entitlements } from "./domain/entitlements";
import { Gifts } from "./domain/gifts";
import { PlanRequests } from "./domain/plan-requests";
import { Trials } from "./domain/trials";

export { entitlementsRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { Entitlements, fromLimitValue, type Plan, toLimitValue, type WorkspaceWebsite } from "./domain/entitlements";
export { type CreditHold, Credits, type CreditSettlement } from "./domain/credits";
export { TRIAL_SETTING_ID, Trials } from "./domain/trials";
export { PlanRequests } from "./domain/plan-requests";
export { Gifts } from "./domain/gifts";
export { ADD_ON_FEATURES, type AddOnFeature, asBoughtAddOn, BOUGHT_ADD_ON_FEATURES, type BoughtAddOnFeature, type CountedFeature, DEFAULT_BASE_STORAGE_MB, LIMIT_FEATURES, STORAGE_SETTING_ID, type Limits, parseLimits, NO_PLAN_WORKSPACES, PAYING_STATUSES, PLAN_SOURCES, type PlanSource, planSource, trialRunning } from "./domain/limit-rules";
export * from "./domain/entitlements.dto";

/**
 * Trial and limits (docs/features/billing/trial-and-limits.md): what an account may add, and its
 * trial; and its AI credits (add-ons-and-credits.md). Imported by sign-in (trials start), accounts (limits checked) and billing (usage, and the
 * first payment ending the trial). Imports none of them.
 */
@Module({
  imports: [FlagsModule, NotificationsModule],
  providers: [Entitlements, Credits, Trials, PlanRequests, Gifts],
  exports: [Entitlements, Credits, Trials, PlanRequests, Gifts],
})
export class EntitlementsModule {}
