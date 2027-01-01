import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { Briefs } from "@/modules/core/brief/brief.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { manages, type Membership } from "@/modules/core/accounts/accounts.module";
import { Files } from "@/modules/core/files/files.module";
import { Realtime } from "@/modules/core/realtime/realtime.module";
import { estimateTokens, fitContext } from "./ai-cost-rules";
import { AiRunner } from "./ai-runner";
import { ChatEvent } from "./ai.events";
import { type ReadProposal } from "./proposals";
import { correctionTurn, type Dropped, droppedForLog } from "./dropped-rules";
import { MediaRunner } from "./media-runner";
import { briefApart, campaignContext, earlierPictures, CHAT_PAGE, PICTURE_ACTION, PICTURE_WORDS_TOKENS, pictureTurns, PICTURES_NOTE, PROPOSE_NOTE, withPictureWords, CHAT_ROLE, chatContext, chatSystemTurn, mayDelete, messageTime, readWindow, REPLY_ACTION, replyLanguageNote, replyTime, SAID, titleOf } from "./chat-rules";
import { Campaigns } from "./campaigns";
import { ChatSummaries } from "./chat-summaries";
import { OutputFeedbacks } from "./output-feedback";
import { kindBeingWritten, PROPOSAL_FENCE, proposalNote, showable, splitProposals } from "./proposal-rules";
import { ProposalKinds } from "./proposal-kinds";
import { Proposals } from "./proposals";
import { foundTurn, type ReadAsk, READ_ROUNDS, readingNote, readsIn, readStart, toldQuery, withoutReads } from "./reading-rules";
import { asksWithoutChoices, choicesTurn, choiceStart, splitChoices, withChoices } from "./reply-choices";
import { RunningReplies } from "./running-replies";
import { WORK_KIND } from "./work-rules";
import { WaitingWork } from "./waiting-work";
import { WorkspaceReaders } from "./workspace-readers";
import type { Prisma } from "@/generated/prisma/client";
import type { ChatConversationDetailDto, ChatConversationDto, ChatListDto, ChatMessageDto, ChatReadDto } from "./chat.dto";

/** A reply writes at most this many tokens: room for a few lines of ideas and a work of several items, a full campaign among them, which since 2026-12-25 carries its direction and a brief per task (a set of pictures, a storyboard, a page's sections: about 2,400 tokens of JSON at their caps, more in Arabic), so 4,096 where 2,048 held a campaign of bare tasks. Only what is written is charged. */
export const MAX_REPLY_TOKENS = 4_096;
/**
 * The most a reply's input may take, in tokens (estimated high, `estimateTokens`, as every
 * number here): what the Team chat is told (its instructions, how to read the workspace and every
 * kind of work it may propose), the brief, and the messages read; the oldest of those drop off
 * first. Measured 2026-12-26: about 10,100 told with every kind offered; a usual brief is about
 * 1,000, one at every cap about 4,400 in English and 10,000 in Arabic. So the messages have about
 * 6,900 at the worst and about 15,900 with a usual brief. At 9,000, and later at 20,000, the
 * instructions and the brief had grown to fill it, so only the last message was read. What the chat is told must not grow by more than a few
 * hundred without this number. Not counted here: the turn between the two (today's date, about 100;
 * what waits for the person, a line a kind, under 300; the goal, the summary and the earlier pictures), which each have their own cap.
 */
const MAX_CONTEXT_TOKENS = 27_000;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such conversation in this workspace");
const closed = () => new AppException(ErrorCode.ai_chat_closed, HttpStatus.FORBIDDEN, "Chat is off (flag ai_chat)");

const linksOf = (fileIds: string[]) => fileIds.map((fileId, position) => ({ fileId, position }));

type MessageRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "complete" | "stopped" | "failed";
  credits: number | null;
  createdAt: Date;
  authorId: string | null;
  author: { name: string } | null;
  files: Array<{ fileId: string | null; file: { originalName: string | null } | null }>;
};

/** A complete reply's closing options are answered apart from its text; the row keeps them, so the model reads its own question. */
const shown = (row: MessageRow) => (row.role === "assistant" && row.status === "complete" ? splitChoices(row.content) : { text: row.content, choices: [] });

