/**
 * Subscriptions, payments, refunds and add-on purchases
 * (docs/features/billing/subscriptions-and-payments.md), for the customer and admin groups and the
 * worker's jobs.
 */
import { Module, type OnModuleInit } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { AccountLifecycle, AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { AddOnPurchases } from "./domain/add-ons/add-on-purchases";
import { AddOns } from "./domain/add-ons/add-ons";
import { BetterDeals } from "./domain/better-deals";
import { BillingMail } from "./domain/billing-mail";
import { BillingRecords } from "./domain/billing-records";
import { ChosenPlans } from "./domain/chosen-plans";
import { ChangeQuotes } from "./domain/lines/change-quotes";
import { LinePurchases } from "./domain/lines/line-purchases";
import { Lines } from "./domain/lines/lines";
import { GivenPlans } from "./domain/given-plans";
import { LineUses } from "./domain/lines/line-uses";
import { RenewalQuotes } from "./domain/lines/renewal-quotes";
import { PaymentEvents } from "./domain/payments/payment-events";
import { Payments } from "./domain/payments/payments";
import { PaidPurposes } from "./domain/payments/paid-purposes";
import { Refunds } from "./domain/payments/refunds";
import { Subscriptions } from "./domain/subscriptions";

export { billingRules } from "./retention";

/** Public surface: the admin's billing pages and the worker's jobs use these. */
export { BillingRecords, type PaymentFilter } from "./domain/billing-records";
export { Refunds } from "./domain/payments/refunds";
export { Subscriptions } from "./domain/subscriptions";
export { GivenPlans } from "./domain/given-plans";
export { BillingMail } from "./domain/billing-mail";
export { Payments, failureOf } from "./domain/payments/payments";
export { type PaidPurpose, PaidPurposes } from "./domain/payments/paid-purposes";
export { PaymentEvents } from "./domain/payments/payment-events";
export * from "./domain/billing.dto";
export { betterDeal, type DealContents, withExtras } from "./domain/better-deal-rules";
export { toBetterDealDto } from "./domain/better-deals";
export { ChosenPlans, type PlanChoice } from "./domain/chosen-plans";
export { ChangeQuotes } from "./domain/lines/change-quotes";
export { periodEnd } from "./domain/billing-rules";
export { lineUnavailable, packageUnavailable } from "./domain/errors";
export { ADD_ON_FEATURES, ADD_ON_SETTING_ID, type AddOnPrices, MAX_ADD_ON_PRICE, MAX_PACK_SIZE, parseAddOnPrices } from "./domain/add-ons/add-on-rules";
export { firstLineRefusal, LINE_FEATURES, LINE_TERMS_SELECT, type LinePrices, lineTerms, lineTotal, MAX_CREDIT_BLOCKS, MAX_FIRST_SLOTS, parseLinePrices, renewalTotal, undercut } from "./domain/lines/line-rules";

/**
 * Subscriptions and payments (docs/features/billing/subscriptions-and-payments.md): the owner's
 * plan, payments and refund requests, and the payment providers' events; add-ons
 * (add-ons-and-credits.md).
 */
// For this module's features in the caller groups.
export { AddOns } from "./domain/add-ons/add-ons";
export { Lines } from "./domain/lines/lines";
export { LineUses } from "./domain/lines/line-uses";

@Module({
  imports: [AccountsModule, CustomerAuthModule, NotificationsModule, FlagsModule, EntitlementsModule],
  providers: [Payments, PaidPurposes, Subscriptions, GivenPlans, PaymentEvents, Refunds, BillingRecords, BillingMail, AddOns, AddOnPurchases, Lines, LinePurchases, LineUses, RenewalQuotes, BetterDeals, ChangeQuotes, ChosenPlans],
  exports: [Payments, PaidPurposes, Subscriptions, GivenPlans, PaymentEvents, Refunds, BillingRecords, BillingMail, AddOns, AddOnPurchases, Lines, LinePurchases, LineUses, RenewalQuotes, ChangeQuotes, ChosenPlans],
})
export class BillingModule implements OnModuleInit {
  constructor(
    private readonly lifecycle: AccountLifecycle,
    private readonly subscriptions: Subscriptions,
  ) {}

  /** An account scheduled for deletion loses its subscription at once, with no refund. */
  onModuleInit(): void {
    this.lifecycle.onDeletionScheduled((accountId) => this.subscriptions.cancelForDeletion(accountId));
  }
}
