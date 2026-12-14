import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Job, Queue } from "bullmq";
import { StorageChecks } from "../domain/storage-checks";
import { FILES_CLEANUP_QUEUE, StorageCleanup } from "../domain/storage-cleanup";

/**
 * Every minute: remove the blobs of deleted files. Every hour: tidy uploads that never finished.
 * Every night, and when staff ask: check storage against the database.
 */
@Processor(FILES_CLEANUP_QUEUE)
export class FilesCleanupProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly cleanup: StorageCleanup,
    private readonly checks: StorageChecks,
    @InjectQueue(FILES_CLEANUP_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule each however many workers start: upserting is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("drain", { every: 60_000 }, { name: "drain", opts: { removeOnComplete: true, removeOnFail: 20 } });
    await this.queue.upsertJobScheduler("sweep", { pattern: "20 * * * *", tz: "UTC" }, { name: "sweep", opts: { removeOnComplete: true, removeOnFail: 20 } });
    await this.queue.upsertJobScheduler("check", { pattern: "40 2 * * *", tz: "UTC" }, { name: "check", opts: { removeOnComplete: true, removeOnFail: 20 } });
  }

  /** What is left waits for the next run, so the job itself does not retry. */
  async process(job: Job): Promise<void> {
    if (job.name === "check") {
      const data = job.data as { startedById?: string; force?: boolean } | undefined;
      await this.checks.run({ startedById: data?.startedById ?? null, force: data?.force === true });
    } else if (job.name === "sweep") await this.cleanup.sweep();
    else await this.cleanup.drain();
  }
}
