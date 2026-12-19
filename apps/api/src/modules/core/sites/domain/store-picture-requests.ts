import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { SYNC_PICTURES_QUEUE, type SyncPicturesJob } from "./public-picture-rules";
import { SitesEvent } from "./sites.events";

/**
 * Asks the worker to bring a store's public picture copies in line with what the store shows now
 * (docs/features/sites/pictures.md). Asked after anything that can change it: publishing,
 * unpublishing, a suspension, a save of the site. Asking twice is one job while the first waits.
 * Never throws: a store is published or saved whether or not the queue took the job, and a page
 * that finds its copies out of line asks again.
 */
@Injectable()
export class StorePictureRequests {
  constructor(
    @InjectQueue(SYNC_PICTURES_QUEUE) private readonly jobs: Queue<SyncPicturesJob>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StorePictureRequests.name);
  }

  /** Asked by a page that finds its copies out of line: never throws, the next page asks again. */
  async sync(storeId: string): Promise<void> {
    try {
      await this.queue(storeId);
    } catch (error) {
      this.logger.warn({ event: SitesEvent.picturesSyncNotQueued, storeId, err: error }, "A store's picture copies could not be queued");
    }
  }

  /** Asked after a change, through the outbox (`StoreChanges`): throws when the queue does not take it, so it is tried again. */
  async queue(storeId: string): Promise<void> {
    await this.jobs.add("sync", { storeId }, { jobId: `sync-${storeId}`, attempts: 3, backoff: { type: "exponential", delay: 5_000 }, removeOnComplete: true, removeOnFail: true });
  }
}
