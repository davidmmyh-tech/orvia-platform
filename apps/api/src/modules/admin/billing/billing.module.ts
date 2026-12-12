import { Module } from "@nestjs/common";
import { BillingModule } from "../../customer/billing/billing.module";
import { EntitlementsModule } from "../../customer/entitlements/entitlements.module";
import { AccountLimitsController } from "./features/account-limits/account-limits.controller";
import { AccountBillingController } from "./features/account-billing/account-billing.controller";
import { AdminPaymentsController } from "./features/payments/payments.controller";
import { RefundRequestsController } from "./features/refund-requests/refund-requests.controller";

/** Staff's side of subscriptions and payments: payments, refund requests, one account's billing, numbers. */
@Module({
  imports: [BillingModule, EntitlementsModule],
  controllers: [AdminPaymentsController, RefundRequestsController, AccountBillingController, AccountLimitsController],
})
export class AdminBillingModule {}
