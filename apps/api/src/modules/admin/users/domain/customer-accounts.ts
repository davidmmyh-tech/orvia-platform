import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { Prisma } from "../../../../generated/prisma/client";
import type { AccountSuspensionReason } from "../../../../generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { DailyCounters } from "../../../../infra/metrics/daily-counters";
import { normalizeEmail } from "../../../customer/auth/auth.module";
import { emailHash, Notifications } from "../../../customer/notifications/notifications.module";
import { toAuditEvent } from "../../audit/audit.module";
import type { CustomerAccountDetailDto, CustomerAccountPageDto, CustomerAccountSummaryDto, CustomerOverviewDto } from "./customer-account.dto";
import { UsersEvent } from "./users.events";

const PAGE = 25;
const DAYS = 30;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Account not found");
const iso = (date: Date | null) => (date ? date.toISOString() : null);

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [at, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const date = new Date(at ?? "");
  if (!id || Number.isNaN(date.getTime())) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Invalid cursor");
  return { at: date, id };
}
const encodeCursor = (at: Date, id: string) => Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");

/**
 * Staff views of customer accounts (admin-views-bounces-and-recovery.md): read-only, except
 * suspending, which staff do by hand for now.
 */
@Injectable()
export class CustomerAccounts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly notifications: Notifications,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CustomerAccounts.name);
  }

  /** Newest first. `q`: an owner's exact email, else part of a workspace or owner name. */
  async list(q: string | undefined, cursor: string | undefined): Promise<CustomerAccountPageDto> {
    const search = q?.trim();
    const filters: Prisma.AccountWhereInput[] = [];
    if (search) {
      filters.push(
        search.includes("@")
          ? { members: { some: { role: "owner", user: { email: normalizeEmail(search) } } } }
          : { OR: [{ workspaces: { some: { name: { contains: search, mode: "insensitive" } } } }, { members: { some: { role: "owner", user: { name: { contains: search, mode: "insensitive" } } } } }] },
      );
    }
    if (cursor) {
      const after = decodeCursor(cursor);
      filters.push({ OR: [{ createdAt: { lt: after.at } }, { createdAt: after.at, id: { lt: after.id } }] });
    }
    const rows = await this.prisma.account.findMany({
      where: { AND: filters },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE + 1,
      select: {
        id: true,
        billingCountry: true,
        currency: true,
        createdAt: true,
        workspaces: { orderBy: { createdAt: "asc" }, select: { name: true } },
        members: { where: { role: "owner" }, select: { user: { select: { name: true, email: true } } } },
        _count: { select: { members: true } },
        suspensions: { where: { liftedAt: null }, select: { id: true } },
      },
    });
    const page = rows.slice(0, PAGE);
    const deletions = await this.prisma.accountDeletion.findMany({ where: { accountId: { in: page.map((a) => a.id) }, status: "scheduled" }, select: { accountId: true, dueAt: true } });
    const due = new Map(deletions.map((d) => [d.accountId, d.dueAt]));
    const items: CustomerAccountSummaryDto[] = page.map((a) => ({
      id: a.id,
      ownerName: a.members[0]?.user.name ?? "",
      ownerEmail: a.members[0]?.user.email ?? "",
      workspaceNames: a.workspaces.map((w) => w.name),
      memberCount: a._count.members,
      billingCountry: a.billingCountry,
      currency: a.currency,
      createdAt: a.createdAt.toISOString(),
      deletionScheduledFor: iso(due.get(a.id) ?? null),
      suspended: a.suspensions.length > 0,
    }));
    const last = page.at(-1);
    return { items, nextCursor: rows.length > PAGE && last ? encodeCursor(last.createdAt, last.id) : null };
  }

  async detail(accountId: string): Promise<CustomerAccountDetailDto> {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        billingCountry: true,
        currency: true,
        createdAt: true,
        activatedAt: true,
        members: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, role: true, createdAt: true, user: { select: { id: true, name: true, email: true, lastLoginAt: true } } } },
        workspaces: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, createdAt: true } },
        invites: { where: { expiresAt: { gt: this.clock.now() } }, orderBy: { createdAt: "desc" }, select: { email: true, createdAt: true, expiresAt: true } },
        suspensions: { orderBy: { suspendedAt: "desc" } },
      },
    });
    if (!account) throw notFound();

    const members = [...account.members].sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"));
    const suppressed = new Set(
      (await this.prisma.emailSuppression.findMany({ where: { emailHash: { in: members.map((m) => emailHash(m.user.email)) } }, select: { emailHash: true } })).map((s) => s.emailHash),
    );
    const staffIds = [...new Set(account.suspensions.flatMap((s) => [s.suspendedById, s.liftedById]).filter((id): id is string => !!id))];
    const staff = new Map((await this.prisma.staffUser.findMany({ where: { id: { in: staffIds } }, select: { id: true, displayName: true } })).map((s) => [s.id, s.displayName]));
    const [deletions, recoveryIds] = await Promise.all([
      this.prisma.accountDeletion.findMany({ where: { accountId }, orderBy: { requestedAt: "desc" } }),
      this.prisma.accountRecoveryRequest.findMany({ where: { accountId }, select: { id: true } }),
    ]);
    const targets = [
      { targetType: AuditTarget.account, targetId: accountId },
      ...account.workspaces.map((w) => ({ targetType: AuditTarget.workspace, targetId: w.id })),
      ...members.map((m) => ({ targetType: AuditTarget.member, targetId: m.id })),
      ...members.map((m) => ({ targetType: AuditTarget.user, targetId: m.user.id })),
      ...recoveryIds.map((r) => ({ targetType: AuditTarget.recoveryRequest, targetId: r.id })),
    ];
    const events = await this.prisma.auditEvent.findMany({ where: { OR: targets }, orderBy: [{ occurredAt: "desc" }, { id: "desc" }], take: 50 });

    return {
      id: account.id,
      billingCountry: account.billingCountry,
      currency: account.currency,
      createdAt: account.createdAt.toISOString(),
      activatedAt: iso(account.activatedAt),
      members: members.map((m) => ({
        userId: m.user.id,
        name: m.user.name,
        email: m.user.email,
        role: m.role,
        joinedAt: m.createdAt.toISOString(),
        lastSignInAt: iso(m.user.lastLoginAt),
        emailSuppressed: suppressed.has(emailHash(m.user.email)),
      })),
      workspaces: account.workspaces.map((w) => ({ id: w.id, name: w.name, createdAt: w.createdAt.toISOString() })),
      openInvites: account.invites.map((i) => ({ email: i.email, createdAt: i.createdAt.toISOString(), expiresAt: i.expiresAt.toISOString() })),
      deletions: deletions.map((d) => ({ status: d.status, requestedAt: d.requestedAt.toISOString(), dueAt: d.dueAt.toISOString(), finishedAt: iso(d.finishedAt) })),
      suspensions: account.suspensions.map((s) => ({
        reason: s.reason,
        message: s.message,
        suspendedAt: s.suspendedAt.toISOString(),
        suspendedBy: staff.get(s.suspendedById) ?? "",
        liftedAt: iso(s.liftedAt),
        liftedBy: s.liftedById ? (staff.get(s.liftedById) ?? "") : null,
      })),
      recentActivity: events.map(toAuditEvent),
    };
  }

  async overview(): Promise<CustomerOverviewDto> {
    const { days, series } = await this.counters.read(DAYS);
    const since = new Date(`${days[0]}T00:00:00.000Z`);
    const dayIndex = (date: Date) => days.indexOf(date.toISOString().slice(0, 10));
    const perDay = (dates: Date[]) => {
      const values = days.map(() => 0);
      for (const date of dates) {
        const index = dayIndex(date);
        if (index >= 0) values[index]! += 1;
      }
      return values;
    };

    const [suppressions, invitesSent, joined, deletionsRequested, deletionsCompleted, recoveryRequests, accounts, members, deletionsScheduled, suspended, waiting, purgeLastRunAt] = await Promise.all([
      this.prisma.emailSuppression.findMany({ where: { createdAt: { gte: since } }, select: { reason: true, createdAt: true } }),
      this.prisma.auditEvent.findMany({ where: { action: AuditAction.inviteCreated, occurredAt: { gte: since } }, select: { occurredAt: true } }),
      this.prisma.auditEvent.findMany({ where: { action: AuditAction.memberJoined, occurredAt: { gte: since } }, select: { occurredAt: true } }),
      this.prisma.accountDeletion.findMany({ where: { requestedAt: { gte: since } }, select: { requestedAt: true } }),
      this.prisma.accountDeletion.findMany({ where: { status: "completed", finishedAt: { gte: since } }, select: { finishedAt: true } }),
      this.prisma.accountRecoveryRequest.findMany({ where: { requestedAt: { gte: since } }, select: { requestedAt: true } }),
      this.prisma.account.count(),
      this.prisma.accountMember.count(),
      this.prisma.accountDeletion.count({ where: { status: "scheduled" } }),
      this.prisma.accountSuspension.count({ where: { liftedAt: null } }),
      this.prisma.accountRecoveryRequest.findMany({ where: { status: { in: ["waiting", "linked"] } }, orderBy: { confirmedAt: "asc" }, select: { confirmedAt: true } }),
      this.counters.lastRun("purge_ran"),
    ]);

    return {
      days,
      series: [
        ...Object.entries(series).map(([name, values]) => ({ name, values })),
        { name: "bounces", values: perDay(suppressions.filter((s) => s.reason === "bounced").map((s) => s.createdAt)) },
        { name: "complaints", values: perDay(suppressions.filter((s) => s.reason === "complained").map((s) => s.createdAt)) },
        { name: "invites_sent", values: perDay(invitesSent.map((e) => e.occurredAt)) },
        { name: "invites_accepted", values: perDay(joined.map((e) => e.occurredAt)) },
        { name: "deletions_requested", values: perDay(deletionsRequested.map((d) => d.requestedAt)) },
        { name: "deletions_completed", values: perDay(deletionsCompleted.map((d) => d.finishedAt!)) },
        { name: "recovery_requests", values: perDay(recoveryRequests.map((r) => r.requestedAt)) },
      ],
      accounts,
      members,
      deletionsScheduled,
      suspended,
      recoveryWaiting: waiting.length,
      recoveryOldestAt: iso(waiting[0]?.confirmedAt ?? null),
      purgeLastRunAt: purgeLastRunAt ?? null,
    };
  }

  /** Stops the account by hand: nobody works in it until staff lift it. The owner is emailed the reason. */
  async suspend(accountId: string, staffId: string, reason: AccountSuspensionReason, message: string | null): Promise<void> {
    const now = this.clock.now();
    const text = message?.trim() || null;
    const owner = await this.prisma.$transaction(async (tx) => {
      const found = await tx.account.findUnique({ where: { id: accountId }, select: { members: { where: { role: "owner" }, select: { user: { select: { id: true, name: true, email: true, locale: true } } } } } });
      if (!found) throw notFound();
      if ((await tx.accountSuspension.count({ where: { accountId, liftedAt: null } })) > 0) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "Already suspended");
      await tx.accountSuspension.create({ data: { accountId, reason, message: text, suspendedAt: now, suspendedById: staffId } });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.accountSuspended, target: { type: AuditTarget.account, id: accountId }, after: { reason, withMessage: text !== null } }, tx);
      return found.members[0]?.user ?? null;
    });
    if (owner) {
      await this.notifications.send(
        { template: "account_suspended", to: owner.email, locale: owner.locale, params: { name: owner.name, reason, message: text } },
        `account-suspended-${accountId}-${now.getTime()}`,
      );
    }
    this.logger.info({ event: UsersEvent.accountSuspended, accountId, reason, actorId: staffId }, "Account suspended by staff");
  }

  async lift(accountId: string, staffId: string): Promise<void> {
    const now = this.clock.now();
    const owner = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.accountSuspension.updateManyAndReturn({ where: { accountId, liftedAt: null }, data: { liftedAt: now, liftedById: staffId }, select: { reason: true } });
      if (rows.length === 0) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Not suspended");
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.accountSuspensionLifted, target: { type: AuditTarget.account, id: accountId }, before: { reason: rows[0]!.reason } }, tx);
      const member = await tx.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { user: { select: { name: true, email: true, locale: true } } } });
      return member?.user ?? null;
    });
    if (owner) {
      await this.notifications.send({ template: "account_suspension_lifted", to: owner.email, locale: owner.locale, params: { name: owner.name } }, `account-unsuspended-${accountId}-${now.getTime()}`);
    }
    this.logger.info({ event: UsersEvent.accountSuspensionLifted, accountId, actorId: staffId }, "Account suspension lifted by staff");
  }
}

