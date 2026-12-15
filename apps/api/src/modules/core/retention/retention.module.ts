/**
 * The daily retention run and its history (docs/features/data-retention.md). The rules themselves are
 * declared by each module; the runner is in infra/retention.
 */
import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { Retention, RETENTION_DAILY_QUEUE } from "./domain/retention";

/** Public surface for other modules and the registry (they import only this file). */
export { type CatchUpSummary, Retention, RETENTION_DAILY_QUEUE } from "./domain/retention";
export { retentionRules } from "./retention";

/**
 * The admin's view of data retention, and its dry runs (docs/features/data-retention.md). The
 * rules come from the registry (src/bootstrap/retention.rules.ts); the worker runs them daily
 * (retention.jobs.module.ts).
 */
// For this module's features in the caller groups.
export { ListRetentionRunsQueryDto, RetentionOverviewDto, RetentionRunDto, RetentionRunPageDto, toRule, toRun } from "./domain/retention.dto";

@Module({
  imports: [BullModule.registerQueue({ name: RETENTION_DAILY_QUEUE }), FlagsModule],
  providers: [Retention, RetentionRunner],
  exports: [Retention, RetentionRunner],
})
export class RetentionModule {}
