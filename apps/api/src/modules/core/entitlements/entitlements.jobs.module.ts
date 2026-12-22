import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { EntitlementsModule } from "./entitlements.module";
import { CREDIT_RESETS_QUEUE, CreditResetsProcessor } from "./jobs/credit-resets.processor";

/** Public surface, for tests. */
export { CREDIT_RESETS_QUEUE, CreditResetsProcessor } from "./jobs/credit-resets.processor";

/** Credit resets on a schedule. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: CREDIT_RESETS_QUEUE }), EntitlementsModule],
  providers: [CreditResetsProcessor],
})
export class EntitlementsJobsModule {}
