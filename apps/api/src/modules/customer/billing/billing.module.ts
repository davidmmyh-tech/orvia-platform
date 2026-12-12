import { Module, type OnModuleInit } from "@nestjs/common";
import { FlagsModule } from "../../admin/flags/flags.module";
import { AccountLifecycle, AccountsModule } from "../accounts/accounts.module";
import { CustomerAuthModule } from "../auth/auth.module";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { BillingMail } from "./domain/billing-mail";
import { BillingRecords } from "./domain/billing-records";
import { PaymentEvents } from "./domain/payment-events";
import { Payments } from "./domain/payments";
import { Refunds } from "./domain/refunds";
import { Subscriptions } from "./domain/subscriptions";
import { PaymentEventsController } from "./features/payment-events/payment-events.controller";
import { PaymentsController } from "./features/payments/payments.controller";
import { SubscriptionController } from "./features/subscription/subscription.controller";
import { UsageController } from "./features/usage/usage.controller";

/** Public surface: the admin's billing pages and the worker's jobs use these. */
export { BillingRecords, type PaymentFilter } from "./domain/billing-records";
export { Refunds } from "./domain/refunds";
export { Subscriptions } from "./domain/subscriptions";
export { PaymentEvents } from "./domain/payment-events";
export * from "./domain/billing.dto";
export { periodEnd } from "./domain/billing-rules";

/**
 * Subscriptions and payments (docs/features/billing/subscriptions-and-payments.md): the owner's
 * plan, payments and refund requests, and the payment providers' events.
 */
@Module({
  imports: [AccountsModule, CustomerAuthModule, NotificationsModule, FlagsModule, EntitlementsModule],
  controllers: [SubscriptionController, PaymentsController, PaymentEventsController, UsageController],
  providers: [Payments, Subscriptions, PaymentEvents, Refunds, BillingRecords, BillingMail],
  exports: [Subscriptions, PaymentEvents, Refunds, BillingRecords],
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
