import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { Briefs } from "@/modules/core/brief/brief.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { Files } from "@/modules/core/files/files.module";
import { fitContext } from "./ai-cost-rules";
import { AiRunner } from "./ai-runner";
import { ChatEvent } from "./ai.events";
import { campaignContext, CHAT_ROLE, chatSystemTurn, chatWindow, REPLY_ACTION } from "./campaign-rules";
import { CampaignSummaries } from "./campaign-summaries";
import { OutputFeedbacks } from "./output-feedback";
import { splitChoices } from "./reply-choices";
import type { ChatConversationDetailDto, ChatMessageDto } from "./chat.dto";

/** A reply writes at most this many tokens. */
export const MAX_REPLY_TOKENS = 1_024;
/** The most a reply's input may take, in tokens (estimated): the brief (under 2,500 at every cap) and the messages read; the oldest of those drop off first. */
const MAX_CONTEXT_TOKENS = 9_000;
/** One reply at a time per conversation; the lock outlives the longest reply. */
const REPLY_LOCK_MS = 10 * 60 * 1000;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such conversation in this workspace");
const closed = () => new AppException(ErrorCode.ai_chat_closed, HttpStatus.FORBIDDEN, "Chat is off (flag ai_chat)");

const linksOf = (fileIds: string[]) => fileIds.map((fileId, position) => ({ fileId, position }));

/** Said to the model on the message whose pictures are sent, so it knows which message they came with. */
const PICTURES_NOTE = "\n\n[The pictures sent with this request came with this message.]";

type MessageRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "complete" | "stopped" | "failed";
  credits: number | null;
  createdAt: Date;
  author: { name: string } | null;
  files: Array<{ fileId: string | null; file: { originalName: string | null } | null }>;
};

/** A complete reply's closing options are answered apart from its text; the row keeps them, so the model reads its own question. */
const shown = (row: MessageRow) => (row.role === "assistant" && row.status === "complete" ? splitChoices(row.content) : { text: row.content, choices: [] });

const toMessage = (row: MessageRow): ChatMessageDto => ({
  id: row.id,
  role: row.role,
  content: shown(row).text,
  choices: shown(row).choices,
  pictures: row.files.map((link) => ({ fileId: link.fileId, name: link.file?.originalName ?? null })),
  status: row.status,
  authorName: row.author?.name ?? null,
  credits: row.credits,
  feedback: null,
  createdAt: row.createdAt,
});

const messageSelect = {
  id: true,
  role: true,
  content: true,
  status: true,
  credits: true,
  createdAt: true,
  author: { select: { name: true } },
  files: { orderBy: { position: "asc" }, select: { fileId: true, file: { select: { originalName: true } } } },
} as const;
const conversationSelect = { id: true, title: true, createdAt: true, updatedAt: true } as const;

/** A reply that can run: refusals already checked and credits held. */
export interface StartedReply {
  run(signal: AbortSignal, onText: (text: string) => void): Promise<ChatMessageDto>;
  /** What follows a saved reply and never fails it: the campaign's working summary. */
  settle(): Promise<void>;
}

/**
 * A campaign's chat (docs/features/ai-and-chat.md): its messages, saved; every reply is an AI
 * action through AiRunner, charged by what it really cost. The model reads the workspace's brief,
 * the campaign's goal and working summary, and the latest messages.
 */
