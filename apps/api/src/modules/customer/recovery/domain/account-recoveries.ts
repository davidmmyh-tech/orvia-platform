import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AuditAction, AuditLog, AuditTarget, staffActor, userActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import type { AccountRecoveryRejection, Locale } from "../../../../generated/prisma/enums";
import { FeatureFlags } from "../../../admin/flags/flags.module";
import { DashboardLinks, EmailQuota, hashToken, looksLikeToken, newToken, normalizeEmail, SignInLimiter, tokenInvalid, UserSessionStore } from "../../auth/auth.module";
import { accountPendingDeletion } from "../../accounts/accounts.module";
import { Notifications } from "../../notifications/notifications.module";
import { emailTaken, recoveryClosed, recoveryCooldown, recoveryLimit, recoveryStale, recoveryUnconfirmed, requestNotFound, wrongStatus } from "./errors";
import { RecoveryEvent } from "./recovery.events";
import type { RecoveryAnswers } from "./recovery-answers";

/** The confirm link in the new address works this long. */
export const RECOVERY_CONFIRM_MS = 24 * 60 * 60 * 1000;
/** An admin approves this long after linking at the earliest: the owner's time to say "This wasn't me". */
export const RECOVERY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
/** The set-password link sent on approval works this long. */
export const RECOVERY_PASSWORD_MS = 24 * 60 * 60 * 1000;
/** At most this many requests linked to one account in a week. */
export const RECOVERY_LINKS_PER_WEEK = 3;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface RecoveryInput {
  name: string;
  newEmail: string;
  /** Null when the person does not remember it. */
  oldEmail: string | null;
  locale: Locale;
  answers: RecoveryAnswers;
}

/** When a linked request can be approved. */
export const approvableAt = (linkedAt: Date) => new Date(linkedAt.getTime() + RECOVERY_COOLDOWN_MS);

/**
 * Lost owner recovery (admin-views-bounces-and-recovery.md): an owner who lost their email and
 * password asks, staff link the request to the account it describes, and an admin approves.
 * Ownership never moves; approval changes the owner's sign-in email. Nothing here judges an answer.
 */
