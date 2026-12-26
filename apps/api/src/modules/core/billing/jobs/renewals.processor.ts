import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { ChosenPlans } from "../domain/chosen-plans";
import { Subscriptions } from "../domain/subscriptions";

/** Starts paid periods, ends unpaid ones and sends the reminders to pay, once a day (subscriptions-and-payments.md, Renewals; customize-a-plan.md, Finish your plan). */
export const RENEWALS_QUEUE = "billing.renewals";
const DAILY_MS = 24 * 60 * 60 * 1000;

@Processor(RENEWALS_QUEUE)
export class RenewalsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly subscriptions: Subscriptions,
    private readonly chosen: ChosenPlans,
    @InjectQueue(RENEWALS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("daily", { every: DAILY_MS }, { name: "renewals" });
  }

  /** Each logs its own summary; one subscription or choice failing does not stop the others. */
  async process(): Promise<void> {
    await this.subscriptions.runRenewals();
    await this.chosen.sendReminders();
  }
}
