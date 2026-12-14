import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { BillingModule } from "./billing.module";
import { RECONCILE_QUEUE, ReconcilePaymentsProcessor } from "./jobs/reconcile-payments.processor";
import { RENEWALS_QUEUE, RenewalsProcessor } from "./jobs/renewals.processor";

/** Public surface, for tests. */
export { RECONCILE_QUEUE, ReconcilePaymentsProcessor } from "./jobs/reconcile-payments.processor";
export { RENEWALS_QUEUE, RenewalsProcessor } from "./jobs/renewals.processor";

/** Billing's scheduled jobs. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: RENEWALS_QUEUE }, { name: RECONCILE_QUEUE }), BillingModule],
  providers: [RenewalsProcessor, ReconcilePaymentsProcessor],
})
export class BillingJobsModule {}