@Injectable()
export class Chats {
  constructor(
    private readonly entitlements: Entitlements,
    private readonly prisma: PrismaService,
    private readonly runner: AiRunner,
    private readonly feedback: OutputFeedbacks,
    private readonly files: Files,
    private readonly briefs: Briefs,
    private readonly summaries: CampaignSummaries,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Chats.name);
  }

  /** With the reader's own rating on each reply. */
  async get(workspaceId: string, conversationId: string, userId: string): Promise<ChatConversationDetailDto> {
    const conversation = await this.prisma.chatConversation.findFirst({ where: { id: conversationId, workspaceId }, select: { ...conversationSelect, messages: { orderBy: { createdAt: "asc" }, select: messageSelect } } });
    if (!conversation) throw notFound();
    const { messages, ...rest } = conversation;
    const mine = await this.feedback.mine(workspaceId, userId, "chat_reply", messages.filter((message) => message.role === "assistant").map((message) => message.id));
    return { conversation: rest, messages: messages.map((row) => ({ ...toMessage(row), feedback: mine.get(row.id) ?? null })) };
  }

  /** A message in a conversation; the reply is asked for next. */
  async send(caller: Membership, userId: string, conversationId: string, content: string, fileIds: string[] = []): Promise<ChatMessageDto> {
    await this.assertCanWrite();
    await this.find(caller.workspaceId!, conversationId);
    await this.assertPictures(caller.workspaceId!, fileIds);
    const now = this.clock.now();
    const [message] = await this.prisma.$transaction([
      this.prisma.chatMessage.create({ data: { conversationId, role: "user", content, authorId: userId, createdAt: now, files: { create: linksOf(fileIds) } }, select: messageSelect }),
      this.prisma.chatConversation.update({ where: { id: conversationId }, data: { updatedAt: now, campaign: { update: { updatedAt: now } } }, select: { id: true } }),
    ]);
    return toMessage(message);
  }

  /**
   * Prepares the reply to the conversation's last message: refused with `ai_chat_closed`,
   * `brief_incomplete`, `plan_required`, `ai_unavailable`, `credits_exhausted`, `chat_reply_running` or
   * `chat_nothing_to_answer` before anything streams. `run` streams it, then saves it.
   */
  async reply(caller: Membership, conversationId: string): Promise<StartedReply> {
    await this.entitlements.requireMarketing(caller.accountId);
    const workspaceId = caller.workspaceId!;
    await this.assertCanWrite();
    const { campaign } = await this.find(workspaceId, conversationId);
    // Throws `brief_incomplete`: every reply starts from the brief.
    const brief = await this.briefs.compiled(workspaceId);
    const lock = `chat-reply:${conversationId}`;
    if ((await this.redis.set(lock, "1", "PX", REPLY_LOCK_MS, "NX")) !== "OK") throw new AppException(ErrorCode.chat_reply_running, HttpStatus.CONFLICT, "A reply is already running");
    try {
      const history = await this.prisma.chatMessage.findMany({ where: { conversationId, NOT: { role: "assistant", status: "failed" } }, orderBy: { createdAt: "asc" }, select: { id: true, role: true, content: true, files: { where: { fileId: { not: null } }, orderBy: { position: "asc" }, select: { fileId: true } } } });
      if (history.at(-1)?.role !== "user") throw new AppException(ErrorCode.chat_nothing_to_answer, HttpStatus.CONFLICT, "The last message is not the person's");
      // The model reads the pictures of the latest message that has any, so a follow-up question can still be about them.
      const withPictures = history.findLast((m) => m.files.length > 0);
      const images = withPictures ? await this.picturesOf(workspaceId, withPictures.files.map((link) => link.fileId!)) : [];
      // The model reads the latest messages; the older ones reach it through the working summary.
      const read = chatWindow(history).window.map((m): TextTurn => ({ role: m.role, content: images.length > 0 && m.id === withPictures?.id ? m.content + PICTURES_NOTE : m.content }));
      const fitted = fitContext(chatSystemTurn(brief), read, MAX_CONTEXT_TOKENS);
      // What is read starts at a message the person wrote, also when the oldest dropped off to fit.
      while (fitted[1]?.role === "assistant" && fitted.length > 2) fitted.splice(1, 1);
      const [system, ...kept] = fitted;
      // The goal and the summary change, so they are a turn of their own and the system turn stays the same from call to call.
      const turns = [system!, campaignContext(campaign.goal, campaign.summary), ...kept];
      // People come back to a chat within the hour, so its system turn is worth keeping in the provider's cache.
      const started = await this.runner.start({ accountId: caller.accountId, workspaceId, action: REPLY_ACTION, role: CHAT_ROLE, turns, maxOutputTokens: MAX_REPLY_TOKENS, cache: "1h", ...(images.length > 0 ? { images } : {}) });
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
              this.prisma.campaign.update({ where: { id: campaign.id }, data: { updatedAt: now, creditsUsed: { increment: outcome.credits } }, select: { id: true } }),
            ]);
            this.logger.info({ event: ChatEvent.replied, accountId: caller.accountId, conversationId, status: outcome.status, credits: outcome.credits }, "Chat replied");
            return toMessage(message);
          } finally {
            await this.redis.del(lock);
          }
        },
        settle: () => this.summaries.bringUpToDate(caller.accountId, workspaceId, campaign.id),
      };
    } catch (error) {
      await this.redis.del(lock);
      throw error;
    }
  }

  /**
   * What may be sent with a message: pictures of this workspace, and only while the model in use
   * reads pictures, so nobody attaches one that would then refuse every reply.
   */
  private async assertPictures(workspaceId: string, fileIds: string[]): Promise<void> {
    if (fileIds.length === 0) return;
    const found = await this.files.picturesAmong(workspaceId, fileIds);
    if (found.size !== fileIds.length) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Not a picture of this workspace", [{ field: "fileIds", rule: "exists" }]);
    if ((await this.runner.readsImages()) === false) throw new AppException(ErrorCode.chat_pictures_unsupported, HttpStatus.CONFLICT, "The model in use does not read pictures");
  }

  /** The bytes of a message's pictures. One deleted since, or that storage no longer has, is left out. */
  private async picturesOf(workspaceId: string, fileIds: string[]): Promise<Buffer[]> {
    const read = await Promise.all(fileIds.map((fileId) => this.files.pictureBytes(workspaceId, fileId)));
    return read.flatMap((picture) => (picture ? [picture.bytes] : []));
  }

  private async assertCanWrite(): Promise<void> {
    if (!(await this.flags.isEnabled("ai_chat"))) throw closed();
  }

  private async find(workspaceId: string, conversationId: string) {
    const conversation = await this.prisma.chatConversation.findFirst({ where: { id: conversationId, workspaceId }, select: { id: true, campaign: { select: { id: true, goal: true, summary: true } } } });
    if (!conversation) throw notFound();
    return conversation;
  }
}
