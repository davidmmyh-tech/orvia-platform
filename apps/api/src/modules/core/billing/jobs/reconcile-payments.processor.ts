import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PaymentEvents } from "../domain/payments/payment-events";

/** Asks providers about payments pending for over 30 minutes, every 10 minutes (Rules, Reconciliation). */
export const RECONCILE_QUEUE = "billing.reconcile-payments";
const EVERY_MS = 10 * 60 * 1000;

@Processor(RECONCILE_QUEUE)
export class ReconcilePaymentsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly events: PaymentEvents,
    @InjectQueue(RECONCILE_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("every-10-minutes", { every: EVERY_MS }, { name: "reconcile" });
  }

  async process(): Promise<void> {
    await this.events.reconcile();
  }
}
