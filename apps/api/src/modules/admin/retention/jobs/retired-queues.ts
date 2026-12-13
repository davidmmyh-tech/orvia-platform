import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, type OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

/**
 * The queues of the two clean-up jobs the daily retention run replaced (2026-12-13). Their daily
 * schedules are still in Redis wherever a worker ran before, and would add a job a day that no
 * one processes.
 */
export const RETIRED_QUEUES = ["customer-auth.remove-expired", "accounts.purge-deleted"] as const;

/** Empties the retired queues, schedules included, when the worker starts. Safe to run every start. */
@Injectable()
export class RetiredQueues implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(RETIRED_QUEUES[0]) private readonly removeExpired: Queue,
    @InjectQueue(RETIRED_QUEUES[1]) private readonly purgeDeleted: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    for (const queue of [this.removeExpired, this.purgeDeleted]) {
      // Redis down at start: the next start tries again, and a waiting job harms nothing.
      await queue.obliterate({ force: true }).catch(() => undefined);
    }
  }
}
