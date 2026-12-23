import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { SupportConversations } from "../domain/support-conversations";

export const SUPPORT_QUEUE = "support";
const HOUR_MS = 60 * 60 * 1000;

/** Every hour: conversations that waited on the merchant 7 days with no word are closed (`no_reply`). */
@Processor(SUPPORT_QUEUE, { concurrency: 1 })
export class CloseUnansweredProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly conversations: SupportConversations,
    @InjectQueue(SUPPORT_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("close-unanswered", { every: HOUR_MS }, { name: "close-unanswered", opts: { removeOnComplete: true, removeOnFail: 20 } });
  }

  /** What is missed waits for the next hour, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.conversations.closeUnanswered();
  }
}
