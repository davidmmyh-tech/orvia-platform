import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DashboardLinks, openWorkspaces } from "@/modules/core/auth/auth.module";
import { Files, type OpenedFile } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { Realtime } from "@/modules/core/realtime/realtime.module";
import { decodeCursor, encodeCursor } from "@/modules/core/sites/sites.module";
import { SupportEvent } from "./support.events";
import { SupportHours } from "./support-hours";
import { EARLIER_SHOWN, filterWhere, mayNotice, noReplyBefore, pageOf, SUPPORT_LINES_SHOWN, SUPPORT_PAGE, type SupportFilter } from "./support-rules";
import type { MySupportDto, StaffSupportConversationDto, StaffSupportLineDto, SupportConversationDto, SupportPageDto, SupportSummaryDto } from "./support.dto";

const closed = () => new AppException(ErrorCode.support_closed, HttpStatus.FORBIDDEN, "Support chat is closed");
const notFound = () => new AppException(ErrorCode.support_conversation_not_found, HttpStatus.NOT_FOUND, "No such support conversation");
const conversationClosed = () => new AppException(ErrorCode.support_conversation_closed, HttpStatus.CONFLICT, "The conversation is closed");
const taken = () => new AppException(ErrorCode.support_taken, HttpStatus.CONFLICT, "Another staff member has the conversation");
const notStaff = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "staffId", rule: "invalid" }]);
const empty = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "body", rule: "required" }]);
const noPictureHere = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "file", rule: "invalid" }]);
const unsupported = () => new AppException(ErrorCode.file_type_unsupported, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "The picture is not a JPEG, PNG or WebP we can read");
const workspaceNotOpen = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such workspace for this user");
const pictureNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such picture in this conversation");

/** The roles that answer support. */
const ANSWERING_ROLES = ["support", "admin"] as const;

const LINE = { id: true, userId: true, staffId: true, internal: true, body: true, createdAt: true, picture: { select: { id: true } }, staff: { select: { displayName: true } } } satisfies Prisma.SupportLineSelect;
type Line = Prisma.SupportLineGetPayload<{ select: typeof LINE }>;
const STAFF = { select: { id: true, displayName: true } } as const;

/** What a line says: words, a picture, or both. */
export interface SupportLineInput {
  body?: string;
  picture?: Buffer;
}

const lineView = (line: Line) => ({
  id: line.id,
  author: line.staffId || (line.userId === null && line.staff) ? ("staff" as const) : ("user" as const),
  body: line.body,
  pictureId: line.picture?.id ?? null,
  staffName: line.staff?.displayName ?? null,
  createdAt: line.createdAt.toISOString(),
});

/**
 * Support conversations (docs/features/support-chat.md): a dashboard user asks Orvistra, staff
 * answer from the admin. One conversation open per user; staff take it before answering, and an
 * admin may give it to someone else. Every line is stored before anyone is told: the live
 * connection only says to read again. Words are personal data: logs and audit keep ids only.
 */
