import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PostPublisher } from "../domain/post-publisher";
import { PUBLISH_POSTS_QUEUE } from "../domain/publish-queue";

/**
 * Sends the posts whose time has come (docs/features/social-publishing.md). `sweep`, every
 * minute, one at a time: what is due is read from Postgres, so a missed minute loses nothing.
 * It does not retry: a post records its own failure, and the next sweep comes back.
 */
@Processor(PUBLISH_POSTS_QUEUE, { concurrency: 1 })
export class PublishPostsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly publisher: PostPublisher,
    @InjectQueue(PUBLISH_POSTS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("sweep", { every: 60_000 }, { name: "sweep", opts: { attempts: 1, removeOnComplete: true, removeOnFail: 20 } });
  }

  async process(): Promise<void> {
    await this.publisher.sweep();
  }
}
