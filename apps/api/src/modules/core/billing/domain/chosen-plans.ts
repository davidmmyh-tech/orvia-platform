import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import type { BillingPeriod } from "@/generated/prisma/enums";
import { AppException } from "@/common/errors/app-exception";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { ChosenPlanDto } from "./billing.dto";
import { BillingMail, localized } from "./billing-mail";
import { DAY_MS, LIVE_STATUSES } from "./billing-rules";
import { ChosenPlansEvent } from "./billing.events";
import { addOnsClosed, packageUnavailable, subscriptionExists } from "./errors";
import { Subscriptions } from "./subscriptions";

/** A package by its key, its period and what is added to it: a choice as the landing's address carries it. */
export interface PlanChoice {
  packageKey: string;
  period: BillingPeriod;
  workspaces?: number;
  websites?: number;
  creditBlocks?: number;
}

/** How long a choice nobody paid for is kept. */
export const CHOSEN_PLAN_DAYS = 30;
/** How long after choosing the owner is reminded of it, once. The daily job sends it, so up to a day later. */
export const CHOSEN_PLAN_REMINDER_MS = DAY_MS;

/**
 * The plan an owner chose and has not paid for (docs/features/billing/customize-a-plan.md, Finish
 * your plan): one per account, only while it has no plan. It is a wish, not a price: every read
 * quotes it again, and one that cannot be bought any more is not answered. Cleared when the first
 * payment is confirmed (`Subscriptions`), when the owner dismisses it, or after CHOSEN_PLAN_DAYS.
 */
@Injectable()
export class ChosenPlans {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: Subscriptions,
    private readonly mail: BillingMail,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ChosenPlans.name);
  }

  /** Keeps a choice with nothing checked: it came with a sign-up, which is never refused for it. */
  async keep(tx: Prisma.TransactionClient | PrismaService, accountId: string, choice: PlanChoice): Promise<void> {
    const data = { packageKey: choice.packageKey, period: choice.period, workspaces: choice.workspaces ?? 0, websites: choice.websites ?? 0, creditBlocks: choice.creditBlocks ?? 0, chosenAt: this.clock.now() };
    await tx.chosenPlan.upsert({ where: { accountId }, create: { accountId, ...data }, update: data });
  }

  /** The owner's choice, in place of an earlier one. Refused when it cannot be bought, or once there is a plan. */
  async set(accountId: string, choice: PlanChoice): Promise<ChosenPlanDto> {
    if (await this.hasPlan(accountId)) throw subscriptionExists();
    const quoted = await this.quote(accountId, choice);
    await this.keep(this.prisma, accountId, choice);
    return quoted;
  }

  /** The choice as it can be bought now, or null: none, a plan already, or no longer on sale. */
  async get(accountId: string): Promise<ChosenPlanDto | null> {
    const row = await this.prisma.chosenPlan.findUnique({ where: { accountId } });
    if (!row || (await this.hasPlan(accountId))) return null;
    const { subscriptionsOpen, paymentsOpen } = await this.subscriptions.state(accountId);
    if (!subscriptionsOpen || !paymentsOpen) return null;
    try {
      return await this.quote(accountId, row);
    } catch (error) {
      if (error instanceof AppException) return null;
      throw error;
    }
  }

  async clear(accountId: string): Promise<void> {
    await this.prisma.chosenPlan.deleteMany({ where: { accountId } });
  }

  /**
   * Emails each owner who chose a plan a day ago or more and has not paid, once. Nothing for one
   * that cannot be bought now (it stays for the next run), nor for an account that is suspended or
   * being deleted. One failing never stops the others.
   */
  async sendReminders(): Promise<number> {
    const now = this.clock.now();
    const rows = await this.prisma.chosenPlan.findMany({
      where: { remindedAt: null, chosenAt: { lte: new Date(now.getTime() - CHOSEN_PLAN_REMINDER_MS) }, account: { suspensions: { none: { liftedAt: null } } } },
      orderBy: { chosenAt: "asc" },
    });
    const leaving = new Set((await this.prisma.accountDeletion.findMany({ where: { status: "scheduled", accountId: { in: rows.map((row) => row.accountId) } }, select: { accountId: true } })).map((each) => each.accountId));
    let sent = 0;
    for (const row of rows) {
      if (leaving.has(row.accountId)) continue;
      try {
        const chosen = await this.get(row.accountId);
        if (!chosen) continue;
        await this.mail.toOwner(row.accountId, `plan-unfinished-${row.id}`, (owner) => ({
          template: "plan_unfinished",
          to: owner.email,
          locale: owner.locale,
          params: { name: owner.name, packageName: localized(chosen.name, owner.locale), period: chosen.period, extras: chosen.workspaces + chosen.websites + chosen.creditBlocks > 0, total: chosen.total, currency: chosen.currency, link: this.mail.links.billing(row.accountId) },
        }));
        await this.prisma.chosenPlan.updateMany({ where: { id: row.id }, data: { remindedAt: now } });
        sent += 1;
      } catch (err) {
        this.logger.error({ event: ChosenPlansEvent.reminderFailed, accountId: row.accountId, err }, "Reminding an owner of a chosen plan failed");
      }
    }
    this.logger.info({ event: ChosenPlansEvent.remindersRan, due: rows.length, sent }, "Chosen plan reminders ran");
    return sent;
  }

  private async hasPlan(accountId: string): Promise<boolean> {
    return (await this.prisma.subscription.count({ where: { accountId, status: { in: [...LIVE_STATUSES] } } })) > 0;
  }

  private async quote(accountId: string, choice: PlanChoice): Promise<ChosenPlanDto> {
    const pkg = await this.prisma.package.findUnique({ where: { key: choice.packageKey }, select: { id: true, key: true } });
    if (!pkg) throw packageUnavailable();
    const { workspaces = 0, websites = 0, creditBlocks = 0, period } = choice;
    const quote = await this.subscriptions.quote(accountId, { packageId: pkg.id, period, lines: { workspaces, websites, aiCredits: creditBlocks } });
    // While lines are closed the quote is the plan alone, which is not what was chosen.
    if (!quote.linesOpen && workspaces + websites + creditBlocks > 0) throw addOnsClosed();
    return { packageId: pkg.id, packageKey: pkg.key, name: quote.name, period, workspaces, websites, creditBlocks, total: quote.total, currency: quote.currency };
  }
}
