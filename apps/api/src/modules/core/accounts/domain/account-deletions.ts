import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { type AuditActor, AuditAction, AuditLog, AuditTarget, staffActor, systemActor, userActor } from "@/infra/audit/audit.module";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { Locale } from "@/generated/prisma/enums";
import { FreeCredits } from "@/modules/core/entitlements/entitlements.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { DashboardLinks, UserSessionStore } from "@/modules/core/auth/auth.module";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { AccountLifecycle } from "./account-lifecycle";
import { AccountsEvent } from "./accounts.events";
import { notFound } from "./errors";
import { joinNames } from "./workspace-names";

/** Nobody works in the account from the request on; it is deleted this long after (deleting-accounts-and-users.md). */
export const DELETION_GRACE_MS = 14 * 24 * 60 * 60 * 1000;

/** An account, named by its workspaces: accounts have no name of their own. */
export type AccountRef = { id: string; workspaces: string[] };

export type AccountDeletionPreview = AccountRef & {
  /** The date a deletion is due: the scheduled one, else what asking now would give. */
  dueAt: Date;
  /** Set while a deletion is scheduled. */
  scheduledFor: Date | null;
  /** People other than the owner who lose access. */
  memberCount: number;
  /** The owner's user goes with the account: they are in no other account, or asked through "Delete my user". */
  userGoes: boolean;
  /** Other accounts they are in (an admin or a member), which keep their user. Empty when it goes. */
  staysIn: AccountRef[];
};

export type UserDeletionPreview = {
  /** They own no account: their user is deleted at once. */
  immediate: boolean;
  dueAt: Date;
  /** The account they own: deleted after the grace period, their user with it. */
  account: (AccountRef & { memberCount: number; scheduledFor: Date | null }) | null;
  /** Other accounts they are in, which they leave when their user goes. */
  leaves: AccountRef[];
};

type Person = { id: string; name: string; email: string; locale: Locale };

/**
 * Deleting accounts and users. Only the owner deletes an account, and a user owns at most one.
 * Their user is decided at the purge: it goes if they asked through "Delete my user" (`withUser`),
 * or if they are in no other account by then (deleting-accounts-and-users.md, Rules).
 */
