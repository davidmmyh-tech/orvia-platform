import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";
import { WRITE_PAGE_QUEUE, type WritePageJob } from "../domain/page-run-rules";
import { PageRuns } from "../domain/page-runs";

/**
 * Runs the Web designer's pages (docs/features/sites/custom-pages.md): one job, one run. Never
 * retried: a run records its own failure, and the person asks again.
 */
@Processor(WRITE_PAGE_QUEUE, { concurrency: 4 })
export class WritePageProcessor extends WorkerHost {
  constructor(private readonly runs: PageRuns) {
    super();
  }

  async process(job: Job<WritePageJob>): Promise<void> {
    await this.runs.run(job.data.runId);
  }
}