@Injectable()
export class AccountRecoveries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly notifications: Notifications,
    private readonly links: DashboardLinks,
    private readonly quota: EmailQuota,
    private readonly sessions: UserSessionStore,
    private readonly limiter: SignInLimiter,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AccountRecoveries.name);
  }

  /** Stores the request and emails a confirm link to the new address. Answers the same whatever the account. */
  async request(input: RecoveryInput): Promise<void> {
    if (!(await this.flags.isEnabled("account_recovery"))) throw recoveryClosed();
    const now = this.clock.now();
    const newEmail = normalizeEmail(input.newEmail);
    const { token, hash } = newToken();
    const row = await this.prisma.accountRecoveryRequest.create({
      data: {
        status: "unconfirmed",
        locale: input.locale,
        name: input.name.trim(),
        newEmail,
        oldEmail: input.oldEmail ? normalizeEmail(input.oldEmail) : null,
        answers: input.answers,
        confirmTokenHash: hash,
        confirmExpiresAt: new Date(now.getTime() + RECOVERY_CONFIRM_MS),
        requestedAt: now,
      },
      select: { id: true },
    });
    // Stored either way; the email is capped per address so nobody floods an inbox through this form.
    if (await this.quota.take("recovery", newEmail)) {
      await this.notifications.send(
        { template: "recovery_confirm", to: newEmail, locale: input.locale, params: { name: input.name.trim(), link: this.links.confirmRecovery(token) } },
        `recovery-confirm-${row.id}`,
      );
    }
    this.logger.info({ event: RecoveryEvent.requested, requestId: row.id, oldEmailGiven: input.oldEmail !== null }, "Recovery requested");
  }

  /**
   * The person opened the link: the request waits for staff. When the old email they gave is an
   * owner's, it is linked to that account at once (if the account can take it).
   */
  async confirm(token: string): Promise<void> {
    if (!looksLikeToken(token)) throw tokenInvalid();
    const now = this.clock.now();
    const row = await this.prisma.accountRecoveryRequest.findUnique({ where: { confirmTokenHash: hashToken(token) }, select: { id: true, status: true, confirmExpiresAt: true, oldEmail: true } });
    if (!row || row.status !== "unconfirmed") throw tokenInvalid();
    if (row.confirmExpiresAt <= now) {
      await this.prisma.accountRecoveryRequest.update({ where: { id: row.id }, data: { status: "expired", confirmTokenHash: null } });
      this.logger.info({ event: RecoveryEvent.expired, requestId: row.id }, "Recovery request expired");
      throw tokenInvalid();
    }
    await this.prisma.accountRecoveryRequest.update({ where: { id: row.id }, data: { status: "waiting", confirmedAt: now, confirmTokenHash: null } });
    this.logger.info({ event: RecoveryEvent.confirmed, requestId: row.id }, "Recovery request confirmed");

    if (!row.oldEmail) return;
    const owned = await this.prisma.accountMember.findFirst({ where: { role: "owner", user: { email: row.oldEmail } }, select: { accountId: true } });
    if (!owned) return;
    // Staff link it by hand when the account cannot take it now (limit, deletion).
    await this.link(row.id, owned.accountId, null).catch(() => undefined);
  }

  /** Unconfirmed requests whose link ran out become `expired`. Run before listing. */
  async expireStale(): Promise<void> {
    const { count } = await this.prisma.accountRecoveryRequest.updateMany({ where: { status: "unconfirmed", confirmExpiresAt: { lte: this.clock.now() } }, data: { status: "expired", confirmTokenHash: null } });
    if (count > 0) this.logger.info({ event: RecoveryEvent.expired, count }, "Recovery requests expired");
  }

  /**
   * Links a confirmed request to the account it describes and warns the owner's current address.
   * `staffId` null: linked by the old email, at confirmation.
   */
  async link(requestId: string, accountId: string, staffId: string | null): Promise<void> {
    const now = this.clock.now();
    const owner = await this.prisma.$transaction(async (tx) => {
      const row = await tx.accountRecoveryRequest.findUnique({ where: { id: requestId }, select: { status: true } });
      if (!row) throw requestNotFound();
      if (row.status === "unconfirmed") throw recoveryUnconfirmed();
      if (row.status !== "waiting") throw wrongStatus(row.status);

      const member = await tx.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { user: { select: { id: true, name: true, email: true, locale: true } } } });
      if (!member) throw requestNotFound();
      if ((await tx.accountDeletion.count({ where: { accountId, status: "scheduled" } })) > 0) throw accountPendingDeletion();
      const thisWeek = await tx.accountRecoveryRequest.count({ where: { accountId, linkedAt: { gt: new Date(now.getTime() - WEEK_MS) } } });
      if (thisWeek >= RECOVERY_LINKS_PER_WEEK) throw recoveryLimit();

      const updated = await tx.accountRecoveryRequest.updateMany({
        where: { id: requestId, status: "waiting" },
        data: { status: "linked", accountId, userId: member.user.id, linkedAt: now, linkedById: staffId },
      });
      if (updated.count === 0) throw wrongStatus("changed");
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.accountRecoveryLinked, target: { type: AuditTarget.recoveryRequest, id: requestId }, after: { accountId, automatic: staffId === null } }, tx);
      return member.user;
    });

    await this.notifications.send(
      { template: "recovery_requested", to: owner.email, locale: owner.locale, params: { name: owner.name, link: this.links.signIn() } },
      `recovery-requested-${requestId}-${now.getTime()}`,
    );
    this.logger.info({ event: RecoveryEvent.linked, requestId, accountId, actorId: staffId, automatic: staffId === null }, "Recovery request linked");
  }

  /** Back to `waiting`, for a wrong link. */
  async unlink(requestId: string, staffId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.accountRecoveryRequest.findUnique({ where: { id: requestId }, select: { status: true, accountId: true } });
      if (!row) throw requestNotFound();
      if (row.status !== "linked") throw wrongStatus(row.status);
      await tx.accountRecoveryRequest.update({ where: { id: requestId }, data: { status: "waiting", accountId: null, userId: null, linkedAt: null, linkedById: null } });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.accountRecoveryUnlinked, target: { type: AuditTarget.recoveryRequest, id: requestId }, before: { accountId: row.accountId } }, tx);
    });
    this.logger.info({ event: RecoveryEvent.unlinked, requestId, actorId: staffId }, "Recovery request unlinked");
  }

  /**
   * The owner signs in with the new address from now on: every session ends, open links stop,
   * and a set-password link goes to the new address. Their account, workspaces and team stay.
   */
  async approve(requestId: string, staffId: string, note: string): Promise<void> {
    const now = this.clock.now();
    const { token, hash } = newToken();
    const done = await this.prisma.$transaction(async (tx) => {
      const row = await tx.accountRecoveryRequest.findUnique({ where: { id: requestId } });
      if (!row) throw requestNotFound();
      if (row.status !== "linked" || !row.accountId || !row.userId || !row.linkedAt) throw wrongStatus(row.status);
      if (approvableAt(row.linkedAt) > now) throw recoveryCooldown(approvableAt(row.linkedAt));

      const owner = await tx.accountMember.findFirst({ where: { accountId: row.accountId, userId: row.userId, role: "owner" }, select: { user: { select: { id: true, email: true, name: true, locale: true } } } });
      if (!owner) throw recoveryStale();
      const taken = await tx.user.findUnique({ where: { email: row.newEmail }, select: { id: true } });
      if (taken && taken.id !== owner.user.id) throw emailTaken();

      await tx.user.update({ where: { id: owner.user.id }, data: { email: row.newEmail } });
      await tx.userToken.deleteMany({ where: { userId: owner.user.id } });
      await tx.userToken.create({ data: { userId: owner.user.id, kind: "password_reset", tokenHash: hash, expiresAt: new Date(now.getTime() + RECOVERY_PASSWORD_MS), createdAt: now } });
      // Sign-ups waiting for the new address can never complete now.
      await tx.pendingSignup.deleteMany({ where: { email: row.newEmail } });
      await tx.accountRecoveryRequest.update({ where: { id: requestId }, data: { status: "approved", decidedAt: now, decidedById: staffId, staffNote: note.trim() } });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.accountRecoveryApproved, target: { type: AuditTarget.user, id: owner.user.id }, after: { requestId, accountId: row.accountId } }, tx);
      const others = await tx.accountMember.findMany({ where: { accountId: row.accountId, userId: { not: owner.user.id } }, select: { user: { select: { id: true, email: true, name: true, locale: true } } } });
      return { owner: owner.user, newEmail: row.newEmail, accountId: row.accountId, others: others.map((m) => m.user) };
    });

    await this.sessions.revokeAll(done.owner.id);
    await this.limiter.clear(done.owner.email);
    const { owner } = done;
    await this.notifications.send(
      { template: "recovery_approved", to: done.newEmail, locale: owner.locale, params: { name: owner.name, link: this.links.resetPassword(token) } },
      `recovery-approved-${requestId}`,
    );
    await this.notifications.send({ template: "email_changed", to: owner.email, locale: owner.locale, params: { name: owner.name } }, `recovery-old-address-${requestId}`);
    for (const person of done.others) {
      await this.notifications.send(
        { template: "owner_email_changed", to: person.email, locale: person.locale, params: { name: person.name, ownerName: owner.name } },
        `recovery-members-${requestId}-${person.id}`,
      );
    }
    this.logger.info({ event: RecoveryEvent.approved, requestId, accountId: done.accountId, userId: owner.id, actorId: staffId }, "Recovery request approved");
  }

  /** Closes a confirmed request; the person hears "we could not verify", never why. */
  async reject(requestId: string, staffId: string, reason: AccountRecoveryRejection, note: string | null): Promise<void> {
    const now = this.clock.now();
    const row = await this.prisma.$transaction(async (tx) => {
      const found = await tx.accountRecoveryRequest.findUnique({ where: { id: requestId }, select: { status: true, newEmail: true, name: true, locale: true } });
      if (!found) throw requestNotFound();
      if (found.status !== "waiting" && found.status !== "linked") throw wrongStatus(found.status);
      await tx.accountRecoveryRequest.update({ where: { id: requestId }, data: { status: "rejected", decidedAt: now, decidedById: staffId, rejection: reason, staffNote: note?.trim() || null } });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.accountRecoveryRejected, target: { type: AuditTarget.recoveryRequest, id: requestId }, after: { reason } }, tx);
      return found;
    });
    await this.notifications.send({ template: "recovery_not_verified", to: row.newEmail, locale: row.locale, params: { name: row.name } }, `recovery-rejected-${requestId}`);
    this.logger.info({ event: RecoveryEvent.rejected, requestId, reason, actorId: staffId }, "Recovery request rejected");
  }

  /** "This wasn't me": the signed-in owner cancels every request linked to them. False when there was none. */
  async cancelByOwner(userId: string): Promise<boolean> {
    const now = this.clock.now();
    const ids = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.accountRecoveryRequest.updateManyAndReturn({ where: { userId, status: "linked" }, data: { status: "canceled", decidedAt: now }, select: { id: true } });
      for (const { id } of rows) {
        await this.audit.record({ actor: userActor(userId), action: AuditAction.accountRecoveryCanceled, target: { type: AuditTarget.recoveryRequest, id } }, tx);
      }
      return rows.map((r) => r.id);
    });
    for (const requestId of ids) this.logger.info({ event: RecoveryEvent.canceled, requestId, userId }, "Recovery request canceled by the owner");
    return ids.length > 0;
  }

  /** How many requests were linked to the account in the last week (the limit is 3). */
  linkedThisWeek(accountId: string): Promise<number> {
    return this.prisma.accountRecoveryRequest.count({ where: { accountId, linkedAt: { gt: new Date(this.clock.now().getTime() - WEEK_MS) } } });
  }
}

