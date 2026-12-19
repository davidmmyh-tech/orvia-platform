import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";
import { SYNC_PICTURES_QUEUE, type SyncPicturesJob } from "../domain/public-picture-rules";
import { StorePictures } from "../domain/store-pictures";

/**
 * Brings one store's public picture copies in line with what it shows (docs/features/sites/pictures.md).
 * Tried again on a failure: a sync only adds what is missing and removes what is not wanted.
 */
@Processor(SYNC_PICTURES_QUEUE, { concurrency: 2 })
export class SyncPicturesProcessor extends WorkerHost {
  constructor(private readonly pictures: StorePictures) {
    super();
  }

  async process(job: Job<SyncPicturesJob>): Promise<void> {
    await this.pictures.sync(job.data.storeId);
  }
}
