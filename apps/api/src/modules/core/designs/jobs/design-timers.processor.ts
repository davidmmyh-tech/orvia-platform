import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { DesignUpkeep } from "../domain/design-upkeep";

export const DESIGNS_QUEUE = "designs";
const HOUR_MS = 60 * 60 * 1000;

/** Every hour: accepted requests unpaid for 7 days are cancelled, and ready designs the store switched to, or that waited 14 days, are delivered. */
@Processor(DESIGNS_QUEUE, { concurrency: 1 })
export class DesignTimersProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly upkeep: DesignUpkeep,
    @InjectQueue(DESIGNS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("design-timers", { every: HOUR_MS }, { name: "design-timers", opts: { removeOnComplete: true, removeOnFail: 20 } });
  }

  /** What is missed waits for the next hour, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.upkeep.runTimers();
  }
}
