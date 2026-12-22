import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";
import { ChatCompaction, COMPACT_CHATS_QUEUE } from "../domain/chat-compaction";

/** Once a day, at night in Cairo: chats' messages older than the limit are folded into their summaries and removed (docs/features/ai-and-chat.md, Chats). */
@Processor(COMPACT_CHATS_QUEUE)
export class CompactChatsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly compaction: ChatCompaction,
    @InjectQueue(COMPACT_CHATS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  /** One schedule however many workers start: upserting it is idempotent. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler("daily", { pattern: "15 1 * * *", tz: "UTC" }, { name: "compact-chats" });
  }

  /** A chat that could not be compacted is tried the next day, so the job itself does not retry. */
  async process(): Promise<void> {
    await this.compaction.run();
  }
}
