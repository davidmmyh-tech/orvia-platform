import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";
import { type BuildExportJob, EXPORT_QUEUE } from "../domain/account-exports";
import { ExportBuilder } from "../domain/export-builder";

/**
 * Builds one account export. A failed build is retried with backoff (QueueModule); after the last
 * attempt the export is marked failed and the person can ask again.
 */
@Processor(EXPORT_QUEUE)
export class BuildExportProcessor extends WorkerHost {
  constructor(private readonly builder: ExportBuilder) {
    super();
  }

  async process(job: Job<BuildExportJob>): Promise<void> {
    const lastTry = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    await this.builder.build(job.data.exportId, lastTry);
  }
}
