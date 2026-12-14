import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { StaffAlerts } from "../../../../infra/alerts/alerts.module";
import { AI_BALANCE_QUEUE, AiBalance } from "../domain/ai-balance";

const HOUR_MS = 60 * 60 * 1000;

/** Reads the AI provider's balance every hour, and sends alert emails that did not go out. */
@Processor(AI_BALANCE_QUEUE)
export class CheckBalanceProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly balance: AiBalance,
    private readonly alerts: StaffAlerts,
    @InjectQueue(AI_BALANCE_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("hourly", { every: HOUR_MS }, { name: "check-balance" });
  }

  /** A failed read is an alert and the next hour's try, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.balance.check();
    await this.alerts.sendPending();
  }
}
