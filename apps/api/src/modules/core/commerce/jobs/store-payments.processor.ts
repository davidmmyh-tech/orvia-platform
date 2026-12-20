import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Job, Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { CommerceEvent } from "../domain/commerce.events";
import { OnlinePayments } from "../domain/online-payments";

export const STORE_PAYMENTS_QUEUE = "store-payments";
/** An unpaid order's hold ends within a minute of its time (online-payment.md). */
const SWEEP_EVERY_MS = 60 * 1000;
/** The daily comparison with the gateways, at a quiet hour (UTC). */
const RECONCILE_PATTERN = "30 3 * * *";

/**
 * Online payments' two rounds: every minute, the orders whose hold ran out end (after asking the
 * gateway once more); every day, the gateways are asked about the last days' payments, for
 * messages that never came. One round at a time; what is missed waits for the next one.
 */
@Processor(STORE_PAYMENTS_QUEUE, { concurrency: 1 })
export class StorePaymentsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly payments: OnlinePayments,
    @InjectQueue(STORE_PAYMENTS_QUEUE) private readonly queue: Queue,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(StorePaymentsProcessor.name);
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("sweep", { every: SWEEP_EVERY_MS }, { name: "sweep", opts: { removeOnComplete: true, removeOnFail: 20 } });
    await this.queue.upsertJobScheduler("reconcile", { pattern: RECONCILE_PATTERN }, { name: "reconcile", opts: { removeOnComplete: true, removeOnFail: 20 } });
  }

  async process(job: Job): Promise<void> {
    if (job.name === "reconcile") {
      const asked = await this.payments.reconcile();
      this.logger.info({ event: CommerceEvent.paymentsSwept, round: "reconcile", asked }, "Online payments compared with their gateways");
      return;
    }
    await this.payments.sweep();
  }
}
