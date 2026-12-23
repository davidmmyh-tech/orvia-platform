import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { CloseUnansweredProcessor, SUPPORT_QUEUE } from "./jobs/close-unanswered.processor";
import { SupportModule } from "./support.module";

/** Support's job: closing what waited on the merchant too long. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: SUPPORT_QUEUE }), SupportModule],
  providers: [CloseUnansweredProcessor],
})
export class SupportJobsModule {}
