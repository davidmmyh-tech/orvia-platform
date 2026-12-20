import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { Discounts } from "../domain/discounts";

export const DISCOUNTS_QUEUE = "store-discounts";
/** A discount that starts or ends shows on the store's pages within this long (commerce/discounts.md). */
const SWEEP_EVERY_MS = 60 * 1000;

/** Every minute: the store pages of each discount that started or ended are drawn again. One round at a time. */
@Processor(DISCOUNTS_QUEUE, { concurrency: 1 })
export class SweepDiscountsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly discounts: Discounts,
    @InjectQueue(DISCOUNTS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("sweep", { every: SWEEP_EVERY_MS }, { name: "sweep", opts: { removeOnComplete: true, removeOnFail: 20 } });
  }

  /** What is missed waits for the next round, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.discounts.sweep();
  }
}
