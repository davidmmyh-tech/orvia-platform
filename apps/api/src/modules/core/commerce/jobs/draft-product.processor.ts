import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";
import { DRAFT_PRODUCT_QUEUE, type DraftProductJob } from "../domain/product-draft-rules";
import { ProductDrafts } from "../domain/product-drafts";

/**
 * Runs the Store manager's work (docs/features/commerce/store-manager.md): one job, one product's
 * draft. Never retried: a run records its own failure, and the person asks again.
 */
@Processor(DRAFT_PRODUCT_QUEUE, { concurrency: 4 })
export class DraftProductProcessor extends WorkerHost {
  constructor(private readonly drafts: ProductDrafts) {
    super();
  }

  async process(job: Job<DraftProductJob>): Promise<void> {
    await this.drafts.run(job.data.draftId);
  }
}
