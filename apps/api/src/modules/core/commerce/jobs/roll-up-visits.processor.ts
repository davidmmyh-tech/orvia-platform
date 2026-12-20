import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { StoreVisits } from "../domain/store-visits";

export const VISITS_QUEUE = "store-visits";
/** Each finished hour is in its store's day within this long. */
const ROLL_UP_EVERY_MS = 10 * 60 * 1000;

/** Every few minutes: the stores' finished hours of visits go into their days (docs/features/commerce/sales.md). One round at a time. */
@Processor(VISITS_QUEUE, { concurrency: 1 })
export class RollUpVisitsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly visits: StoreVisits,
    @InjectQueue(VISITS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("roll-up", { every: ROLL_UP_EVERY_MS }, { name: "roll-up", opts: { removeOnComplete: true, removeOnFail: 20 } });
  }

  /** What is left waits for the next round, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.visits.rollUp();
  }
}
