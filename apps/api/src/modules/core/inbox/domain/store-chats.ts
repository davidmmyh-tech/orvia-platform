import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { hashSecret, isSecret, newSecret } from "@/modules/core/commerce/commerce.module";
import { Files, type OpenedFile } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Realtime } from "@/modules/core/realtime/realtime.module";
import { inStore, type StoreScope } from "@/modules/core/sites/sites.module";
import { askContactIn, CHAT_LINES_SHOWN, chatOrder, resumable, unanswered } from "./chat-rules";
import type { LeaveChatContactDto, ShopperChatDto, ShopperChatSentDto, ShopperChatStateDto, StoreChatDto, StoreChatsDto, StoreChatSummaryDto } from "./chat.dto";
import { ChatSettings } from "./chat-settings";
import { InboxEvent } from "./inbox.events";
import { contactOf } from "./message-rules";

/** Closed chats listed after the open ones. */
const CLOSED_LISTED = 50;

const closed = () => new AppException(ErrorCode.store_messages_closed, HttpStatus.FORBIDDEN, "Store messages are closed");
const away = () => new AppException(ErrorCode.store_chat_away, HttpStatus.CONFLICT, "The store's chat is off or outside its hours");
const notFound = () => new AppException(ErrorCode.store_chat_not_found, HttpStatus.NOT_FOUND, "No such chat in this store");
const chatClosed = () => new AppException(ErrorCode.store_chat_closed, HttpStatus.CONFLICT, "The chat is closed");
const unsupported = () => new AppException(ErrorCode.file_type_unsupported, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "The picture is not a JPEG, PNG or WebP we can read");
const empty = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "body", rule: "required" }]);
const pictureNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such picture in this chat");
const storeNotSetUp = () => new AppException(ErrorCode.store_not_set_up, HttpStatus.CONFLICT, "The workspace has no store yet");

const SHOPPER = { id: true, status: true, waitingSince: true, email: true, phone: true, lastLineAt: true } satisfies Prisma.StoreChatSelect;
const LINE = { id: true, author: true, body: true, createdAt: true, picture: { select: { id: true } } } satisfies Prisma.StoreChatLineSelect;
const LAST = { orderBy: { createdAt: "desc" as const }, take: 1, select: { body: true, picture: { select: { id: true } } } };

/** What a line says: words, a picture, or both. */
export interface LineInput {
  body?: string;
  picture?: Buffer;
}
const SUMMARY = { id: true, status: true, waitingSince: true, unreadByMerchant: true, name: true, email: true, phone: true, language: true, lastLineAt: true, createdAt: true } satisfies Prisma.StoreChatSelect;
type Summary = Prisma.StoreChatGetPayload<{ select: typeof SUMMARY }>;

const lineView = ({ picture, ...line }: { id: string; author: "shopper" | "merchant"; body: string; createdAt: Date; picture: { id: string } | null }) => ({ ...line, pictureId: picture?.id ?? null, createdAt: line.createdAt.toISOString() });

/**
 * A store's live chats (docs/features/sites/messages.md): started by a shopper within the store's
 * hours, tied to their browser by a token whose hash is kept, answered by anyone in the workspace.
 * Every line is stored before anyone is told; the live connection only says to read again. What
 * was said and how to reach the shopper is personal data: logs keep ids and counts only.
 */
