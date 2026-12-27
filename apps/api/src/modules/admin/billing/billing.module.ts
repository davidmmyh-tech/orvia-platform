import { Module } from "@nestjs/common";
import { BillingModule } from "@/modules/core/billing/billing.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { AccountLimitsController } from "./features/account-limits/account-limits.controller";
import { AccountBillingController } from "./features/account-billing/account-billing.controller";
import { GivenPlansController } from "./features/given-plans/given-plans.controller";
import { AdminPaymentsController } from "./features/payments/payments.controller";
import { RefundRequestsController } from "./features/refund-requests/refund-requests.controller";

/** Staff's side of subscriptions and payments: payments, refund requests, one account's billing, numbers. */
@Module({
  imports: [BillingModule, EntitlementsModule],
  controllers: [AdminPaymentsController, RefundRequestsController, AccountBillingController, AccountLimitsController, GivenPlansController],
})
export class AdminBillingModule {}
