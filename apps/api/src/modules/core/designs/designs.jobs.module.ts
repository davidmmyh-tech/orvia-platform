import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { DESIGNS_QUEUE, DesignTimersProcessor } from "./jobs/design-timers.processor";
import { DesignsModule } from "./designs.module";

/** Custom designs' job: the hourly timers. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: DESIGNS_QUEUE }), DesignsModule],
  providers: [DesignTimersProcessor],
})
export class DesignsJobsModule {}