@Injectable()
export class SupportConversations {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly hours: SupportHours,
    private readonly files: Files,
    private readonly clock: Clock,
    private readonly realtime: Realtime,
    private readonly notifications: Notifications,
    private readonly links: DashboardLinks,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SupportConversations.name);
  }

  // ---- The user's side, in the dashboard ----

  /** The Help panel: the hours, the open conversation and the closed ones still kept. */
  async mine(userId: string): Promise<MySupportDto> {
    await this.assertOpen();
    const [hours, current, earlier] = await Promise.all([
      this.hours.hours(),
      this.prisma.supportConversation.findFirst({ where: { userId, status: { not: "closed" } }, select: { id: true } }),
      this.prisma.supportConversation.findMany({
        where: { userId, status: "closed" },
        orderBy: { closedAt: "desc" },
        take: EARLIER_SHOWN,
        select: { id: true, createdAt: true, closedAt: true, lines: { where: { internal: false }, orderBy: { createdAt: "asc" }, take: 1, select: { body: true } } },
      }),
    ]);
    return {
      open: this.hours.openNow(hours),
      opensAt: this.hours.opensAt(hours),
      hours,
      timeZone: this.hours.timeZone,
      current: current ? await this.userView(current.id) : null,
      earlier: earlier.map((c) => ({ id: c.id, firstLine: c.lines[0]?.body ?? "", createdAt: c.createdAt.toISOString(), closedAt: c.closedAt?.toISOString() ?? null })),
    };
  }

  /** One of the user's conversations, closed ones too. */
  async one(userId: string, conversationId: string): Promise<SupportConversationDto> {
    await this.assertOpen();
    const found = await this.prisma.supportConversation.findFirst({ where: { id: conversationId, userId }, select: { id: true } });
    if (!found) throw notFound();
    return this.userView(found.id);
  }

  /** The user read what staff wrote. */
  async markRead(userId: string, conversationId: string): Promise<void> {
    await this.assertOpen();
    const { count } = await this.prisma.supportConversation.updateMany({ where: { id: conversationId, userId }, data: { unreadByUser: false } });
    if (!count) throw notFound();
  }

  /**
   * A line from the user. With no open conversation it starts one, keeping the workspace and page
   * they wrote from; it then waits on staff. A picture is kept in that workspace.
   */
  async write(userId: string, workspaceId: string, page: string | undefined, input: SupportLineInput): Promise<SupportConversationDto> {
    await this.assertOpen();
    const workspace = (await openWorkspaces(this.prisma, userId)).find((w) => w.id === workspaceId);
    if (!workspace) throw workspaceNotOpen();
    const current = await this.prisma.supportConversation.findFirst({ where: { userId, status: { not: "closed" } }, select: { id: true, workspaceId: true } });
    const pictureHome = current ? current.workspaceId : workspace.id;
    const { conversationId, started } = await this.withLine(pictureHome, input, async (tx, now, body) => {
      const conversation =
        current ??
        (await tx.supportConversation.create({
          data: { userId, accountId: workspace.accountId, workspaceId: workspace.id, page: pageOf(page), status: "waiting_on_staff", statusSince: now, createdAt: now, lastLineAt: now },
          select: { id: true, workspaceId: true },
        }));
      const line = await tx.supportLine.create({ data: { conversationId: conversation.id, userId, body, createdAt: now }, select: { id: true } });
      // A reply while it waits on the merchant gives it back to staff, with whoever had it.
      await tx.supportConversation.updateMany({ where: { id: conversation.id, status: "waiting_on_merchant" }, data: { status: "waiting_on_staff", statusSince: now } });
      await tx.supportConversation.update({ where: { id: conversation.id }, data: { lastLineAt: now } });
      return { lineId: line.id, conversationId: conversation.id, started: !current };
    });
    this.logger.info({ event: started ? SupportEvent.started : SupportEvent.userWrote, conversationId }, started ? "Support conversation started" : "Support line from the user");
    this.realtime.supportChanged(userId, conversationId);
    return this.userView(conversationId);
  }

  /** A picture of one of the user's conversations. */
  async userPicture(userId: string, fileId: string, thumbnail: boolean): Promise<OpenedFile> {
    await this.assertOpen();
    const line = await this.prisma.supportLine.findFirst({ where: { internal: false, conversation: { userId }, picture: { id: fileId } }, select: { picture: { select: { workspaceId: true } } } });
    if (!line?.picture) throw pictureNotFound();
    return this.files.open(line.picture.workspaceId, fileId, thumbnail ? "thumbnail" : undefined);
  }

  // ---- The staff's side, in the admin ----

  /** A list of the inbox: waiting ones oldest first, closed ones newest first. Staff read even with the flag off. */
  async list(staffId: string, filter: SupportFilter, cursor: string | undefined): Promise<SupportPageDto> {
    const newestFirst = filter === "closed";
    const at = decodeCursor(cursor);
    const order = newestFirst ? "desc" : "asc";
    const after = at ? { OR: [{ statusSince: newestFirst ? { lt: at.at } : { gt: at.at } }, { statusSince: at.at, id: newestFirst ? { lt: at.id } : { gt: at.id } }] } : {};
    const rows = await this.prisma.supportConversation.findMany({
      where: { ...filterWhere(filter, staffId), ...after },
      orderBy: [{ statusSince: order }, { id: order }],
      take: SUPPORT_PAGE + 1,
      select: {
        id: true,
        status: true,
        statusSince: true,
        lastLineAt: true,
        user: { select: { name: true } },
        workspace: { select: { name: true } },
        staff: STAFF,
        lines: { where: { internal: false }, orderBy: { createdAt: "desc" }, take: 1, select: { body: true } },
      },
    });
    const page = rows.slice(0, SUPPORT_PAGE);
    const last = page[page.length - 1];
    return {
      items: page.map(
        (c): SupportSummaryDto => ({
          id: c.id,
          status: c.status,
          statusSince: c.statusSince.toISOString(),
          userName: c.user.name,
          workspaceName: c.workspace?.name ?? null,
          lastLine: c.lines[0]?.body ?? "",
          staff: c.staff ? { id: c.staff.id, name: c.staff.displayName } : null,
          lastLineAt: c.lastLineAt.toISOString(),
        }),
      ),
      nextCursor: rows.length > SUPPORT_PAGE && last ? encodeCursor(last.statusSince, last.id) : null,
    };
  }

  async staffOne(conversationId: string): Promise<StaffSupportConversationDto> {
    const c = await this.prisma.supportConversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        status: true,
        closedReason: true,
        createdAt: true,
        page: true,
        staff: STAFF,
        workspace: { select: { name: true } },
        user: { select: { id: true, name: true, email: true, locale: true } },
        account: {
          select: {
            id: true,
            workspaces: { orderBy: { createdAt: "asc" }, select: { id: true, name: true } },
            subscriptions: { where: { status: { in: ["active", "past_due"] } }, orderBy: { createdAt: "desc" }, take: 1, select: { package: { select: { key: true } } } },
          },
        },
        lines: { orderBy: { createdAt: "desc" }, take: SUPPORT_LINES_SHOWN, select: LINE },
      },
    });
    if (!c) throw notFound();
    return {
      id: c.id,
      status: c.status,
      closedReason: c.closedReason,
      staff: c.staff ? { id: c.staff.id, name: c.staff.displayName } : null,
      createdAt: c.createdAt.toISOString(),
      lines: c.lines.reverse().map((line): StaffSupportLineDto => ({ ...lineView(line), internal: line.internal })),
      context: {
        userId: c.user.id,
        userName: c.user.name,
        userEmail: c.user.email,
        userLocale: c.user.locale,
        accountId: c.account.id,
        plan: c.account.subscriptions[0]?.package.key ?? null,
        workspaces: c.account.workspaces,
        workspaceName: c.workspace?.name ?? null,
        page: c.page,
      },
    };
  }

  /** A staff member takes a conversation nobody has: from then on only they (or an admin's choice) answer. */
  async take(conversationId: string, staffId: string): Promise<StaffSupportConversationDto> {
    await this.assertOpen();
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const c = await tx.supportConversation.findUnique({ where: { id: conversationId }, select: { status: true, staffId: true } });
      if (!c) throw notFound();
      if (c.status === "closed") throw conversationClosed();
      if (c.staffId === staffId) return;
      const { count } = await tx.supportConversation.updateMany({ where: { id: conversationId, staffId: null }, data: { staffId } });
      if (!count) throw taken();
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.supportTaken, target: { type: AuditTarget.supportConversation, id: conversationId }, after: { staffId, at: now.toISOString() } }, tx);
    });
    this.realtime.supportStaffChanged(conversationId);
    return this.staffOne(conversationId);
  }

  /** An admin gives a conversation to a staff member who answers support. */
  async assign(conversationId: string, toStaffId: string, adminId: string): Promise<StaffSupportConversationDto> {
    await this.assertOpen();
    const to = await this.prisma.staffUser.findFirst({ where: { id: toStaffId, disabledAt: null, role: { in: [...ANSWERING_ROLES] } }, select: { id: true } });
    if (!to) throw notStaff();
    await this.prisma.$transaction(async (tx) => {
      const c = await tx.supportConversation.findUnique({ where: { id: conversationId }, select: { status: true, staffId: true } });
      if (!c) throw notFound();
      if (c.status === "closed") throw conversationClosed();
      if (c.staffId === toStaffId) return;
      await tx.supportConversation.update({ where: { id: conversationId }, data: { staffId: toStaffId } });
      await this.audit.record({ actor: staffActor(adminId), action: AuditAction.supportAssigned, target: { type: AuditTarget.supportConversation, id: conversationId }, before: { staffId: c.staffId }, after: { staffId: toStaffId } }, tx);
    });
    this.realtime.supportStaffChanged(conversationId);
    return this.staffOne(conversationId);
  }

  /**
   * A staff line: a reply, which takes the conversation if nobody has it and then waits on the
   * merchant, or a note, which the user never sees and which changes nothing. A reply to a user with
   * no dashboard open emails them that an answer waits, at most once an hour.
   */
  async staffWrite(conversationId: string, staffId: string, internal: boolean, input: SupportLineInput): Promise<StaffSupportConversationDto> {
    await this.assertOpen();
    const c = await this.prisma.supportConversation.findUnique({ where: { id: conversationId }, select: { status: true, staffId: true, workspaceId: true, userId: true } });
    if (!c) throw notFound();
    if (c.status === "closed") throw conversationClosed();
    if (!internal && c.staffId && c.staffId !== staffId) throw taken();
    if (input.picture?.length && !c.workspaceId) throw noPictureHere();
    await this.withLine(c.workspaceId, input, async (tx, now, body) => {
      const line = await tx.supportLine.create({ data: { conversationId, staffId, internal, body, createdAt: now }, select: { id: true } });
      if (!internal) {
        // Taken by whoever answers first; the guarded update keeps a second answer from taking it over.
        const { count } = await tx.supportConversation.updateMany({
          where: { id: conversationId, status: { not: "closed" }, OR: [{ staffId: null }, { staffId }] },
          data: { staffId, status: "waiting_on_merchant", ...(c.status === "waiting_on_merchant" ? {} : { statusSince: now }), lastLineAt: now, unreadByUser: true },
        });
        if (!count) throw taken();
      }
      await this.audit.record({ actor: staffActor(staffId), action: internal ? AuditAction.supportNoted : AuditAction.supportReplied, target: { type: AuditTarget.supportConversation, id: conversationId }, after: { lineId: line.id } }, tx);
      return { lineId: line.id, conversationId, started: false };
    });
    this.logger.info({ event: internal ? SupportEvent.staffNoted : SupportEvent.staffReplied, conversationId }, internal ? "Support note" : "Support reply");
    if (internal) this.realtime.supportStaffChanged(conversationId);
    else {
      this.realtime.supportChanged(c.userId, conversationId);
      await this.noticeIfAway(conversationId, c.userId);
    }
    return this.staffOne(conversationId);
  }

  /** Staff close a conversation; the user's next line starts another. */
  async close(conversationId: string, staffId: string): Promise<StaffSupportConversationDto> {
    await this.assertOpen();
    const now = this.clock.now();
    const c = await this.prisma.$transaction(async (tx) => {
      const found = await tx.supportConversation.findUnique({ where: { id: conversationId }, select: { status: true, userId: true } });
      if (!found) throw notFound();
      if (found.status === "closed") return found;
      await tx.supportConversation.update({ where: { id: conversationId }, data: { status: "closed", statusSince: now, closedAt: now, closedReason: "staff" } });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.supportClosed, target: { type: AuditTarget.supportConversation, id: conversationId }, after: { reason: "staff" } }, tx);
      return found;
    });
    this.realtime.supportChanged(c.userId, conversationId);
    return this.staffOne(conversationId);
  }

  /** A picture of any conversation, its notes' included. */
  async staffPicture(fileId: string, thumbnail: boolean): Promise<OpenedFile> {
    const line = await this.prisma.supportLine.findFirst({ where: { picture: { id: fileId } }, select: { picture: { select: { workspaceId: true } } } });
    if (!line?.picture) throw pictureNotFound();
    return this.files.open(line.picture.workspaceId, fileId, thumbnail ? "thumbnail" : undefined);
  }

  /** The staff members who may be given a conversation. */
  async answering(): Promise<Array<{ id: string; name: string }>> {
    const staff = await this.prisma.staffUser.findMany({ where: { disabledAt: null, role: { in: [...ANSWERING_ROLES] } }, orderBy: { displayName: "asc" }, select: { id: true, displayName: true } });
    return staff.map((s) => ({ id: s.id, name: s.displayName }));
  }

  // ---- The worker ----

  /** Closes what waited on the merchant 7 days with no word (`no_reply`). Returns how many. */
  async closeUnanswered(): Promise<number> {
    const now = this.clock.now();
    const stale = await this.prisma.supportConversation.findMany({ where: { status: "waiting_on_merchant", statusSince: { lte: noReplyBefore(now) } }, select: { id: true, userId: true }, take: 500 });
    let closedCount = 0;
    for (const c of stale) {
      const { count } = await this.prisma.supportConversation.updateMany({ where: { id: c.id, status: "waiting_on_merchant" }, data: { status: "closed", statusSince: now, closedAt: now, closedReason: "no_reply" } });
      if (count) {
        closedCount += 1;
        this.realtime.supportChanged(c.userId, c.id);
      }
    }
    if (closedCount) this.logger.info({ event: SupportEvent.closedNoReply, count: closedCount }, "Support conversations closed for no reply");
    return closedCount;
  }

  // ---- Shared ----

  private async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("support_chat"))) throw closed();
  }

  /** Stores the picture first (outside the transaction), then the line; a picture no line took is deleted. */
  private async withLine<T extends { lineId: string }>(workspaceId: string | null, input: SupportLineInput, write: (tx: Prisma.TransactionClient, now: Date, body: string) => Promise<T>): Promise<T> {
    const body = (input.body ?? "").trim();
    if (!body && !input.picture?.length) throw empty();
    if (input.picture?.length && !workspaceId) throw noPictureHere();
    const pictureId = input.picture?.length && workspaceId ? await this.files.storeSupportPicture(workspaceId, input.picture) : null;
    if (input.picture?.length && !pictureId) throw unsupported();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const written = await write(tx, this.clock.now(), body);
        if (pictureId && workspaceId) await this.files.attachSupportPicture(tx, workspaceId, pictureId, written.lineId);
        return written;
      });
    } catch (error) {
      if (pictureId && workspaceId) await this.files.dropSupportPicture(workspaceId, pictureId);
      throw error;
    }
  }

  private async userView(conversationId: string): Promise<SupportConversationDto> {
    const c = await this.prisma.supportConversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: { id: true, status: true, unreadByUser: true, createdAt: true, closedAt: true, lines: { where: { internal: false }, orderBy: { createdAt: "desc" }, take: SUPPORT_LINES_SHOWN, select: LINE } },
    });
    return { id: c.id, status: c.status, unread: c.unreadByUser, createdAt: c.createdAt.toISOString(), closedAt: c.closedAt?.toISOString() ?? null, lines: c.lines.reverse().map(lineView) };
  }

  /** The "support replied" email, when the user has no dashboard open and none went out this hour. */
  private async noticeIfAway(conversationId: string, userId: string): Promise<void> {
    if (await this.realtime.isOnline(userId)) return;
    const now = this.clock.now();
    const c = await this.prisma.supportConversation.findUnique({ where: { id: conversationId }, select: { noticedAt: true, user: { select: { name: true, email: true, locale: true } } } });
    if (!c || !mayNotice(c.noticedAt, now)) return;
    // Claimed first, so two replies at once send one email.
    const { count } = await this.prisma.supportConversation.updateMany({ where: { id: conversationId, noticedAt: c.noticedAt }, data: { noticedAt: now } });
    if (!count) return;
    await this.notifications.send({ template: "support_replied", to: c.user.email, locale: c.user.locale, params: { name: c.user.name, link: this.links.support() } }, `support_replied-${conversationId}-${String(now.getTime())}`);
  }
}
