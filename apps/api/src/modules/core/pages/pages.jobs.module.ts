import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { WRITE_PAGE_QUEUE } from "./domain/page-run-rules";
import { WritePageProcessor } from "./jobs/write-page.processor";
import { PagesModule } from "./pages.module";

/** The custom pages' job processor: the Web designer's runs. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: WRITE_PAGE_QUEUE }), PagesModule],
  providers: [WritePageProcessor],
})
export class PagesJobsModule {}
