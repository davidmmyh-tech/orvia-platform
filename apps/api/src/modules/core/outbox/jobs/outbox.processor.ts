import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { Outbox } from "../domain/outbox";
import { DRAIN_EVERY_MS } from "../domain/outbox-rules";

export const OUTBOX_QUEUE = "outbox";

/** Every few seconds: send what the API did not (docs/features/outbox.md). One round at a time, however many workers start. */
@Processor(OUTBOX_QUEUE, { concurrency: 1 })
export class OutboxProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly outbox: Outbox,
    @InjectQueue(OUTBOX_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("drain", { every: DRAIN_EVERY_MS }, { name: "drain", opts: { removeOnComplete: true, removeOnFail: 20 } });
  }

  /** What is left waits for the next round, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.outbox.drain();
  }
}