@Injectable()
export class AccountDeletions {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly notifications: Notifications,
    private readonly links: DashboardLinks,
    private readonly sessions: UserSessionStore,
    private readonly flags: FeatureFlags,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
    private readonly lifecycle: AccountLifecycle,
    private readonly freeCredits: FreeCredits,
  ) {
    this.logger.setContext(AccountDeletions.name);
  }

  /** What deleting this account would delete, or what its scheduled deletion will. */
  async preview(userId: string, accountId: string): Promise<AccountDeletionPreview> {
    const [refs, row, memberCount, others] = await Promise.all([
      this.refs([accountId]),
      this.prisma.accountDeletion.findFirst({ where: { accountId, status: "scheduled" }, select: { dueAt: true, withUser: true } }),
      this.prisma.accountMember.count({ where: { accountId, role: { not: "owner" } } }),
      this.prisma.accountMember.findMany({ where: { userId, accountId: { not: accountId } }, orderBy: { createdAt: "asc" }, select: { accountId: true } }),
    ]);
    const userGoes = !!row?.withUser || others.length === 0;
    return {
      ...refs[0]!,
      dueAt: row?.dueAt ?? this.dueAt(),
      scheduledFor: row?.dueAt ?? null,
      memberCount,
      userGoes,
      staysIn: userGoes ? [] : await this.refs(others.map((m) => m.accountId)),
    };
  }

  /** What "Delete my user" would delete. */
  async previewUser(userId: string): Promise<UserDeletionPreview> {
    const mine = await this.prisma.accountMember.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { accountId: true, role: true } });
    const ownedId = mine.find((m) => m.role === "owner")?.accountId;
    const leaves = await this.refs(mine.filter((m) => m.role !== "owner").map((m) => m.accountId));
    if (!ownedId) return { immediate: true, dueAt: this.dueAt(), account: null, leaves };
    const [[owned], scheduled, memberCount] = await Promise.all([
      this.refs([ownedId]),
      this.scheduled([ownedId]),
      this.prisma.accountMember.count({ where: { accountId: ownedId, role: { not: "owner" } } }),
    ]);
    return { immediate: false, dueAt: this.dueAt(), account: { ...owned!, memberCount, scheduledFor: scheduled.get(ownedId) ?? null }, leaves };
  }

  /**
   * Schedules the account's deletion; it stops at once. The caller is its owner (the guard
   * checked). `withUser`: asked through "Delete my user".
   */
  async request(user: Person, accountId: string, withUser = false): Promise<Date> {
    const dueAt = this.dueAt();
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.accountDeletion.create({ data: { accountId, requestedById: user.id, requestedAt: this.clock.now(), dueAt, status: "scheduled", withUser } });
      await this.audit.record({ actor: userActor(user.id), action: AuditAction.accountDeletionRequested, target: { type: AuditTarget.account, id: accountId }, after: { deletionId: row.id, dueAt: dueAt.toISOString(), withUser } }, tx);
    });
    // Other modules end what they hold for the account (billing: its subscription, at once).
    await this.lifecycle.deletionScheduled(accountId);
    const preview = await this.preview(user.id, accountId);
    await this.notifications.send(
      {
        template: "account_deletion_started",
        to: user.email,
        locale: user.locale,
        params: { name: user.name, workspaces: joinNames(preview.workspaces, user.locale), dueAt: dueAt.toISOString(), userGoes: preview.userGoes, link: this.links.accountDeletion(accountId) },
      },
      `deletion-started-${accountId}-${this.clock.now().getTime()}`,
    );
    this.logger.info({ event: AccountsEvent.deletionRequested, accountId, userId: user.id }, "Account deletion requested");
    return dueAt;
  }

  /** Cancels a scheduled deletion: the account works again, as it was. Members are told. */
  async cancel(userId: string, accountId: string): Promise<void> {
    const canceled = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.accountDeletion.updateManyAndReturn({ where: { accountId, status: "scheduled" }, data: { status: "canceled", finishedAt: this.clock.now() }, select: { id: true } });
      if (rows.length === 0) return null;
      await this.audit.record({ actor: userActor(userId), action: AuditAction.accountDeletionCanceled, target: { type: AuditTarget.account, id: accountId }, before: { deletionId: rows[0]!.id } }, tx);
      return rows[0]!.id;
    });
    if (!canceled) throw notFound();

    const [account] = await this.refs([accountId]);
    for (const member of await this.people(accountId)) {
      if (member.id === userId) continue;
      await this.notifications.send(
        { template: "account_deletion_canceled", to: member.email, locale: member.locale, params: { name: member.name, workspaces: joinNames(account!.workspaces, member.locale) } },
        `deletion-canceled-${canceled}-${member.memberId}`,
      );
    }
    this.logger.info({ event: AccountsEvent.deletionCanceled, accountId, userId }, "Account deletion canceled");
  }

  /**
   * "Delete my user": without an account of their own, the user goes at once. An owner's account
   * is scheduled (or its scheduled deletion now takes the user too), and the user goes with it,
   * leaving any other account. Returns which happened.
   */
  async deleteUser(user: Person): Promise<"deleted" | "scheduled"> {
    const owned = await this.prisma.accountMember.findFirst({ where: { userId: user.id, role: "owner" }, select: { accountId: true } });
    if (owned) {
      const { count } = await this.prisma.accountDeletion.updateMany({ where: { accountId: owned.accountId, status: "scheduled" }, data: { withUser: true } });
      if (count > 0) {
        await this.audit.record({ actor: userActor(user.id), action: AuditAction.accountDeletionRequested, target: { type: AuditTarget.account, id: owned.accountId }, after: { withUser: true } });
        this.logger.info({ event: AccountsEvent.deletionRequested, accountId: owned.accountId, userId: user.id, withUser: true }, "Account deletion requested");
      } else {
        await this.request(user, owned.accountId, true);
      }
      return "scheduled";
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.user.delete({ where: { id: user.id } });
      await this.audit.record({ actor: userActor(user.id), action: AuditAction.userDeleted, target: { type: AuditTarget.user, id: user.id } }, tx);
    });
    await this.afterUserDeleted(user);
    return "deleted";
  }

  /**
   * Staff delete an account at once, with no grace period: a test account, or one whose owner asked.
   * It is the purge of a deletion due now, so nothing is deleted a second way; a deletion the owner
   * already scheduled is the one purged. The owner's user goes when they are in no other account,
   * and their email's mark for the free credits is cleared.
   */
  async deleteNow(accountId: string, staffId: string): Promise<void> {
    const owner = await this.prisma.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { userId: true, user: { select: { email: true } } } });
    if (!owner) throw notFound();
    const select = { id: true, accountId: true, requestedById: true, withUser: true } as const;
    const now = this.clock.now();
    let row = await this.prisma.accountDeletion.findFirst({ where: { accountId, status: "scheduled" }, select });
    if (!row) {
      row = await this.prisma.accountDeletion.create({ data: { accountId, requestedById: owner.userId, requestedAt: now, dueAt: now, status: "scheduled" }, select });
      // As when the owner asks: other modules end what they hold (billing: its subscription).
      await this.lifecycle.deletionScheduled(accountId);
    }
    await this.purgeOne(row, staffActor(staffId));
    // A staff deletion is a clean start: the owner's email may have the free credits again.
    await this.freeCredits.forget(owner.user.email);
    this.logger.info({ event: AccountsEvent.deletedByStaff, accountId, actorId: staffId }, "Account deleted by staff");
  }

  /** Accounts whose deletion is due now: what the next purge would delete. */
  countDue(): Promise<number> {
    return this.prisma.accountDeletion.count({ where: { status: "scheduled", dueAt: { lte: this.clock.now() } } });
  }

  /**
   * Deletes every account whose grace period has passed, one at a time. A failure waits for the next run.
   * `shouldStop` is asked before each account: the retention runner's time budget.
   */
  async purgeDue(shouldStop: () => boolean = () => false): Promise<{ purged: number; failed: number; paused: boolean }> {
    if (await this.flags.isEnabled("account_purge_paused")) {
      this.logger.warn({ event: AccountsEvent.purgePaused }, "Account purge paused by flag");
      return { purged: 0, failed: 0, paused: true };
    }
    const due = await this.prisma.accountDeletion.findMany({ where: { status: "scheduled", dueAt: { lte: this.clock.now() } }, orderBy: { dueAt: "asc" }, select: { id: true, accountId: true, requestedById: true, withUser: true } });
    let purged = 0;
    let failed = 0;
    for (const row of due) {
      if (shouldStop()) break;
      try {
        await this.purgeOne(row);
        purged++;
      } catch (err) {
        failed++;
        this.logger.error({ event: AccountsEvent.purgeFailed, deletionId: row.id, accountId: row.accountId, err }, "Account purge failed");
      }
    }
    this.logger.info({ event: AccountsEvent.purgeRan, due: due.length, purged, failed }, "Account purge ran");
    await this.counters.add("purge_failed", failed);
    await this.counters.markRun("purge_ran");
    return { purged, failed, paused: false };
  }

  private async purgeOne(row: { id: string; accountId: string; requestedById: string; withUser: boolean }, actor: AuditActor = systemActor()): Promise<void> {
    const [account] = await this.refs([row.accountId]);
    const people = await this.people(row.accountId);
    const requester = await this.prisma.user.findUnique({ where: { id: row.requestedById }, select: { id: true, name: true, email: true, locale: true } });

    const userDeleted = await this.prisma.$transaction(async (tx) => {
      // Payments stay, without their account (ON DELETE SET NULL). What each payment charged stays; the workspace names on its lines do not (billing.payment_line_names).
      await tx.paymentLine.updateMany({ where: { payment: { accountId: row.accountId } }, data: { workspaceName: null } });
      // Workspaces, members, access rows, invites and suspensions go with it (ON DELETE CASCADE).
      await tx.account.deleteMany({ where: { id: row.accountId } });
      // Recovery requests hold no foreign key (admin-views-bounces-and-recovery.md): deleted here, with the answers.
      await tx.accountRecoveryRequest.deleteMany({ where: { accountId: row.accountId } });
      // Their other memberships go with the user (ON DELETE CASCADE).
      const goes = !!requester && (row.withUser || (await tx.accountMember.count({ where: { userId: requester.id } })) === 0);
      if (goes) await tx.user.delete({ where: { id: requester.id } });
      await tx.accountDeletion.update({ where: { id: row.id }, data: { status: "completed", finishedAt: this.clock.now(), userDeleted: goes } });
      await this.audit.record({ actor, action: AuditAction.accountDeleted, target: { type: AuditTarget.account, id: row.accountId }, after: { deletionId: row.id, userDeleted: goes, byStaff: actor.type === "staff" } }, tx);
      return goes;
    });

    for (const person of people) {
      await this.notifications.send(
        { template: "account_deleted", to: person.email, locale: person.locale, params: { name: person.name, workspaces: joinNames(account?.workspaces ?? [], person.locale) } },
        `account-deleted-${row.id}-${person.memberId}`,
      );
    }
    if (userDeleted && requester) await this.afterUserDeleted(requester);
    this.logger.info({ event: AccountsEvent.accountPurged, deletionId: row.id, accountId: row.accountId, userDeleted, membersNotified: people.length }, "Account purged");
  }

  /** Ends the deleted user's sessions and sends the last email. Job ids hold ids only: they are logged. */
  private async afterUserDeleted(user: Person): Promise<void> {
    await this.sessions.revokeAll(user.id);
    await this.notifications.send({ template: "user_deleted", to: user.email, locale: user.locale, params: { name: user.name } }, `user-deleted-${user.id}`);
    this.logger.info({ event: AccountsEvent.userDeleted, userId: user.id }, "User deleted");
  }

  private dueAt(): Date {
    return new Date(this.clock.now().getTime() + DELETION_GRACE_MS);
  }

  /** Accounts by id, named by their workspaces (oldest first), in the order given. */
  private async refs(accountIds: string[]): Promise<AccountRef[]> {
    if (accountIds.length === 0) return [];
    const rows = await this.prisma.workspace.findMany({ where: { accountId: { in: accountIds } }, orderBy: { createdAt: "asc" }, select: { accountId: true, name: true } });
    return accountIds.map((id) => ({ id, workspaces: rows.filter((r) => r.accountId === id).map((r) => r.name) }));
  }

  private async scheduled(accountIds: string[]): Promise<Map<string, Date>> {
    const rows = await this.prisma.accountDeletion.findMany({ where: { accountId: { in: accountIds }, status: "scheduled" }, select: { accountId: true, dueAt: true } });
    return new Map(rows.map((r) => [r.accountId, r.dueAt]));
  }

  private async people(accountId: string): Promise<(Person & { memberId: string })[]> {
    const rows = await this.prisma.accountMember.findMany({ where: { accountId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, user: { select: { id: true, name: true, email: true, locale: true } } } });
    return rows.map((r) => ({ memberId: r.id, ...r.user }));
  }
}
