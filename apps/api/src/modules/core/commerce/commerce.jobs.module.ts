import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { CommerceModule } from "./commerce.module";
import { DRAFT_PRODUCT_QUEUE } from "./domain/product-draft-rules";
import { DraftProductProcessor } from "./jobs/draft-product.processor";
import { RollUpVisitsProcessor, VISITS_QUEUE } from "./jobs/roll-up-visits.processor";

/** The commerce job processors: the Store manager's drafts and the stores' visits. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: DRAFT_PRODUCT_QUEUE }, { name: VISITS_QUEUE }), CommerceModule],
  providers: [DraftProductProcessor, RollUpVisitsProcessor],
})
export class CommerceJobsModule {}
