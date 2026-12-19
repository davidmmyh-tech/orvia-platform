import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { CommerceModule } from "./commerce.module";
import { DRAFT_PRODUCT_QUEUE } from "./domain/product-draft-rules";
import { DraftProductProcessor } from "./jobs/draft-product.processor";

/** The catalog's job processors: the Store manager's drafts. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: DRAFT_PRODUCT_QUEUE }), CommerceModule],
  providers: [DraftProductProcessor],
})
export class CommerceJobsModule {}
