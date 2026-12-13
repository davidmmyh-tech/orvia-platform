import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { RetentionRunner } from "../../../infra/retention/retention-runner";
import { FlagsModule } from "../flags/flags.module";
import { Retention, RETENTION_DAILY_QUEUE } from "./domain/retention";
import { DryRunRuleController } from "./features/dry-run-rule/dry-run-rule.controller";
import { GetRetentionController } from "./features/get-retention/get-retention.controller";
import { ListRetentionRunsController } from "./features/list-runs/list-runs.controller";

/** Public surface for other modules and the registry (they import only this file). */
export { type CatchUpSummary, Retention, RETENTION_DAILY_QUEUE } from "./domain/retention";
export { retentionRules } from "./retention";

/**
 * The admin's view of data retention, and its dry runs (docs/features/data-retention.md). The
 * rules come from the registry (src/retention.rules.ts); the worker runs them daily
 * (retention.jobs.module.ts).
 */
@Module({
  imports: [BullModule.registerQueue({ name: RETENTION_DAILY_QUEUE }), FlagsModule],
  controllers: [GetRetentionController, ListRetentionRunsController, DryRunRuleController],
  providers: [Retention, RetentionRunner],
  exports: [Retention],
})
export class RetentionModule {}
