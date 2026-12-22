import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ChatEvent } from "./ai.events";
import { CHAT_COMPACT_DAYS } from "./campaign-rules";
import { ChatSummaries } from "./chat-summaries";

/** The daily job's queue. */
export const COMPACT_CHATS_QUEUE = "ai.compact-chats";
/** How many chats one run takes: the next day takes the rest. */
const PER_RUN = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Compacting old chats (docs/features/ai-and-chat.md, Chats; owner, 2026-12-21): a chat's messages
 * older than CHAT_COMPACT_DAYS are folded into its working summary, then removed. The summary is
 * written first: a chat whose summary cannot be brought up to date (no credits, the AI away) keeps
 * its messages and is tried the next day. The summary is charged to the account like any other.
 */
@Injectable()
export class ChatCompaction {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: ChatSummaries,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ChatCompaction.name);
  }

  /** One pass over the chats that have messages past the limit. Returns how many were compacted. */
  async run(): Promise<number> {
    const now = this.clock.now();
    const before = new Date(now.getTime() - CHAT_COMPACT_DAYS * DAY_MS);
    const chats = await this.prisma.chatConversation.findMany({
      where: { messages: { some: { createdAt: { lt: before } } } },
      orderBy: { updatedAt: "asc" },
      take: PER_RUN,
      select: { id: true, workspaceId: true, workspace: { select: { accountId: true } } },
    });
    let done = 0;
    for (const chat of chats) {
      // The newest message past the limit: everything up to it goes into the summary.
      const last = await this.prisma.chatMessage.findFirst({ where: { conversationId: chat.id, createdAt: { lt: before }, NOT: { role: "assistant", status: "failed" } }, orderBy: { createdAt: "desc" }, select: { id: true } });
      const covered = last ? await this.summaries.bringUpToDate(chat.workspace.accountId, chat.workspaceId, chat.id, last) : true;
      if (!covered) {
        this.logger.info({ event: ChatEvent.compacted, conversationId: chat.id, workspaceId: chat.workspaceId, compacted: false }, "Chat not compacted: its summary could not be written");
        continue;
      }
      const removed = await this.prisma.chatMessage.deleteMany({ where: { conversationId: chat.id, createdAt: { lt: before } } });
      await this.prisma.chatConversation.update({ where: { id: chat.id }, data: { compactedAt: now }, select: { id: true } });
      this.logger.info({ event: ChatEvent.compacted, conversationId: chat.id, workspaceId: chat.workspaceId, compacted: true, messages: removed.count }, "Chat compacted");
      done += 1;
    }
    return done;
  }
}
