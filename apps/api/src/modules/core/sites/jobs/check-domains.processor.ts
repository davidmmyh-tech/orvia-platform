import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { OwnDomains } from "../domain/own-domains";

export const STORE_DOMAINS_QUEUE = "store-domains";
const ROUND_EVERY_MS = 60 * 1000;

/** Every minute: own domains whose time to be looked at came, and hostnames to take off the service (docs/features/sites/own-domains.md). One round at a time. */
@Processor(STORE_DOMAINS_QUEUE, { concurrency: 1 })
export class CheckDomainsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly domains: OwnDomains,
    @InjectQueue(STORE_DOMAINS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("round", { every: ROUND_EVERY_MS }, { name: "round", opts: { removeOnComplete: true, removeOnFail: 20 } });
  }

  /** What is missed waits for the next round, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.domains.sweep();
  }
}