@Injectable()
export class StoreChats {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly settings: ChatSettings,
    private readonly files: Files,
    private readonly clock: Clock,
    private readonly realtime: Realtime,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreChats.name);
  }

  // ---- The shopper's side, through the store's pages ----

  /** Off, open or away now, the hours, and the chat this browser's token still opens. */
  async state(scope: StoreScope, token: string | undefined): Promise<ShopperChatStateDto> {
    const { state, hours } = await this.settings.stateOf(scope);
    const chat = state === "off" ? null : await this.found(scope, token);
    return { state, hours, timeZone: this.settings.timeZone, chat: chat ? await this.shopperView(chat.id) : null };
  }

  /** The first line, which starts a chat: only within the store's hours. Answers the token, once. */
  async start(scope: StoreScope, input: LineInput, language: string): Promise<ShopperChatSentDto> {
    const { state } = await this.settings.stateOf(scope);
    if (state !== "open") throw away();
    const workspaceId = await this.workspaceOf(scope.storeId);
    const token = newSecret();
    const chat = await this.withLine(workspaceId, input, async (tx, now, body) => {
      const made = await tx.storeChat.create({
        data: { ...inStore(scope), tokenHash: hashSecret(token), language, createdAt: now, lastLineAt: now, waitingSince: now, changedAt: now, lines: { create: { author: "shopper", body, createdAt: now } } },
        select: { id: true, lines: { select: { id: true } } },
      });
      return { chatId: made.id, lineId: made.lines[0]!.id };
    });
    this.realtime.inboxChanged(workspaceId);
    this.logger.info({ event: InboxEvent.chatStarted, storeId: scope.storeId, chatId: chat.chatId }, "Store chat started");
    return { chat: await this.shopperView(chat.chatId), token };
  }

  /** A later line, in the chat this browser's token opens. Taken outside hours too: the merchant may still answer. */
  async say(scope: StoreScope, token: string | undefined, input: LineInput): Promise<ShopperChatSentDto> {
    if ((await this.settings.stateOf(scope)).state === "off") throw away();
    const chat = await this.found(scope, token);
    if (!chat) throw notFound();
    const workspaceId = await this.workspaceOf(scope.storeId);
    await this.withLine(workspaceId, input, async (tx, now, body) => {
      // The wait counts from the first line nobody answered.
      await tx.storeChat.update({ where: { id: chat.id }, data: { lastLineAt: now, changedAt: now, unreadByMerchant: true, waitingSince: chat.waitingSince ?? now } });
      const line = await tx.storeChatLine.create({ data: { chatId: chat.id, author: "shopper", body, createdAt: now }, select: { id: true } });
      return { chatId: chat.id, lineId: line.id };
    });
    this.realtime.inboxChanged(workspaceId);
    this.logger.info({ event: InboxEvent.chatLine, storeId: scope.storeId, chatId: chat.id, author: "shopper" }, "Store chat line");
    return { chat: await this.shopperView(chat.id), token: null };
  }

  /** How to reach the shopper, asked when nobody answers: an email or a phone, at least one. */
  async leaveContact(scope: StoreScope, token: string | undefined, input: LeaveChatContactDto): Promise<ShopperChatDto> {
    await this.assertOpen();
    const chat = await this.found(scope, token);
    if (!chat) throw notFound();
    const contact = contactOf(input);
    if (!contact.ok) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: contact.field, rule: contact.rule }]);
    const changed = await this.prisma.storeChat.update({
      where: { id: chat.id },
      data: { name: contact.name, email: contact.email, phone: contact.phone, changedAt: this.clock.now() },
      select: { store: { select: { workspaceId: true } } },
    });
    this.realtime.inboxChanged(changed.store.workspaceId);
    this.logger.info({ event: InboxEvent.chatContactLeft, storeId: scope.storeId, chatId: chat.id }, "Store chat contact left");
    return this.shopperView(chat.id);
  }

  /** The chat this browser's token opens, for its live connection's ticket. */
  async chatIdOf(scope: StoreScope, token: string | undefined): Promise<string> {
    await this.assertOpen();
    const chat = await this.found(scope, token);
    if (!chat) throw notFound();
    return chat.id;
  }

  /** A picture of the chat this browser's token opens, or its thumbnail. */
  async shopperPicture(scope: StoreScope, token: string | undefined, fileId: string, thumbnail: boolean): Promise<OpenedFile> {
    await this.assertOpen();
    const chat = await this.found(scope, token);
    if (!chat) throw notFound();
    const line = await this.prisma.storeChatLine.findFirst({ where: { chatId: chat.id, picture: { id: fileId } }, select: { id: true } });
    if (!line) throw pictureNotFound();
    return this.files.open(await this.workspaceOf(scope.storeId), fileId, thumbnail ? "thumbnail" : undefined);
  }

  // ---- The merchant's side, in the dashboard ----

  async list(workspaceId: string): Promise<StoreChatsDto> {
    await this.assertOpen();
    const storeId = await this.storeIdOf(workspaceId);
    const [open, recentClosed] = await Promise.all([
      this.prisma.storeChat.findMany({ where: { storeId, status: "open" }, select: { ...SUMMARY, lines: LAST } }),
      this.prisma.storeChat.findMany({ where: { storeId, status: "closed" }, orderBy: { lastLineAt: "desc" }, take: CLOSED_LISTED, select: { ...SUMMARY, lines: LAST } }),
    ]);
    const now = this.clock.now();
    return { items: chatOrder([...open, ...recentClosed], now).map((chat) => this.summary(chat, chat.lines[0], now)) };
  }

  /** One chat with its lines. Opening it marks it read. */
  async open(workspaceId: string, chatId: string): Promise<StoreChatDto> {
    await this.assertOpen();
    const storeId = await this.storeIdOf(workspaceId);
    const chat = await this.prisma.storeChat.findFirst({ where: { id: chatId, storeId }, select: { id: true, unreadByMerchant: true } });
    if (!chat) throw notFound();
    if (chat.unreadByMerchant) {
      await this.prisma.storeChat.update({ where: { id: chatId }, data: { unreadByMerchant: false } });
      this.realtime.inboxChanged(workspaceId);
    }
    return this.merchantView(chatId);
  }

  /** Someone in the workspace answers: the wait ends and the shopper's browser is told. */
  async reply(workspaceId: string, chatId: string, input: LineInput, actorId: string): Promise<StoreChatDto> {
    await this.assertOpen();
    const storeId = await this.storeIdOf(workspaceId);
    const chat = await this.prisma.storeChat.findFirst({ where: { id: chatId, storeId }, select: { status: true } });
    if (!chat) throw notFound();
    if (chat.status === "closed") throw chatClosed();
    await this.withLine(workspaceId, input, async (tx, now, body) => {
      await tx.storeChat.update({ where: { id: chatId }, data: { lastLineAt: now, changedAt: now, waitingSince: null, unreadByMerchant: false } });
      const line = await tx.storeChatLine.create({ data: { chatId, author: "merchant", userId: actorId, body, createdAt: now }, select: { id: true } });
      return { chatId, lineId: line.id };
    });
    this.realtime.chatChanged(chatId);
    this.realtime.inboxChanged(workspaceId);
    this.logger.info({ event: InboxEvent.chatLine, storeId, chatId, author: "merchant", actorId }, "Store chat line");
    return this.merchantView(chatId);
  }

  /** Closed by the merchant: the shopper's bubble starts a new one next time. Closing a closed chat changes nothing. */
  async setStatus(workspaceId: string, chatId: string, status: "closed", actorId: string): Promise<StoreChatDto> {
    await this.assertOpen();
    const storeId = await this.storeIdOf(workspaceId);
    const chat = await this.prisma.storeChat.findFirst({ where: { id: chatId, storeId }, select: { status: true } });
    if (!chat) throw notFound();
    if (chat.status === "open") {
      const now = this.clock.now();
      await this.prisma.storeChat.update({ where: { id: chatId }, data: { status, closedAt: now, changedAt: now, waitingSince: null, unreadByMerchant: false } });
      this.realtime.chatChanged(chatId);
      this.realtime.inboxChanged(workspaceId);
      this.logger.info({ event: InboxEvent.chatClosed, storeId, chatId, actorId }, "Store chat closed");
    }
    return this.merchantView(chatId);
  }

  /** Open chats with a line nobody here has read, per workspace (the counts beside new messages). */
  async unreadIn(storeIds: string[]): Promise<Map<string, number>> {
    const counts = await this.prisma.storeChat.groupBy({ by: ["storeId"], where: { storeId: { in: storeIds }, status: "open", unreadByMerchant: true }, _count: { _all: true } });
    return new Map(counts.map((row) => [row.storeId, row._count._all]));
  }

  // ---- Writing a line ----

  /**
   * Writes a line in one transaction, with its picture: the picture is stored first (it is the
   * slow part), tied to the line in the line's transaction, and dropped when the line is not
   * written. Words, a picture or both; neither is refused.
   */
  private async withLine(workspaceId: string, input: LineInput, write: (tx: Prisma.TransactionClient, now: Date, body: string) => Promise<{ chatId: string; lineId: string }>): Promise<{ chatId: string; lineId: string }> {
    const body = (input.body ?? "").trim();
    if (!body && !input.picture?.length) throw empty();
    const pictureId = input.picture?.length ? await this.files.storeChatPicture(workspaceId, input.picture) : null;
    if (input.picture?.length && !pictureId) throw unsupported();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const written = await write(tx, this.clock.now(), body);
        if (pictureId) await this.files.attachChatPicture(tx, workspaceId, pictureId, written.lineId);
        return written;
      });
    } catch (error) {
      if (pictureId) await this.files.dropChatPicture(workspaceId, pictureId);
      throw error;
    }
  }

  // ---- Reading ----

  private async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("store_messages"))) throw closed();
  }

  /** The chat a token opens in this store, while it is open and spoken in within a day. */
  private async found(scope: StoreScope, token: string | undefined) {
    if (!isSecret(token)) return null;
    const chat = await this.prisma.storeChat.findFirst({ where: { tokenHash: hashSecret(token), storeId: scope.storeId }, select: SHOPPER });
    return chat && resumable(chat, this.clock.now()) ? chat : null;
  }

  private async shopperView(chatId: string): Promise<ShopperChatDto> {
    const chat = await this.prisma.storeChat.findUniqueOrThrow({ where: { id: chatId }, select: { ...SHOPPER, lines: { orderBy: { createdAt: "desc" }, take: CHAT_LINES_SHOWN, select: LINE } } });
    return { id: chat.id, lines: chat.lines.reverse().map(lineView), askContactIn: askContactIn(chat, this.clock.now()), contactLeft: Boolean(chat.email || chat.phone) };
  }

  private summary(chat: Summary, last: { body: string; picture: { id: string } | null } | undefined, now: Date): StoreChatSummaryDto {
    return {
      id: chat.id,
      status: chat.status,
      unanswered: unanswered(chat, now),
      unread: chat.unreadByMerchant,
      name: chat.name,
      email: chat.email,
      phone: chat.phone,
      language: chat.language,
      lastLine: last?.body ?? "",
      lastLinePicture: Boolean(last?.picture),
      lastLineAt: chat.lastLineAt.toISOString(),
      createdAt: chat.createdAt.toISOString(),
    };
  }

  private async merchantView(chatId: string): Promise<StoreChatDto> {
    const chat = await this.prisma.storeChat.findUniqueOrThrow({
      where: { id: chatId },
      select: { ...SUMMARY, lines: { orderBy: { createdAt: "desc" }, take: CHAT_LINES_SHOWN, select: { ...LINE, user: { select: { name: true } } } } },
    });
    const lines = chat.lines.reverse();
    return {
      ...this.summary(chat, lines.at(-1), this.clock.now()),
      lines: lines.map(({ user, ...line }) => ({ ...lineView(line), userName: user?.name ?? null })),
    };
  }

  private async workspaceOf(storeId: string): Promise<string> {
    return (await this.prisma.store.findUniqueOrThrow({ where: { id: storeId }, select: { workspaceId: true } })).workspaceId;
  }

  private async storeIdOf(workspaceId: string): Promise<string> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true } });
    if (!store) throw storeNotSetUp();
    return store.id;
  }
}
