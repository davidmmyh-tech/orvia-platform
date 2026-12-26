import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { BillingModule } from "@/modules/core/billing/billing.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { AddOnsController } from "./features/add-ons/add-ons.controller";
import { ChosenPlanController } from "./features/chosen-plan/chosen-plan.controller";
import { LinesController } from "./features/lines/lines.controller";
import { PaymentEventsController } from "./features/payment-events/payment-events.controller";
import { PaymentsController } from "./features/payments/payments.controller";
import { PlanRequestController } from "./features/plan-request/plan-request.controller";
import { SubscriptionController } from "./features/subscription/subscription.controller";
import { GiftNoticesController } from "./features/gift-notices/gift-notices.controller";
import { UsageController } from "./features/usage/usage.controller";

/** Dashboard routes for the plan, payments, usage, add-ons and renewing lines, and the payment provider's events. */
@Module({
  imports: [BillingModule, AccountsModule, CustomerAuthModule, NotificationsModule, FlagsModule, EntitlementsModule],
  controllers: [SubscriptionController, PaymentsController, PaymentEventsController, UsageController, GiftNoticesController, AddOnsController, LinesController, PlanRequestController, ChosenPlanController],
})
export class CustomerBillingModule {}
