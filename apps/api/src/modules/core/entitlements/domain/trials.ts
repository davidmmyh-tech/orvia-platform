import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "@/config/app-config";
import type { Prisma } from "@/generated/prisma/client";
import type { Locale } from "@/generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { type EmailMessage, emailHash, Notifications } from "@/modules/core/notifications/notifications.module";
import { Credits } from "./credits";
import { TrialsEvent } from "./entitlements.events";
import { accountNotFound, invalidField, noTrial } from "./errors";

/** The one trial setting's row id. */
export const TRIAL_SETTING_ID = "product";
const DAY_MS = 24 * 60 * 60 * 1000;
/** The "ends soon" email goes this long before the end. */
const NOTICE_BEFORE_MS = 3 * DAY_MS;

interface Owner {
  name: string;
  email: string;
  locale: Locale;
}

/**
 * Trials (trial-and-limits.md, Trial): given at activation from the setting then in force, one per
 * owner email; ended early by a first subscription payment; moved by staff; announced by email.
 */
@Injectable()
export class Trials {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: Notifications,
    private readonly credits: Credits,
    private readonly audit: AuditLog,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Trials.name);
  }

  /**
   * Gives or refuses the account's trial, once, inside the transaction that activates it; while the
   * trial is off nothing is decided, so the account gets it when it is turned on. Returns true when a
   * trial started: then call `announce` after the transaction commits.
   */
  async decide(tx: Prisma.TransactionClient, accountId: string): Promise<boolean> {
    const now = this.clock.now();
    const account = await tx.account.findUnique({ where: { id: accountId }, select: { activatedAt: true, trialDecidedAt: true } });
    if (!account?.activatedAt || account.trialDecidedAt) return false;
    const setting = await tx.trialSetting.findUnique({ where: { id: TRIAL_SETTING_ID } });
    // Every account gets the trial: one activated while it is off waits, undecided, and gets it
    // when staff turn it on (backfill).
    if (!setting?.enabled) {
      this.logger.info({ event: TrialsEvent.notGiven, accountId, reason: "trial_off" }, "No trial yet: the trial is off");
      return false;
    }
    await tx.account.update({ where: { id: accountId }, data: { trialDecidedAt: now } });

    const owner = await tx.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { user: { select: { email: true } } } });
    // An account that already paid (older accounts, given trials late) has no use for one.
    const paid = (await tx.subscription.count({ where: { accountId, activatedAt: { not: null } } })) > 0;
    if (!owner || paid) {
      this.logger.info({ event: TrialsEvent.notGiven, accountId, reason: paid ? "already_paid" : "no_owner" }, "No trial");
      return false;
    }
    const claimed = await tx.trialClaim.createMany({ data: [{ emailHash: emailHash(owner.user.email), claimedAt: now }], skipDuplicates: true });
    if (claimed.count === 0) {
      this.logger.info({ event: TrialsEvent.notGiven, accountId, reason: "email_had_trial" }, "No trial: the owner's email had one");
      return false;
    }
    const endsAt = new Date(now.getTime() + setting.days * DAY_MS);
    await tx.accountTrial.create({ data: { accountId, startsAt: now, endsAt, days: setting.days, limits: setting.limits as Prisma.InputJsonValue, includesMarketing: setting.includesMarketing } });
    // The trial's monthly credits, reset on this day of the month (add-ons-and-credits.md).
    await this.credits.startCycle(tx, accountId, now);
    this.logger.info({ event: TrialsEvent.started, accountId, days: setting.days }, "Trial started");
    return true;
  }

  /** The "trial started" email, once per account. */
  async announce(accountId: string): Promise<void> {
    const trial = await this.prisma.accountTrial.findUnique({ where: { accountId }, select: { endsAt: true } });
    if (!trial) return;
    await this.toOwner(accountId, `trial-started-${accountId}`, (o) => ({ template: "trial_started", to: o.email, locale: o.locale, params: { name: o.name, endsOn: trial.endsAt.toISOString(), link: this.billingLink(accountId) } }));
  }

  /**
   * Accounts with no decision yet (activated before part B, or while the trial was off): each gets
   * one under the setting now in force. Runs when staff save the setting turned on. Returns how many trials started.
   */
  async backfill(): Promise<number> {
    const waiting = await this.prisma.account.findMany({ where: { activatedAt: { not: null }, trialDecidedAt: null }, select: { id: true } });
    let started = 0;
    for (const { id } of waiting) {
      if (await this.prisma.$transaction((tx) => this.decide(tx, id))) {
        started += 1;
        await this.announce(id);
      }
    }
    if (waiting.length) this.logger.info({ event: TrialsEvent.backfilled, accounts: waiting.length, started }, "Trials given to older accounts");
    return started;
  }

  /** A first confirmed subscription payment ends the trial for good. Inside that payment's transaction. */
  async replace(tx: Prisma.TransactionClient, accountId: string): Promise<void> {
    await tx.accountTrial.updateMany({ where: { accountId, replacedAt: null }, data: { replacedAt: this.clock.now() } });
  }

  /** Staff move one account's end, with a reason. An end before now ends the trial at once. */
  async setEnd(accountId: string, endsAtIso: string, reason: string, actorId: string): Promise<void> {
    if (!(await this.prisma.account.findUnique({ where: { id: accountId }, select: { id: true } }))) throw accountNotFound();
    const endsAt = new Date(endsAtIso);
    await this.prisma.$transaction(async (tx) => {
      const trial = await tx.accountTrial.findUnique({ where: { accountId }, select: { startsAt: true, endsAt: true } });
      if (!trial) throw noTrial();
      if (endsAt <= trial.startsAt) throw invalidField("endsAt", "afterStart");
      // A new end gets its own emails: the 3-day notice and the end.
      await tx.accountTrial.update({ where: { accountId }, data: { endsAt, noticeSentFor: null, endedEmailAt: null } });
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: AuditAction.accountTrialEndChanged,
          target: { type: AuditTarget.account, id: accountId },
          before: { endsAt: trial.endsAt.toISOString() },
          after: { endsAt: endsAt.toISOString(), reason: reason.trim() },
        },
        tx,
      );
    });
    this.logger.info({ event: TrialsEvent.endChanged, accountId, actorId }, "Trial end changed by staff");
  }

  /**
   * The trial setting changed: running trials take its limits, and their length moves by the
   * change in days (an end staff moved for one account keeps its move; an end already passed ends
   * the trial now). Monthly AI credits move by the change in allowance. One account at a time.
   * Returns how many trials changed.
   */
  async applySetting(change: { daysDelta: number; limits: Prisma.InputJsonValue | null; includesMarketing: boolean | null }): Promise<number> {
    if (!change.daysDelta && change.limits === null && change.includesMarketing === null) return 0;
    const now = this.clock.now();
    const running = await this.prisma.accountTrial.findMany({ where: { replacedAt: null, endsAt: { gt: now } }, select: { accountId: true } });
    for (const { accountId } of running) {
      await this.prisma.$transaction(async (tx) => {
        const trial = await tx.accountTrial.findUniqueOrThrow({ where: { accountId }, select: { endsAt: true, days: true } });
        const moved = new Date(trial.endsAt.getTime() + change.daysDelta * DAY_MS);
        const endsAt = moved <= now ? now : moved;
        await tx.accountTrial.update({
          where: { accountId },
          data: {
            ...(change.limits !== null ? { limits: change.limits } : {}),
            ...(change.includesMarketing !== null ? { includesMarketing: change.includesMarketing } : {}),
            // A new end gets its own emails: the 3-day notice and the end.
            ...(change.daysDelta ? { days: Math.max(1, trial.days + change.daysDelta), endsAt, noticeSentFor: null, endedEmailAt: null } : {}),
          },
        });
        if (change.limits !== null) await this.credits.changeAllowance(tx, accountId);
      });
    }
    this.logger.info({ event: TrialsEvent.settingApplied, trials: running.length, daysDelta: change.daysDelta, limits: change.limits !== null }, "Trial setting applied to running trials");
    return running.length;
  }

  /** The hourly job: the "ends soon" and "ended" emails. One account failing does not stop the others. */
  async runEmails(): Promise<void> {
    const now = this.clock.now();
    let notices = 0;
    let ended = 0;
    let failed = 0;
    const soon = await this.prisma.accountTrial.findMany({
      where: { replacedAt: null, endsAt: { gt: now, lte: new Date(now.getTime() + NOTICE_BEFORE_MS) } },
      select: { accountId: true, endsAt: true, noticeSentFor: true },
    });
    for (const trial of soon.filter((t) => t.noticeSentFor?.getTime() !== t.endsAt.getTime())) {
      try {
        if (await this.hasPlanElsewhere(trial.accountId)) continue;
        const key = `trial-ending-${trial.accountId}-${String(trial.endsAt.getTime())}`;
        await this.toOwner(trial.accountId, key, (o) => ({ template: "trial_ending", to: o.email, locale: o.locale, params: { name: o.name, endsOn: trial.endsAt.toISOString(), link: this.plansLink(trial.accountId) } }));
        await this.prisma.accountTrial.update({ where: { accountId: trial.accountId }, data: { noticeSentFor: trial.endsAt } });
        notices += 1;
      } catch (error) {
        failed += 1;
        this.logger.error({ event: TrialsEvent.jobFailed, accountId: trial.accountId, err: error }, "Trial notice failed");
      }
    }
    const over = await this.prisma.accountTrial.findMany({ where: { replacedAt: null, endedEmailAt: null, endsAt: { lte: now } }, select: { accountId: true, endsAt: true } });
    for (const trial of over) {
      try {
        if (!(await this.hasPlanElsewhere(trial.accountId))) {
          const key = `trial-ended-${trial.accountId}-${String(trial.endsAt.getTime())}`;
          await this.toOwner(trial.accountId, key, (o) => ({ template: "trial_ended", to: o.email, locale: o.locale, params: { name: o.name, link: this.plansLink(trial.accountId) } }));
          this.logger.info({ event: TrialsEvent.ended, accountId: trial.accountId }, "Trial ended");
          ended += 1;
        }
        await this.prisma.accountTrial.update({ where: { accountId: trial.accountId }, data: { endedEmailAt: now } });
      } catch (error) {
        failed += 1;
        this.logger.error({ event: TrialsEvent.jobFailed, accountId: trial.accountId, err: error }, "Trial end email failed");
      }
    }
    this.logger.info({ event: TrialsEvent.jobRan, notices, ended, failed }, "Trial emails ran");
  }

  /** A paying subscription, or an account on its way out: no trial emails. */
  private async hasPlanElsewhere(accountId: string): Promise<boolean> {
    const [paying, deleting] = await Promise.all([
      this.prisma.subscription.count({ where: { accountId, status: { in: ["active", "past_due"] } } }),
      this.prisma.accountDeletion.count({ where: { accountId, status: "scheduled" } }),
    ]);
    return paying + deleting > 0;
  }

  private async toOwner(accountId: string, key: string, build: (owner: Owner) => EmailMessage): Promise<void> {
    const member = await this.prisma.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { user: { select: { name: true, email: true, locale: true } } } });
    if (member) await this.notifications.send(build(member.user), key);
  }

  private base(): string {
    return this.config.get("DASHBOARD_URL").replace(/\/+$/, "");
  }

  private billingLink(accountId: string): string {
    return `${this.base()}/accounts/${accountId}/billing`;
  }

  private plansLink(accountId: string): string {
    return `${this.base()}/accounts/${accountId}/billing/plans`;
  }
}
