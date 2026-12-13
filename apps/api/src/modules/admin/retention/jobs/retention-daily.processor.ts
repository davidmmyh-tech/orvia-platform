import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { Retention, RETENTION_DAILY_QUEUE, RETENTION_DAILY_SCHEDULER } from "../domain/retention";

const DAILY_MS = 24 * 60 * 60 * 1000;

/** Applies every scheduled retention rule once a day (docs/features/data-retention.md). */
@Processor(RETENTION_DAILY_QUEUE)
export class RetentionDailyProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly retention: Retention,
    @InjectQueue(RETENTION_DAILY_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(RETENTION_DAILY_SCHEDULER, { every: DAILY_MS }, { name: "retention-daily" });
  }

  /** Logs its own summary. A rule that fails is recorded and the others still run, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.retention.runDaily();
  }
}
