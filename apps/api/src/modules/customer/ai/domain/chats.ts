import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { REDIS } from "../../../../infra/redis/redis.module";
import type { TextTurn } from "../../../../infra/providers/ai/text-model.port";
import { FeatureFlags } from "../../../admin/flags/flags.module";
import type { Membership } from "../../accounts/accounts.module";
import { Entitlements } from "../../entitlements/entitlements.module";
import { fitContext } from "./ai-cost-rules";
import { AiRunner } from "./ai-runner";
import { ChatEvent } from "./ai.events";
import { OutputFeedbacks } from "./output-feedback";
import type { ChatConversationDetailDto, ChatConversationDto, ChatListDto, ChatMessageDto } from "./chat.dto";

/** A reply writes at most this many tokens. */
export const MAX_REPLY_TOKENS = 1_024;
/** Earlier messages sent with a new one, in tokens (estimated); older ones drop off. */
const MAX_CONTEXT_TOKENS = 6_000;
const LIST_LIMIT = 100;
const TITLE_LENGTH = 80;
/** One reply at a time per conversation; the lock outlives the longest reply. */
const REPLY_LOCK_MS = 10 * 60 * 1000;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such conversation in this workspace");
const closed = () => new AppException(ErrorCode.ai_chat_closed, HttpStatus.FORBIDDEN, "Chat is off (flag ai_chat)");

