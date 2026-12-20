import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { CommerceModule } from "./commerce.module";
import { DRAFT_PRODUCT_QUEUE } from "./domain/product-draft-rules";
import { DraftProductProcessor } from "./jobs/draft-product.processor";
import { RollUpVisitsProcessor, VISITS_QUEUE } from "./jobs/roll-up-visits.processor";
import { DISCOUNTS_QUEUE, SweepDiscountsProcessor } from "./jobs/sweep-discounts.processor";
import { STORE_PAYMENTS_QUEUE, StorePaymentsProcessor } from "./jobs/store-payments.processor";

/** The commerce job processors: the Store manager's drafts, the stores' visits, the discounts' sweep and online payments' rounds. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: DRAFT_PRODUCT_QUEUE }, { name: VISITS_QUEUE }, { name: DISCOUNTS_QUEUE }, { name: STORE_PAYMENTS_QUEUE }), CommerceModule],
  providers: [DraftProductProcessor, RollUpVisitsProcessor, SweepDiscountsProcessor, StorePaymentsProcessor],
})
export class CommerceJobsModule {}
