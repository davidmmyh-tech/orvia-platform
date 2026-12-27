/**
 * Plans staff give (docs/features/billing/given-plans.md): an account gets a package for a period,
 * with the same extras an owner could buy, free. Each needs a reason and is audited.
 */
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { PrismaService } from "@/infra/database/prisma.service";
import { accountPendingDeletion } from "@/modules/core/accounts/accounts.module";
import type { GivePlanDto, SubscriptionChoiceDto, SubscriptionQuoteDto } from "./billing.dto";
import { SubscriptionsEvent } from "./billing.events";
import { givenEndable } from "./billing-views";
import { notFound, subscriptionStateInvalid } from "./errors";
import { Subscriptions } from "./subscriptions";

@Injectable()
export class GivenPlans {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: Subscriptions,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(GivenPlans.name);
  }

  /** What the choice would cost the owner, what can be added and who keeps their place. */
  async quote(accountId: string, body: SubscriptionChoiceDto): Promise<SubscriptionQuoteDto> {
    await this.assertAccount(accountId);
    return this.subscriptions.quote(accountId, body);
  }

  /** Starts the plan now. Refused while the account has a live one, or is being deleted. */
  async give(accountId: string, body: GivePlanDto, staffId: string): Promise<void> {
    await this.assertAccount(accountId);
    if ((await this.prisma.accountDeletion.count({ where: { accountId, status: "scheduled" } })) > 0) throw accountPendingDeletion();
    const reason = body.reason.trim();
    const message = body.message?.trim() || null;
    await this.subscriptions.startGiven(accountId, body, { staffId, reason, message }, async (tx, subscriptionId, worth) => {
      const lines = { workspaces: body.lines?.workspaces ?? 0, websites: body.lines?.websites ?? 0, aiCredits: body.lines?.aiCredits ?? 0 };
      await this.audit.record(
        {
          actor: staffActor(staffId),
          action: AuditAction.accountPlanGiven,
          target: { type: AuditTarget.account, id: accountId },
          after: { subscriptionId, packageId: body.packageId, period: body.period, ...lines, worth: worth.total, currency: worth.currency, reason, withMessage: message !== null },
        },
        tx,
      );
      this.logger.info({ event: SubscriptionsEvent.given, accountId, subscriptionId, packageId: body.packageId, period: body.period, ...lines, actorId: staffId }, "Plan given");
    });
  }

  /**
   * Ends a given plan now, as an unpaid one ends: nothing is deleted. Refused for a period the owner
   * paid for, and once they paid, or opened a payment, for the next one: that is a refund's to end.
   */
  async end(accountId: string, reason: string, staffId: string): Promise<void> {
    const live = await this.subscriptions.latest(accountId);
    if (!live || !givenEndable(live)) throw subscriptionStateInvalid("Not a given plan that can be ended");
    if (!(await this.subscriptions.cancelNow(live.id, "ended_by_staff"))) throw subscriptionStateInvalid();
    await this.audit.record({
      actor: staffActor(staffId),
      action: AuditAction.accountPlanEnded,
      target: { type: AuditTarget.account, id: accountId },
      after: { subscriptionId: live.id, reason: reason.trim() },
    });
    this.logger.info({ event: SubscriptionsEvent.endedByStaff, accountId, subscriptionId: live.id, actorId: staffId }, "Given plan ended");
  }

  private async assertAccount(accountId: string): Promise<void> {
    if (!(await this.prisma.account.findUnique({ where: { id: accountId }, select: { id: true } }))) throw notFound("No such account");
  }
}
