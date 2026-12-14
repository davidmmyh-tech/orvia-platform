import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { Retention, RETENTION_DAILY_QUEUE } from "./domain/retention";
import { RetentionDailyProcessor } from "./jobs/retention-daily.processor";
import { RETIRED_QUEUES, RetiredQueues } from "./jobs/retired-queues";

/** Public surface, for tests. */
export { RetentionDailyProcessor } from "./jobs/retention-daily.processor";

/** Retention's scheduled job. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: RETENTION_DAILY_QUEUE }, ...RETIRED_QUEUES.map((name) => ({ name }))), FlagsModule],
  providers: [Retention, RetentionRunner, RetentionDailyProcessor, RetiredQueues],
})
export class RetentionJobsModule {}
