import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";
import { FILL_SITE_QUEUE, type FillSiteJob } from "../domain/site-fill-rules";
import { SiteFills } from "../domain/site-fills";

/**
 * Runs the fill action (docs/features/sites/fill.md): one job, one run. Never retried: a run
 * records its own failure, and the person asks again.
 */
@Processor(FILL_SITE_QUEUE, { concurrency: 4 })
export class FillSiteProcessor extends WorkerHost {
  constructor(private readonly fills: SiteFills) {
    super();
  }

  async process(job: Job<FillSiteJob>): Promise<void> {
    await this.fills.run(job.data.fillId);
  }
}