const titleOf = (content: string) => {
  const line = content.replace(/\s+/g, " ").trim();
  return line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH - 1)}…` : line;
};

type MessageRow = { id: string; role: "user" | "assistant"; content: string; status: "complete" | "stopped" | "failed"; credits: number | null; createdAt: Date; author: { name: string } | null };

const toMessage = (row: MessageRow): ChatMessageDto => ({
  id: row.id,
  role: row.role,
  content: row.content,
  status: row.status,
  authorName: row.author?.name ?? null,
  credits: row.credits,
  feedback: null,
  createdAt: row.createdAt,
});

const messageSelect = { id: true, role: true, content: true, status: true, credits: true, createdAt: true, author: { select: { name: true } } } as const;
const conversationSelect = { id: true, title: true, createdAt: true, updatedAt: true } as const;

/** A reply that can run: refusals already checked and credits held. */
export interface StartedReply {
  run(signal: AbortSignal, onText: (text: string) => void): Promise<ChatMessageDto>;
}

/**
 * The workspace chat (docs/features/ai-and-chat.md): conversations per workspace, saved; every
 * reply is an AI action through AiRunner, charged by what it really cost.
 */
@Injectable()
export class Chats {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runner: AiRunner,
    private readonly feedback: OutputFeedbacks,
    private readonly flags: FeatureFlags,
    private readonly entitlements: Entitlements,
    private readonly clock: Clock,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Chats.name);
  }

  async list(workspaceId: string): Promise<ChatListDto> {
    const [open, available, conversations] = await Promise.all([
      this.flags.isEnabled("ai_chat"),
      this.runner.available(),
      this.prisma.chatConversation.findMany({ where: { workspaceId }, orderBy: { updatedAt: "desc" }, take: LIST_LIMIT, select: conversationSelect }),
    ]);
    return { replies: !open ? "closed" : available ? "open" : "unavailable", conversations };
  }

  /** With the reader's own rating on each reply. */
  async get(workspaceId: string, conversationId: string, userId: string): Promise<ChatConversationDetailDto> {
    const conversation = await this.prisma.chatConversation.findFirst({ where: { id: conversationId, workspaceId }, select: { ...conversationSelect, messages: { orderBy: { createdAt: "asc" }, select: messageSelect } } });
    if (!conversation) throw notFound();
    const { messages, ...rest } = conversation;
    const mine = await this.feedback.mineOnChatReplies(userId, messages.filter((message) => message.role === "assistant").map((message) => message.id));
    return { conversation: rest, messages: messages.map((row) => ({ ...toMessage(row), feedback: mine.get(row.id) ?? null })) };
  }

  /** A new conversation with its first message; the reply is asked for next. */
  async start(caller: Membership, userId: string, content: string): Promise<ChatConversationDto> {
    await this.assertCanWrite(caller.accountId);
    const now = this.clock.now();
    const conversation = await this.prisma.chatConversation.create({
      data: { workspaceId: caller.workspaceId!, title: titleOf(content), createdById: userId, createdAt: now, updatedAt: now, messages: { create: { role: "user", content, authorId: userId, createdAt: now } } },
      select: conversationSelect,
    });
    this.logger.info({ event: ChatEvent.conversationStarted, accountId: caller.accountId, workspaceId: caller.workspaceId, conversationId: conversation.id }, "Conversation started");
    return conversation;
  }

  /** A message in a conversation; the reply is asked for next. */
  async send(caller: Membership, userId: string, conversationId: string, content: string): Promise<ChatMessageDto> {
    await this.assertCanWrite(caller.accountId);
    await this.find(caller.workspaceId!, conversationId);
    const now = this.clock.now();
    const [message] = await this.prisma.$transaction([
      this.prisma.chatMessage.create({ data: { conversationId, role: "user", content, authorId: userId, createdAt: now }, select: messageSelect }),
      this.prisma.chatConversation.update({ where: { id: conversationId }, data: { updatedAt: now }, select: { id: true } }),
    ]);
    return toMessage(message);
  }

  /** Deleted with its messages: by who started it, or the owner and admins. */
  async remove(caller: Membership, userId: string, conversationId: string): Promise<void> {
    const conversation = await this.find(caller.workspaceId!, conversationId);
    if (caller.role === "member" && conversation.createdById !== userId) throw new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Only who started it, or the owner and admins, delete a conversation");
    await this.prisma.chatConversation.delete({ where: { id: conversationId } });
    this.logger.info({ event: ChatEvent.conversationDeleted, accountId: caller.accountId, conversationId }, "Conversation deleted");
  }

  /**
   * Prepares the reply to the conversation's last message: refused with `ai_chat_closed`,
   * `plan_required`, `ai_unavailable`, `credits_exhausted`, `chat_reply_running` or
   * `chat_nothing_to_answer` before anything streams. `run` streams it, then saves it.
   */
  async reply(caller: Membership, conversationId: string): Promise<StartedReply> {
    const workspaceId = caller.workspaceId!;
    await this.assertCanWrite(caller.accountId);
    await this.find(workspaceId, conversationId);
    const { name: workspaceName } = await this.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { name: true } });
    const lock = `chat-reply:${conversationId}`;
    if ((await this.redis.set(lock, "1", "PX", REPLY_LOCK_MS, "NX")) !== "OK") throw new AppException(ErrorCode.chat_reply_running, HttpStatus.CONFLICT, "A reply is already running");
    try {
      const history = await this.prisma.chatMessage.findMany({ where: { conversationId, NOT: { role: "assistant", status: "failed" } }, orderBy: { createdAt: "asc" }, select: { role: true, content: true } });
      if (history.at(-1)?.role !== "user") throw new AppException(ErrorCode.chat_nothing_to_answer, HttpStatus.CONFLICT, "The last message is not the person's");
      const system: TextTurn = {
        role: "system",
        content: `You are part of the marketing team of the business "${workspaceName}". Be clear, practical and brief. Reply in the language of the last message.`,
      };
      const turns = fitContext(system, history.map((m) => ({ role: m.role, content: m.content })), MAX_CONTEXT_TOKENS);
      // People come back to a chat within the hour, so its system turn is worth keeping in the provider's cache.
      const started = await this.runner.start({ accountId: caller.accountId, workspaceId, action: "chat.reply", turns, maxOutputTokens: MAX_REPLY_TOKENS, cache: "1h" });
      return {
        run: async (signal, onText) => {
          try {
            const outcome = await started.run(signal, onText);
            const now = this.clock.now();
            const [message] = await this.prisma.$transaction([
              this.prisma.chatMessage.create({
                data: {
                  conversationId,
                  role: "assistant",
                  content: outcome.text,
                  status: outcome.status,
                  credits: outcome.credits,
                  costMicroUsd: outcome.costMicroUsd,
                  inputTokens: outcome.inputTokens,
                  outputTokens: outcome.outputTokens,
                  provider: outcome.provider,
                  model: outcome.model,
                  createdAt: now,
                },
                select: messageSelect,
              }),
              this.prisma.chatConversation.update({ where: { id: conversationId }, data: { updatedAt: now }, select: { id: true } }),
            ]);
            this.logger.info({ event: ChatEvent.replied, accountId: caller.accountId, conversationId, status: outcome.status, credits: outcome.credits }, "Chat replied");
            return toMessage(message);
          } finally {
            await this.redis.del(lock);
          }
        },
      };
    } catch (error) {
      await this.redis.del(lock);
      throw error;
    }
  }

  private async assertCanWrite(accountId: string): Promise<void> {
    if (!(await this.flags.isEnabled("ai_chat"))) throw closed();
    await this.entitlements.assertPlan(accountId);
  }

  private async find(workspaceId: string, conversationId: string) {
    const conversation = await this.prisma.chatConversation.findFirst({ where: { id: conversationId, workspaceId }, select: { id: true, createdById: true } });
    if (!conversation) throw notFound();
    return conversation;
  }
}
