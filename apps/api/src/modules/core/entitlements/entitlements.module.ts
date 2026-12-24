import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { Credits } from "./domain/credits";
import { Entitlements } from "./domain/entitlements";
import { Gifts } from "./domain/gifts";
import { PlanRequests } from "./domain/plan-requests";
import { FreeCredits } from "./domain/free-credits";

export { entitlementsRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { Entitlements, fromLimitValue, type Plan, toLimitValue, type WorkspaceWebsite } from "./domain/entitlements";
export { type CreditHold, Credits, type CreditSettlement } from "./domain/credits";
export { FreeCredits } from "./domain/free-credits";
export { PlanRequests } from "./domain/plan-requests";
export { Gifts } from "./domain/gifts";
export { ADD_ON_FEATURES, type AddOnFeature, asBoughtAddOn, BOUGHT_ADD_ON_FEATURES, type BoughtAddOnFeature, type CountedFeature, DEFAULT_BASE_STORAGE_MB, FREE_ACCOUNT_SETTING_ID, FREE_USERS, GIFT_FEATURES, type GiftFeature, LIMIT_FEATURES, type PlanFeature, STORAGE_SETTING_ID, type Limits, parseLimits, NO_PLAN_WORKSPACES, PAYING_STATUSES, PLAN_SOURCES, type PlanSource, planSource } from "./domain/limit-rules";
export * from "./domain/entitlements.dto";

/**
 * The free account and limits (docs/features/billing/free-account.md): what an account may add,
 * and the free account's credits; and its AI credits (add-ons-and-credits.md). Imported by sign-in
 * (free credits given), accounts (limits checked) and billing (usage). Imports none of them.
 */
@Module({
  imports: [FlagsModule, NotificationsModule],
  providers: [Entitlements, Credits, FreeCredits, PlanRequests, Gifts],
  exports: [Entitlements, Credits, FreeCredits, PlanRequests, Gifts],
})
export class EntitlementsModule {}
