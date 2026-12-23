import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Realtime } from "@/modules/core/realtime/realtime.module";
import { decodeCursor, encodeCursor, inStore, type StoreScope, Stores } from "@/modules/core/sites/sites.module";
import type { CreateStoreMessageDto, ListStoreMessagesQuery, StoreMessageDto, StoreMessagesPageDto } from "./inbox.dto";
import { InboxEvent } from "./inbox.events";
import { StoreChats } from "./store-chats";
import { contactOf, type StoreMessageStatusKey } from "./message-rules";

const PAGE = 30;

const closed = () => new AppException(ErrorCode.store_messages_closed, HttpStatus.FORBIDDEN, "Store messages are closed");
const notOpen = () => new AppException(ErrorCode.store_not_open, HttpStatus.CONFLICT, "The store takes no messages now");
const notFound = () => new AppException(ErrorCode.store_message_not_found, HttpStatus.NOT_FOUND, "No such message in this store");
const storeNotSetUp = () => new AppException(ErrorCode.store_not_set_up, HttpStatus.CONFLICT, "The workspace has no store yet");

const LISTED = { id: true, kind: true, source: true, status: true, body: true, name: true, email: true, phone: true, language: true, createdAt: true } satisfies Prisma.StoreMessageSelect;
type Listed = Prisma.StoreMessageGetPayload<{ select: typeof LISTED }>;

const view = (row: Listed): StoreMessageDto => ({ ...row, createdAt: row.createdAt.toISOString() });

/**
 * A store's messages from shoppers (docs/features/sites/messages.md): written from the store's own
 * pages while it is public, read and dealt with by anyone in its workspace. What a shopper wrote
 * and how to reach them is personal data: logs keep ids, the kind and the source only.
 */
@Injectable()
export class StoreMessages {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly stores: Stores,
    private readonly clock: Clock,
    private readonly realtime: Realtime,
    private readonly chats: StoreChats,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreMessages.name);
  }

  /** Refused while the `store_messages` flag is off. */
  async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("store_messages"))) throw closed();
  }

  /** Whether the store's contact page draws the form: the flag is on and the store is public. */
  async formOpen(scope: StoreScope): Promise<boolean> {
    return (await this.flags.isEnabled("store_messages")) && (await this.stores.isPublic(scope));
  }

  /** A shopper writes to the store their request is for. Only a public store takes messages. */
  async create(scope: StoreScope, input: CreateStoreMessageDto): Promise<void> {
    await this.assertOpen();
    if (!(await this.stores.isPublic(scope))) throw notOpen();
    const contact = contactOf(input);
    if (!contact.ok) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: contact.field, rule: contact.rule }]);
    const now = this.clock.now();
    const message = await this.prisma.storeMessage.create({
      data: { ...inStore(scope), kind: input.kind, source: input.source ?? "contact", body: input.body.trim(), name: contact.name, email: contact.email, phone: contact.phone, language: input.language, createdAt: now, changedAt: now },
      select: { id: true, store: { select: { workspaceId: true } } },
    });
    this.realtime.inboxChanged(message.store.workspaceId);
    this.logger.info({ event: InboxEvent.messageReceived, storeId: scope.storeId, messageId: message.id, kind: input.kind, source: input.source ?? "contact" }, "Store message received");
  }

  /** The workspace's store's messages, the newest first: open ones (new and read) or done ones, of a kind or all. */
  async list(workspaceId: string, { status = "open", kind, cursor }: ListStoreMessagesQuery): Promise<StoreMessagesPageDto> {
    await this.assertOpen();
    const storeId = await this.storeIdOf(workspaceId);
    const after = decodeCursor(cursor);
    const where: Prisma.StoreMessageWhereInput = {
      storeId,
      status: status === "done" ? "done" : { in: ["new", "read"] },
      ...(kind ? { kind } : {}),
      ...(after ? { OR: [{ createdAt: { lt: after.at } }, { createdAt: after.at, id: { lt: after.id } }] } : {}),
    };
    const [rows, unread] = await Promise.all([
      this.prisma.storeMessage.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE + 1, select: LISTED }),
      this.prisma.storeMessage.count({ where: { storeId, status: "new" } }),
    ]);
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return { items: page.map(view), nextCursor: rows.length > PAGE && last ? encodeCursor(last.createdAt, last.id) : null, unread };
  }

  /** What waits in the store's inbox, for the side menu's count: new messages and chats with an unread line. Zero for a workspace with no store. */
  async unread(workspaceId: string): Promise<{ unread: number; chats: number }> {
    const [counts] = await this.unreadIn([workspaceId]);
    return { unread: counts!.unread, chats: counts!.chats };
  }

  /**
   * What waits in each of these workspaces (the top bar's count, across every workspace a person
   * can open): new messages and open chats with an unread line, in the order given. A workspace
   * with no store has none.
   */
  async unreadIn(workspaceIds: string[]): Promise<Array<{ workspaceId: string; unread: number; chats: number }>> {
    await this.assertOpen();
    const stores = await this.prisma.store.findMany({ where: { workspaceId: { in: workspaceIds } }, select: { id: true, workspaceId: true } });
    const storeIds = stores.map((s) => s.id);
    const [counts, chats] = await Promise.all([
      this.prisma.storeMessage.groupBy({ by: ["storeId"], where: { storeId: { in: storeIds }, status: "new" }, _count: { _all: true } }),
      this.chats.unreadIn(storeIds),
    ]);
    const byStore = new Map(counts.map((row) => [row.storeId, row._count._all]));
    const byWorkspace = new Map(stores.map((s) => [s.workspaceId, { messages: byStore.get(s.id) ?? 0, chats: chats.get(s.id) ?? 0 }]));
    return workspaceIds.map((workspaceId) => {
      const found = byWorkspace.get(workspaceId) ?? { messages: 0, chats: 0 };
      return { workspaceId, unread: found.messages + found.chats, chats: found.chats };
    });
  }

  /** Opened, dealt with, or back to new. Setting the status it has changes nothing. */
  async setStatus(workspaceId: string, messageId: string, status: StoreMessageStatusKey, actorId: string): Promise<StoreMessageDto> {
    await this.assertOpen();
    const storeId = await this.storeIdOf(workspaceId);
    const found = await this.prisma.storeMessage.findFirst({ where: { id: messageId, storeId }, select: LISTED });
    if (!found) throw notFound();
    if (found.status === status) return view(found);
    const changed = await this.prisma.storeMessage.update({ where: { id: messageId }, data: { status, changedAt: this.clock.now(), changedById: actorId }, select: LISTED });
    // Everyone with the workspace open sees the count follow, in every tab.
    this.realtime.inboxChanged(workspaceId);
    this.logger.info({ event: InboxEvent.messageStatusChanged, storeId, messageId, from: found.status, to: status, actorId }, "Store message status changed");
    return view(changed);
  }

  private async storeIdOf(workspaceId: string): Promise<string> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true } });
    if (!store) throw storeNotSetUp();
    return store.id;
  }
}