/** A message as `userId` reads it. */
const toMessage = (row: MessageRow, userId: string | null): ChatMessageDto => ({
  id: row.id,
  role: row.role,
  content: shown(row).text,
  choices: shown(row).choices,
  pictures: row.files.map((link) => ({ fileId: link.fileId, name: link.file?.originalName ?? null })),
  status: row.status,
  authorName: row.author?.name ?? null,
  mine: row.authorId !== null && row.authorId === userId,
  credits: row.credits,
  feedback: null,
  proposals: [],
  createdAt: row.createdAt,
});

const messageSelect = {
  id: true,
  role: true,
  content: true,
  status: true,
  credits: true,
  createdAt: true,
  authorId: true,
  author: { select: { name: true } },
  files: { orderBy: { position: "asc" }, select: { fileId: true, file: { select: { originalName: true } } } },
} as const;
/** The pictures the person sent in a chat, by file id: the only ones a proposal of it may name. */
const sentIn = (messages: ReadonlyArray<{ role: string; files: ReadonlyArray<{ fileId: string | null }> }>): Set<string> => new Set(messages.filter((message) => message.role === "user").flatMap((message) => message.files.flatMap((file) => (file.fileId ? [file.fileId] : []))));
const conversationSelect = { id: true, title: true, campaignId: true, summary: true, compactedAt: true, createdById: true, createdAt: true, updatedAt: true } as const;
type ConversationRow = Prisma.ChatConversationGetPayload<{ select: typeof conversationSelect }>;
/** Who started it, or the owner and admins, rename and delete a chat; a campaign's chat goes with its campaign. */
const mayEdit = (row: Pick<ConversationRow, "campaignId" | "createdById">, caller: Membership, userId: string): boolean => row.campaignId === null && mayDelete(caller.role, row.createdById, userId);
const toConversation = ({ createdById, ...row }: ConversationRow, caller: Membership, userId: string): ChatConversationDto => ({ ...row, canEdit: mayEdit({ ...row, createdById }, caller, userId) });
const encodeCursor = (at: Date, id: string) => Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");
const decodeCursor = (cursor: string | undefined): { at: Date; id: string } | null => {
  if (!cursor) return null;
  const [at, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const when = new Date(at ?? "");
  return id && !Number.isNaN(when.getTime()) ? { at: when, id } : null;
};
const refusedEdit = () => new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Only who started a chat, or the owner and admins, change it; a campaign's chat goes with its campaign");
/** Holds a chat until the transaction ends, so what is written in it at the same moment is kept one after the other. Refused with `not_found` once it is deleted. */
async function hold(tx: Prisma.TransactionClient, conversationId: string): Promise<void> {
  const rows = await tx.$queryRaw<unknown[]>`SELECT id FROM chat_conversations WHERE id = ${conversationId}::uuid FOR UPDATE`;
  if (rows.length === 0) throw notFound();
}

/** A reply that can run: refusals already checked and credits held. */
export interface StartedReply {
  /**
   * Writes it, whether or not anybody still listens, and answers it as it was saved; `stop` ends
   * it early. `onReading`: the Team chat is reading these parts of the workspace before it answers.
   * `onPreparing`: its words are written and the work that goes with them is being, told again with
   * each part's kind as it is reached.
   */
  run(onText: (text: string) => void, onReading?: (reads: ChatReadDto[]) => void, onPreparing?: (kind: string | null) => void): Promise<ChatMessageDto>;
}

/** What calls to the AI used, added up over the calls of one reply. */
interface Spent {
  credits: number;
  costMicroUsd: number;
  inputTokens: number;
  outputTokens: number;
}
const nothingSpent = (): Spent => ({ credits: 0, costMicroUsd: 0, inputTokens: 0, outputTokens: 0 });
const addSpent = (to: Spent, { credits, costMicroUsd, inputTokens, outputTokens }: Spent): void => {
  to.credits += credits;
  to.costMicroUsd += costMicroUsd;
  to.inputTokens += inputTokens;
  to.outputTokens += outputTokens;
};

/**
 * A campaign's chat (docs/features/ai-and-chat.md): its messages, saved; every reply is an AI
 * action through AiRunner, charged by what it really cost. The model reads the workspace's brief,
 * the campaign's goal and working summary, and the latest messages.
 */
@Injectable()
export class Chats {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runner: AiRunner,
    private readonly feedback: OutputFeedbacks,
    private readonly files: Files,
    private readonly briefs: Briefs,
    private readonly summaries: ChatSummaries,
    private readonly campaigns: Campaigns,
    private readonly readers: WorkspaceReaders,
    private readonly kinds: ProposalKinds,
    private readonly proposals: Proposals,
    private readonly waiting: WaitingWork,
    private readonly media: MediaRunner,
    private readonly flags: FeatureFlags,
    private readonly running: RunningReplies,
    private readonly realtime: Realtime,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Chats.name);
  }

  /**
   * The workspace's chats, newest first (docs/features/ai-and-chat.md, Chats): everyone who can
   * open the workspace sees them all. `q` narrows them by name.
   */
  async list(caller: Membership, userId: string, query: { q?: string; cursor?: string }): Promise<ChatListDto> {
    const workspaceId = caller.workspaceId!;
    const cursor = decodeCursor(query.cursor);
    const words = (query.q ?? "").trim().split(/\s+/).filter(Boolean);
    const rows = await this.prisma.chatConversation.findMany({
      where: {
        workspaceId,
        AND: [...words.map((word) => ({ title: { contains: word, mode: "insensitive" as const } })), ...(cursor ? [{ OR: [{ updatedAt: { lt: cursor.at } }, { updatedAt: cursor.at, id: { lt: cursor.id } }] }] : [])],
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: CHAT_PAGE + 1,
      select: conversationSelect,
    });
    const page = rows.slice(0, CHAT_PAGE);
    const last = page.at(-1);
    return { ...(await this.campaigns.access(workspaceId)), items: page.map((row) => toConversation(row, caller, userId)), nextCursor: rows.length > CHAT_PAGE && last ? encodeCursor(last.updatedAt, last.id) : null };
  }

  /** A new chat about nothing in particular, with its first message; the reply is asked for next. Refused like a message, and with `brief_incomplete` until the workspace is prepared. */
  async start(caller: Membership, userId: string, content: string, fileIds: string[] = []): Promise<ChatConversationDetailDto> {
    const workspaceId = caller.workspaceId!;
    await this.assertCanWrite();
    // Throws `brief_incomplete`: a chat nobody can answer is not started.
    await this.briefs.compiled(workspaceId);
    await this.assertPictures(workspaceId, fileIds);
    const now = this.clock.now();
    const row = await this.prisma.chatConversation.create({
      data: { workspaceId, title: titleOf(content), createdById: userId, createdAt: now, updatedAt: now, messages: { create: { role: "user", content, authorId: userId, createdAt: now, files: { create: linksOf(fileIds) } } } },
      select: { id: true },
    });
    this.logger.info({ event: ChatEvent.started, accountId: caller.accountId, workspaceId, conversationId: row.id, pictures: fileIds.length }, "Chat started");
    this.realtime.teamChatChanged(workspaceId, row.id);
    return this.get(caller, row.id, userId);
  }

  async rename(caller: Membership, userId: string, conversationId: string, title: string): Promise<ChatConversationDto> {
    const row = await this.editable(caller, userId, conversationId);
    const saved = await this.prisma.chatConversation.update({ where: { id: row.id }, data: { title }, select: conversationSelect });
    return toConversation(saved, caller, userId);
  }

  /** Deleted with its messages. What the team made from it stays; a reply being written in it is stopped. */
  async remove(caller: Membership, userId: string, conversationId: string): Promise<void> {
    const row = await this.editable(caller, userId, conversationId);
    await this.running.stop(row.id);
    await this.prisma.chatConversation.delete({ where: { id: row.id } });
    this.logger.info({ event: ChatEvent.deleted, accountId: caller.accountId, workspaceId: caller.workspaceId, conversationId, actorId: userId }, "Chat deleted");
  }

  private async editable(caller: Membership, userId: string, conversationId: string) {
    const row = await this.prisma.chatConversation.findFirst({ where: { id: conversationId, workspaceId: caller.workspaceId! }, select: { id: true, campaignId: true, createdById: true } });
    if (!row) throw notFound();
    if (!mayEdit(row, caller, userId)) throw refusedEdit();
    return row;
  }

  /** With the reader's own rating on each reply. */
  async get(caller: Membership, conversationId: string, userId: string): Promise<ChatConversationDetailDto> {
    const workspaceId = caller.workspaceId!;
    const read = () => this.prisma.chatConversation.findFirst({ where: { id: conversationId, workspaceId }, select: { ...conversationSelect, messages: { orderBy: { createdAt: "asc" }, select: messageSelect } } });
    let conversation = await read();
    if (!conversation) throw notFound();
    // An older reply that still shows a proposal's JSON becomes its card (Proposals.adoptWritten).
    if (await this.proposals.adoptWritten(workspaceId, conversation.messages.filter((message) => message.role === "assistant" && message.status === "complete"), sentIn(conversation.messages))) conversation = (await read()) ?? conversation;
    const { messages, ...rest } = conversation;
    const mine = await this.feedback.mine(workspaceId, userId, "chat_reply", messages.filter((message) => message.role === "assistant").map((message) => message.id));
    const proposed = await this.proposals.ofMessages(caller, messages.filter((message) => message.role === "assistant").map((message) => message.id));
    return { conversation: toConversation(rest, caller, userId), messages: messages.map((row) => ({ ...toMessage(row, userId), feedback: mine.get(row.id) ?? null, proposals: proposed.get(row.id) ?? [] })), replying: await this.running.isRunning(conversationId) };
  }

  /** A message in a conversation; the reply is asked for next. */
  async send(caller: Membership, userId: string, conversationId: string, content: string, fileIds: string[] = []): Promise<ChatMessageDto> {
    await this.assertCanWrite();
    await this.find(caller.workspaceId!, conversationId);
    await this.assertPictures(caller.workspaceId!, fileIds);
    const message = await this.prisma.$transaction(async (tx) => {
      await hold(tx, conversationId);
      const last = await tx.chatMessage.findFirst({ where: { conversationId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
      const now = this.clock.now();
      const saved = await tx.chatMessage.create({ data: { conversationId, role: "user", content, authorId: userId, createdAt: messageTime(now, last?.createdAt ?? null), files: { create: linksOf(fileIds) } }, select: messageSelect });
      await tx.chatConversation.update({ where: { id: conversationId }, data: { updatedAt: now }, select: { id: true } });
      // A campaign's chat moves its campaign up the list too.
      await tx.campaign.updateMany({ where: { conversation: { id: conversationId } }, data: { updatedAt: now } });
      return saved;
    });
    this.realtime.teamChatChanged(caller.workspaceId!, conversationId);
    return toMessage(message, userId);
  }

  /** Stops the reply being written in a chat, whoever asked for it: what was written so far is saved as `stopped`, and charged. Nothing happens when none is. */
  async stop(caller: Membership, userId: string, conversationId: string): Promise<void> {
    await this.find(caller.workspaceId!, conversationId);
    if (await this.running.stop(conversationId)) this.logger.info({ event: ChatEvent.replyStopped, accountId: caller.accountId, conversationId, actorId: userId }, "Chat reply stopped");
  }

  /**
   * Prepares the reply to the conversation's last message: refused with `ai_chat_closed`,
   * `brief_incomplete`, `plan_required`, `ai_unavailable`, `credits_exhausted`, `chat_reply_running` or
   * `chat_nothing_to_answer` before anything streams. `run` streams it, then saves it: it belongs to
   * the chat, so it goes on when nobody listens any more, until it is done or stopped (`stop`).
   */
  async reply(caller: Membership, conversationId: string): Promise<StartedReply> {
    const workspaceId = caller.workspaceId!;
    await this.assertCanWrite();
    const { campaign, summary, summarizedThroughId } = await this.find(workspaceId, conversationId);
    // Throws `brief_incomplete`: every reply starts from the brief.
    const brief = await this.briefs.compiled(workspaceId);
    const running = await this.running.begin(conversationId);
    if (!running) throw new AppException(ErrorCode.chat_reply_running, HttpStatus.CONFLICT, "A reply is already running");
    this.realtime.teamChatChanged(workspaceId, conversationId);
    try {
      const history = await this.prisma.chatMessage.findMany({ where: { conversationId, ...SAID }, orderBy: { createdAt: "asc" }, select: { id: true, role: true, content: true, createdAt: true, files: { orderBy: { position: "asc" }, select: { id: true, fileId: true, description: true } } } });
      const last = history.at(-1);
      if (last?.role !== "user") throw new AppException(ErrorCode.chat_nothing_to_answer, HttpStatus.CONFLICT, "The last message is not the person's");
      // A picture is read into words once, the first time the team answers after it was sent; from then on its words are read in its place (plan 15).
      const { words, spent: spentReading } = await this.pictureWords(caller.accountId, workspaceId, history.flatMap((m) => m.files), running.signal);
      // What it may propose (proposal-rules.ts): the work the person confirms, done by the module whose it is.
      const offered = await this.kinds.told(workspaceId);
      const proposing = proposalNote(offered);
      // Said with the person's latest message: to propose the work it asks for, and in the language of that message.
      const language = [proposing ? PROPOSE_NOTE : "", replyLanguageNote(history.filter((m) => m.role === "user").map((m) => m.content))].filter(Boolean).join("\n");
      // The model reads the latest messages and those no summary holds yet; the older ones reach it through the working summary.
      const read = readWindow(history, summarizedThroughId).map((m, index, all): TextTurn => ({ role: m.role, content: [withPictureWords(m.content, m.files.map((file) => ({ fileId: file.fileId, words: words.get(file.id) ?? file.description }))), index === all.length - 1 ? language : ""].filter(Boolean).join("\n\n") }));
      // What the person may read, the Team chat may read for them (reading-rules.ts): never more.
      const asker = { workspaceId, accountId: caller.accountId, managesMoney: manages(caller.role) };
      const readers = this.readers.for(asker);
      // How a block of it may open: held back from what streams, and taken off what is shown.
      const kinds = await this.proposals.fences();
      // Music and a voiceover are offered only while a model is chosen for each.
      const { music, voices } = await this.media.soundOptions();
      // Said after the system turn, so that one is the same for every business and shared in the provider's cache; it counts in what the input may take all the same.
      const apart = briefApart(brief);
      const fitted = fitContext(chatSystemTurn(apart ? "" : brief, [readingNote(readers), proposing, PICTURES_NOTE].filter(Boolean).join("\n"), { music, voice: voices.length > 0 }), read, MAX_CONTEXT_TOKENS - (apart ? estimateTokens(brief) : 0));
      // What is read starts at a message the person wrote, also when the oldest dropped off to fit.
      while (fitted[1]?.role === "assistant" && fitted.length > 2) fitted.splice(1, 1);
      const [system, ...kept] = fitted;
      // The goal and the summary change, so they are a turn of their own and the system turn stays the same from call to call.
      // What day it is and what the chat is about: its campaign's goal, the summary of what left the window, and the pictures sent in what left it. The latest messages follow.
      // A picture sent before the messages read is told again, with its file id: a reference the person chose is never lost to a long chat.
      const earlier = earlierPictures(history.slice(0, history.length - kept.length).flatMap((m) => (m.role === "user" ? m.files.map((file) => ({ fileId: file.fileId, words: words.get(file.id) ?? file.description })) : [])));
      // What waits for the person's answer, counted by kind and nothing more: so "what's waiting for me?" is answered right, and the list itself is the chat's button.
      const waiting = await this.waiting.told(caller);
      // What became of the work last proposed: only a button confirms it, so the model is told and never supposes.
      const proposed = proposing ? [await this.proposals.told(conversationId), await this.kinds.standing(workspaceId, conversationId)].filter(Boolean).join("\n\n") : "";
      const context = campaign ? campaignContext(this.clock.now(), campaign.goal, summary, earlier, waiting, proposed) : chatContext(this.clock.now(), summary, earlier, waiting, proposed);
      const turns = [system!, apart ? { ...context, content: `${brief}\n\n${context.content}` } : context, ...kept];
      // People come back to a chat within the hour, so its system turn is worth keeping in the provider's cache.
      const ask = (asked: TextTurn[]) => this.runner.start({ accountId: caller.accountId, workspaceId, action: REPLY_ACTION, role: CHAT_ROLE, turns: asked, maxOutputTokens: MAX_REPLY_TOKENS, cache: "1h" });
      // Refused here, before the stream, when it cannot start at all.
      const first = await ask(turns);
      return {
        run: async (onText, onReading, onPreparing) => {
          let message: MessageRow;
          try {
            const sent = sentIn(history);
            // What the team made here and the person approved may be named too, by the kinds that take it (a product's pictures).
            const made = await this.kinds.made(workspaceId, conversationId);
            const outcome = await this.answer({
              conversationId,
              spentBefore: spentReading,
              first,
              ask,
              turns,
              language,
              kinds,
              signal: running.signal,
              onText,
              onReading: (asks) => onReading?.(asks.map((ask) => ({ reader: readers.find((reader) => reader.name.toLowerCase() === ask.name.toLowerCase())?.name ?? ask.name, about: toldQuery(ask.query) }))),
              onPreparing: onPreparing ?? (() => undefined),
              known: new Set(readers.map((reader) => reader.name.toLowerCase())),
              read: (asks) => this.readers.read(asker, asks),
              readWork: (text) => this.proposals.read(workspaceId, splitProposals(text, kinds), sent, made),
            });
            // The proposal block is taken off what is shown, and kept as one card: the work, with the items their kinds read, and what of it could not be.
            const { text: said } = splitProposals(outcome.text, kinds);
            const kept = outcome.status === "complete" ? this.proposals.rowOf(outcome.work) : null;
            message = await this.prisma.$transaction(async (tx) => {
              await hold(tx, conversationId);
              // Written while the reply was: it did not read this one, which stays the last of the chat, still to be answered.
              const unread = await tx.chatMessage.findFirst({ where: { conversationId, role: "user", createdAt: { gt: last.createdAt } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
              const now = this.clock.now();
              const at = replyTime(now, last.createdAt, unread?.createdAt ?? null);
              const saved = await tx.chatMessage.create({
                data: {
                  conversationId,
                  role: "assistant",
                  content: said,
                  ...(kept ? { proposals: { create: { workspaceId, ...kept, createdAt: at } } } : {}),
                  status: outcome.status,
                  credits: outcome.credits,
                  costMicroUsd: outcome.costMicroUsd,
                  inputTokens: outcome.inputTokens,
                  outputTokens: outcome.outputTokens,
                  provider: outcome.provider,
                  model: outcome.model,
                  createdAt: at,
                },
                select: messageSelect,
              });
              await tx.chatConversation.update({ where: { id: conversationId }, data: { updatedAt: now }, select: { id: true } });
              if (campaign) await tx.campaign.update({ where: { id: campaign.id }, data: { updatedAt: now, creditsUsed: { increment: outcome.credits } }, select: { id: true } });
              // The work proposed again replaces the one still open: the chat shows one work to decide on. One that could not be prepared replaces nothing.
              if (kept?.status === "open") await this.proposals.replaceBefore(tx, conversationId, saved.id);
              return saved;
            });
            this.logger.info({ event: ChatEvent.replied, accountId: caller.accountId, conversationId, status: outcome.status, credits: outcome.credits, proposals: kept?.status === "open" ? 1 : 0 }, "Chat replied");
            // The working summary follows the reply, and neither fails it nor makes anyone wait: what no summary holds yet is read whole (`readWindow`).
            void this.running.track(this.summaries.bringUpToDate(caller.accountId, workspaceId, conversationId));
          } finally {
            await running.end();
            this.realtime.teamChatChanged(workspaceId, conversationId);
          }
          return { ...toMessage(message, null), proposals: (await this.proposals.ofMessages(caller, [message.id])).get(message.id) ?? [] };
        },
      };
    } catch (error) {
      await running.end();
      this.realtime.teamChatChanged(workspaceId, conversationId);
      throw error;
    }
  }

  /**
   * One answer, reading first when the Team chat asks to (reading-rules.ts): up to READ_ROUNDS
   * calls, each charged by what it cost. An answer streams as it is written; a reading round is
   * held back and told as `onReading`. When the work an answer proposes could not be read whole
   * (`readWork`), the model is told exactly what is wrong and writes the work again, once and
   * within the same READ_ROUNDS calls (`corrected`); the words the person already has stay. The
   * outcome is the last call's, with every call's credits, cost and tokens added up.
   */
  private async answer(work: {
    conversationId: string;
    /** What reading the pictures cost: part of this reply. */
    spentBefore: Spent;
    first: Awaited<ReturnType<AiRunner["start"]>>;
    ask: (turns: TextTurn[]) => ReturnType<AiRunner["start"]>;
    turns: TextTurn[];
    /** What is said with the latest message, said again after a reading round (`PROPOSE_NOTE`, `replyLanguageNote`). */
    language: string;
    /** The kinds of work that can be proposed now: a block of one is held back from what streams. */
    kinds: readonly string[];
    signal: AbortSignal;
    onText: (text: string) => void;
    onReading: (asks: ReadAsk[]) => void;
    onPreparing: (kind: string | null) => void;
    /** The names it may read by, in small letters. */
    known: ReadonlySet<string>;
    read: (asks: NonNullable<ReturnType<typeof readsIn>>) => ReturnType<WorkspaceReaders["read"]>;
    /** The work an answer proposes, and what of it could not be read; null when it proposes none. */
    readWork: (text: string) => Promise<ReadProposal | null>;
  }) {
    const spent = { ...work.spentBefore };
    /** The part of the work told last; undefined: none yet. */
    let preparing: string | null | undefined;
    const prepare = (kind: string | null) => {
      if (preparing === undefined || (kind !== null && kind !== preparing)) work.onPreparing((preparing = kind));
    };
    let started = work.first;
    let turns = work.turns;
    for (let round = 1; ; round += 1) {
      // Held back while it could still be a read line; once it cannot, what was held goes out and the rest streams.
      let held = "";
      let sent = 0;
      const outcome = await started.run(work.signal, (piece) => {
        held += piece;
        // Shown up to a proposal block, a read line or an option, and nothing that could still start one.
        const block = showable(held, work.kinds);
        const upTo = Math.min(block, readStart(held), choiceStart(held));
        if (upTo > sent) {
          work.onText(held.slice(sent, upTo));
          sent = upTo;
        }
        if (held.startsWith(PROPOSAL_FENCE, block)) prepare(kindBeingWritten(held.slice(block), work.kinds));
      });
      addSpent(spent, outcome);
      const asks = outcome.status === "complete" && round < READ_ROUNDS ? readsIn(outcome.text, work.known, PROPOSAL_FENCE) : null;
      if (!asks || asks.length === 0 || work.signal.aborted) {
        const text = withoutReads(outcome.text);
        const shown = splitProposals(text, work.kinds).text;
        // A short answer never reached the point where it could not be a read line.
        if (sent === 0 && shown) work.onText(splitChoices(shown).text);
        const wrote = outcome.status === "complete" ? await work.readWork(text) : null;
        // It asked to read again when it was to answer, and said nothing else: an empty reply is a failed one, never a silence.
        if (outcome.status === "complete" && shown === "" && !wrote) return { ...outcome, ...spent, text, status: "failed" as const, work: null };
        // It asked and gave nothing to pick from: the answers are written for it, once and within the same READ_ROUNDS calls. Work it proposes has its card's button instead.
        if (!wrote && outcome.status === "complete" && round < READ_ROUNDS && !work.signal.aborted && asksWithoutChoices(shown)) {
          const asked = await this.givenChoices({ ...work, turns: [...turns, { role: "assistant", content: text }], text, spent });
          this.logger.info({ event: ChatEvent.choicesAsked, conversationId: work.conversationId, model: outcome.model, given: asked !== text }, "A reply asked without answers to pick from");
          return { ...outcome, ...spent, text: asked, work: null };
        }
        if (!wrote || wrote.dropped.length === 0) return { ...outcome, ...spent, text, work: wrote };
        // Work left out because it is made on its own was read well: there is nothing to write again for it.
        const again = wrote.dropped.some((each) => each.part !== "apart") && round < READ_ROUNDS && !work.signal.aborted;
        if (again) prepare(null);
        const kept = again ? await this.corrected({ ...work, turns: [...turns, { role: "assistant", content: outcome.text }], wrote, spent }) : wrote;
        this.logger.warn({ event: ChatEvent.workUnread, conversationId: work.conversationId, model: outcome.model, unread: droppedForLog(wrote.dropped), asked: again, left: droppedForLog(kept.dropped), items: kept.items.length }, "Part of the work a reply proposed could not be read");
        return { ...outcome, ...spent, text, work: kept };
      }
      work.onReading(asks);
      const found = await work.read(asks);
      turns = [...turns, { role: "assistant", content: outcome.text }, foundTurn(found, round + 1 === READ_ROUNDS, work.language)];
      try {
        started = await work.ask(turns);
      } catch {
        // Credits or the AI ran out between rounds: what was spent is kept, and the answer fails.
        return { ...outcome, ...spent, text: "", status: "failed" as const, work: null };
      }
    }
  }

  /**
   * The work written again once, after the model was told exactly what could not be read
   * (dropped-rules.ts). The better of the two is kept: the second when it holds more
   * items, or as many and loses less, else the first with what stands of it. A second call that fails, is
   * stopped or is refused (no credits) changes nothing: the person is told what is missing.
   */
  private async corrected(work: { ask: (turns: TextTurn[]) => ReturnType<AiRunner["start"]>; turns: TextTurn[]; signal: AbortSignal; readWork: (text: string) => Promise<ReadProposal | null>; wrote: ReadProposal; spent: Spent }): Promise<ReadProposal> {
    try {
      const started = await work.ask([...work.turns, correctionTurn(work.wrote.dropped, `${PROPOSAL_FENCE} ${WORK_KIND}`, work.wrote.help)]);
      const outcome = await started.run(work.signal, () => undefined);
      addSpent(work.spent, outcome);
      const second = outcome.status === "complete" ? await work.readWork(outcome.text) : null;
      const weight = (dropped: readonly Dropped[]) => dropped.reduce((sum, each) => sum + (each.part === "part" ? 100 : 1), 0);
      // Told to leave out what is made on its own, the second work no longer holds it: the person is still told.
      const apart = (again: ReadProposal) => (again.dropped.some((each) => each.part === "apart") ? [] : work.wrote.dropped.filter((each) => each.part === "apart"));
      const more = second ? second.items.length - work.wrote.items.length : -1;
      return second && (more > 0 || (more === 0 && weight(second.dropped) < weight(work.wrote.dropped))) ? { ...second, dropped: [...second.dropped, ...apart(second)] } : work.wrote;
    } catch (error) {
      if (!(error instanceof AppException)) throw error;
      return work.wrote;
    }
  }

  /**
   * A reply that asks, with answers to pick at its end (reply-choices.ts): one short call, part of
   * the reply's cost. When it fails, is stopped, is refused (no credits) or writes no set of
   * answers, the reply stays as it was: the person can still type.
   */
  private async givenChoices(work: { ask: (turns: TextTurn[]) => ReturnType<AiRunner["start"]>; turns: TextTurn[]; signal: AbortSignal; text: string; spent: Spent }): Promise<string> {
    try {
      const started = await work.ask([...work.turns, choicesTurn()]);
      const outcome = await started.run(work.signal, () => undefined);
      addSpent(work.spent, outcome);
      return (outcome.status === "complete" ? withChoices(work.text, outcome.text) : null) ?? work.text;
    } catch (error) {
      if (!(error instanceof AppException)) throw error;
      return work.text;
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

  /**
   * Reads each picture not read yet into words, one AI call each, and keeps the words with it. A
   * picture removed since stays without words. Refused like any action before the reply starts
   * (`ai_unavailable`, `credits_exhausted`), and none is read any more once the reply is stopped.
   * Returns the new words by link id and what they used: part of the reply they are read for.
   */
  private async pictureWords(accountId: string, workspaceId: string, links: ReadonlyArray<{ id: string; fileId: string | null; description: string | null }>, signal: AbortSignal): Promise<{ words: Map<string, string>; spent: Spent }> {
    const words = new Map<string, string>();
    const spent = nothingSpent();
    for (const link of links) {
      if (signal.aborted) break;
      if (link.description !== null || link.fileId === null) continue;
      const picture = await this.files.pictureBytes(workspaceId, link.fileId);
      if (!picture) continue;
      const started = await this.runner.start({ accountId, workspaceId, action: PICTURE_ACTION, role: CHAT_ROLE, skills: false, turns: pictureTurns(), maxOutputTokens: PICTURE_WORDS_TOKENS, images: [picture.bytes] });
      const outcome = await started.run(signal, () => undefined);
      addSpent(spent, outcome);
      const said = outcome.status === "complete" ? outcome.text.trim() : "";
      if (!said) continue;
      await this.prisma.chatMessageFile.update({ where: { id: link.id }, data: { description: said }, select: { id: true } });
      words.set(link.id, said);
    }
    return { words, spent };
  }

  private async assertCanWrite(): Promise<void> {
    if (!(await this.flags.isEnabled("ai_chat"))) throw closed();
  }

  private async find(workspaceId: string, conversationId: string) {
    const conversation = await this.prisma.chatConversation.findFirst({ where: { id: conversationId, workspaceId }, select: { id: true, summary: true, summarizedThroughId: true, campaign: { select: { id: true, goal: true } } } });
    if (!conversation) throw notFound();
    return conversation;
  }
}
