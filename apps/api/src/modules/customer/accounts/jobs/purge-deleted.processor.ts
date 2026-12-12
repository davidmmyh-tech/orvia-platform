import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { AccountDeletions } from "../domain/account-deletions";

/** Deletes accounts whose 14 days have passed, once a day (deleting-accounts-and-users.md). */
export const PURGE_DELETED_QUEUE = "accounts.purge-deleted";
const DAILY_MS = 24 * 60 * 60 * 1000;

@Processor(PURGE_DELETED_QUEUE)
export class PurgeDeletedProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly deletions: AccountDeletions,
    @InjectQueue(PURGE_DELETED_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("daily", { every: DAILY_MS }, { name: "purge-deleted" });
  }

  /** Logs its own summary; one account failing does not stop the others. */
  async process(): Promise<void> {
    await this.deletions.purgeDue();
  }
}
