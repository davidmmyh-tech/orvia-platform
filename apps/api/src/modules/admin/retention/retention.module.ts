import { Module } from "@nestjs/common";
import { RetentionModule } from "@/modules/core/retention/retention.module";
import { DryRunRuleController } from "./features/dry-run-rule/dry-run-rule.controller";
import { GetRetentionController } from "./features/get-retention/get-retention.controller";
import { ListRetentionRunsController } from "./features/list-runs/list-runs.controller";

/** Staff routes for data retention. */
@Module({
  imports: [RetentionModule],
  controllers: [GetRetentionController, ListRetentionRunsController, DryRunRuleController],
})
export class AdminRetentionModule {}
