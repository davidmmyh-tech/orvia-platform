import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { AiRunner } from "./ai-runner";
import { ChatEvent } from "./ai.events";
import { CHAT_ROLE, chatWindow, cutToWords, SUMMARY_ACTION, SUMMARY_EVERY_MESSAGES, SUMMARY_MAX_TOKENS, SUMMARY_MAX_WORDS, summaryTurns, unsummarised } from "./chat-rules";

/** One summary at a time per chat; the lock outlives the longest one. */
const LOCK_MS = 5 * 60 * 1000;

/**
 * Keeps a chat's working summary up to date (docs/features/ai-and-chat.md, Chats): when messages
 * leave the window the model reads, they are folded into the summary, several exchanges at once
 * (SUMMARY_EVERY_MESSAGES; until then `readWindow` reads them whole), by one AI action, charged
 * like any other, and added to the chat's campaign when it has one. It never fails the reply it
 * follows: a summary that could not be written is written after the next exchange, from the same
 * messages.
 */
@Injectable()
export class ChatSummaries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runner: AiRunner,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ChatSummaries.name);
  }

  /** Folds the messages that left the window into the summary, once there are enough of them. `through`: at once, and also every message up to this one (compacting). True when the summary covers what it should. */
  async bringUpToDate(accountId: string, workspaceId: string, conversationId: string, through?: { id: string }): Promise<boolean> {
    const lock = `chat-summary:${conversationId}`;
    if ((await this.redis.set(lock, "1", "PX", LOCK_MS, "NX")) !== "OK") return false;
    try {
      const chat = await this.prisma.chatConversation.findFirst({
        where: { id: conversationId, workspaceId },
        select: { summary: true, summarizedThroughId: true, campaign: { select: { id: true, goal: true } }, messages: { where: { NOT: { role: "assistant", status: "failed" } }, orderBy: { createdAt: "asc" }, select: { id: true, role: true, content: true } } },
      });
      if (!chat) return false;
      const { before } = chatWindow(chat.messages);
      const upTo = through ? chat.messages.findIndex((message) => message.id === through.id) : -1;
      const due = upTo >= 0 && upTo >= before.length ? chat.messages.slice(0, upTo + 1) : before;
      const pending = unsummarised(due, chat.summarizedThroughId);
      if (pending.length === 0 || (!through && pending.length < SUMMARY_EVERY_MESSAGES)) return true;
      const started = await this.runner.start({ accountId, workspaceId, action: SUMMARY_ACTION, role: CHAT_ROLE, turns: summaryTurns(chat.campaign?.goal ?? null, chat.summary, pending), maxOutputTokens: SUMMARY_MAX_TOKENS });
      // Not stopped with the reply's connection: the person may have left, and the summary is still owed.
      const outcome = await started.run(new AbortController().signal, () => undefined);
      const written = outcome.status === "complete" && outcome.text.trim() !== "";
      await this.prisma.chatConversation.update({ where: { id: conversationId }, data: written ? { summary: cutToWords(outcome.text, SUMMARY_MAX_WORDS), summarizedThroughId: pending.at(-1)!.id } : {}, select: { id: true } });
      if (chat.campaign && outcome.credits > 0) await this.prisma.campaign.update({ where: { id: chat.campaign.id }, data: { creditsUsed: { increment: outcome.credits } }, select: { id: true } });
      this.logger.info({ event: written ? ChatEvent.summarised : ChatEvent.summarySkipped, accountId, conversationId, status: outcome.status, credits: outcome.credits, messages: pending.length }, written ? "Chat summary written" : "Chat summary not written");
      return written;
    } catch (err) {
      // Refused (no credits, the gate, no provider) or broken: the reply stands, and the summary waits for the next exchange.
      this.logger.warn({ event: ChatEvent.summarySkipped, accountId, conversationId, errorCode: err instanceof AppException ? err.errorCode : "unknown" }, "Chat summary skipped");
      return false;
    } finally {
      await this.redis.del(lock);
    }
  }
}
