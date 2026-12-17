import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { SOCIAL_ANALYTICS_QUEUE } from "../domain/analytics-queue";
import { SocialAnalytics } from "../domain/social-analytics";

/**
 * Keeps the channels' analytics (docs/features/social-analytics.md). `sweep`, every minute, one
 * at a time: what is due is read from Postgres, so a missed minute loses nothing. It does not
 * retry: an account records its own failure, and a later sweep comes back to it. Apart from the
 * publishing sweep, so a long history never delays a post.
 */
@Processor(SOCIAL_ANALYTICS_QUEUE, { concurrency: 1 })
export class SocialAnalyticsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly analytics: SocialAnalytics,
    @InjectQueue(SOCIAL_ANALYTICS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("sweep", { every: 60_000 }, { name: "sweep", opts: { attempts: 1, removeOnComplete: true, removeOnFail: 20 } });
  }

  async process(): Promise<void> {
    await this.analytics.sweep();
  }
}
