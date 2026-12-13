import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { Credits } from "../domain/credits";

/** Monthly credit resets, checked every hour (add-ons-and-credits.md, AI credits). */
export const CREDIT_RESETS_QUEUE = "entitlements.credit-resets";
const HOURLY_MS = 60 * 60 * 1000;

@Processor(CREDIT_RESETS_QUEUE)
export class CreditResetsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly credits: Credits,
    @InjectQueue(CREDIT_RESETS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("hourly", { every: HOURLY_MS }, { name: "credit-resets" });
  }

  /** Logs its own summary; one account failing does not stop the others. */
  async process(): Promise<void> {
    await this.credits.runResets();
  }
}
