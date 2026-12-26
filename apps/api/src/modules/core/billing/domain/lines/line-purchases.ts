import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Payment, PaymentLine, Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { PAYING_STATUSES } from "@/modules/core/entitlements/entitlements.module";
import { BillingMail } from "../billing-mail";
import { LinesEvent } from "../billing.events";
import { LINE_FEATURES, type SlotFeature } from "./line-rules";
import { LineUses } from "./line-uses";

/** A line that starts with a paid period, at what the payment charged for it. */
const startedLine = (subscriptionId: string, line: PaymentLine, payment: Payment, startedAt: Date, paidUntil: Date) => ({
  subscriptionId,
  feature: line.feature!,
  monthlyPrice: line.monthlyPrice ?? 0,
  credits: line.credits,
  currency: payment.currency,
  startedAt,
  paidUntil,
  paymentId: payment.id,
});

/**
 * Applies the payment of a line bought inside a period (renewing-lines.md): a confirmed one adds
 * its slots until the period's end, a refund ends them. Called by the subscription service when
 * the payment settles, whoever learned of it first, and by refunds; never buys anything itself.
 */
@Injectable()
export class LinePurchases {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: BillingMail,
    private readonly uses: LineUses,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LinePurchases.name);
  }

  /** A settled line charge: confirmed adds its slots (once, keyed by the payment); failed adds nothing. */
  async afterPayment(payment: Payment): Promise<void> {
    const fields = { accountId: payment.accountId, subscriptionId: payment.subscriptionId, paymentId: payment.id, simulated: payment.simulated };
    if (payment.status === "failed") {
      this.logger.info({ event: LinesEvent.failed, ...fields, failureCode: payment.failureCode }, "Line payment failed; nothing added");
      return;
    }
    if (payment.status !== "succeeded" || !payment.accountId || !payment.subscriptionId) return;
    const accountId = payment.accountId;
    const subscriptionId = payment.subscriptionId;
    const now = this.clock.now();

    const added = await this.prisma.$transaction(async (tx) => {
      if ((await tx.subscriptionLine.count({ where: { paymentId: payment.id } })) > 0) return null;
      const [sub, charged] = await Promise.all([
        tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId }, select: { status: true, periodEndsAt: true } }),
        tx.paymentLine.findMany({ where: { paymentId: payment.id, feature: { not: null } } }),
      ]);
      // A provider can confirm after the subscription ended: the slot is recorded, already ended.
      const live = PAYING_STATUSES.includes(sub.status);
      const paidUntil = sub.periodEndsAt ?? now;
      await tx.subscriptionLine.createMany({
        data: charged.map((line) => ({ subscriptionId, feature: line.feature!, monthlyPrice: line.monthlyPrice ?? 0, currency: payment.currency, startedAt: now, paidUntil, endedAt: live ? null : now, paymentId: payment.id })),
      });
      return { charged, paidUntil, live };
    });
    if (!added) return;
    for (const line of added.charged) {
      if (added.live) this.logger.info({ event: LinesEvent.bought, ...fields, feature: line.feature, days: line.days, amount: line.amount, currency: payment.currency }, "Line bought");
      else this.logger.warn({ event: LinesEvent.ended, ...fields, feature: line.feature, reason: "subscription_ended" }, "Line paid for a subscription that had ended");
    }
    const first = added.charged[0];
    if (!first || !added.live) return;
    // Credit blocks are never bought inside a period (renewing-lines.md, Extra credits).
    const count = (feature: SlotFeature) => added.charged.filter((line) => line.feature === feature).length;
    await this.mail.toOwner(accountId, `line-bought-${payment.id}`, (owner) => ({
      template: "line_bought",
      to: owner.email,
      locale: owner.locale,
      params: {
        name: owner.name,
        workspaces: count("workspaces"),
        websites: count("websites"),
        days: first.days ?? 0,
        endsOn: added.paidUntil.toISOString(),
        amount: payment.amount,
        currency: payment.currency,
        receiptNumber: payment.receiptNumber ?? "",
        test: payment.simulated,
        link: this.mail.links.receipt(accountId, payment.id),
      },
    }));
  }

  /**
   * A first payment that charged slots with the plan starts them, paid to the period's end. Called
   * inside the transaction that starts the first period, so it happens once with it.
   */
  async begin(tx: Prisma.TransactionClient, subscriptionId: string, payment: Payment, endsAt: Date): Promise<number> {
    const charged = await tx.paymentLine.findMany({ where: { paymentId: payment.id, feature: { not: null } }, orderBy: { id: "asc" } });
    const now = this.clock.now();
    await tx.subscriptionLine.createMany({
      data: charged.map((line) => startedLine(subscriptionId, line, payment, now, endsAt)),
    });
    return charged.length;
  }

  /**
   * A paid renewal carries the slots it charged for into the new period, at the monthly price
   * charged; every other slot ends (stopped by the owner, made unnecessary by a bigger package, or
   * no longer sold). Called inside the transaction that starts the period. The slots the owner
   * ticked are the ones kept, oldest first. Credit blocks are the one line a renewal can also add:
   * the owner chooses how many the next period has, and that number was charged.
   */
  async renew(tx: Prisma.TransactionClient, subscriptionId: string, payment: Payment, endsAt: Date): Promise<{ renewed: number; ended: number }> {
    const charged = await tx.paymentLine.findMany({ where: { paymentId: payment.id, feature: { not: null } }, orderBy: { id: "asc" } });
    const now = this.clock.now();
    const summary = { renewed: 0, ended: 0 };
    for (const feature of LINE_FEATURES) {
      const paid = charged.filter((line) => line.feature === feature);
      const slots = await tx.subscriptionLine.findMany({ where: { subscriptionId, feature, endedAt: null }, orderBy: [{ renews: "desc" }, { startedAt: "asc" }, { id: "asc" }], select: { id: true } });
      const kept = slots.slice(0, paid.length);
      if (kept.length) {
        await tx.subscriptionLine.updateMany({ where: { id: { in: kept.map((slot) => slot.id) } }, data: { paidUntil: endsAt, monthlyPrice: paid[0]!.monthlyPrice ?? 0, credits: paid[0]!.credits, renews: true } });
      }
      const more = feature === "aiCredits" ? paid.slice(slots.length) : [];
      if (more.length) await tx.subscriptionLine.createMany({ data: more.map((line) => startedLine(subscriptionId, line, payment, now, endsAt)) });
      const rest = slots.slice(paid.length).map((slot) => slot.id);
      if (rest.length) await tx.subscriptionLine.updateMany({ where: { id: { in: rest } }, data: { endedAt: now, renews: false } });
      summary.renewed += kept.length + more.length;
      summary.ended += rest.length;
    }
    return summary;
  }

  /**
   * A refund (or a lost chargeback) of a line's payment ends its slots at once, and what they made
   * room for is locked or switched off. Nothing is deleted.
   */
  async endByRefund(paymentId: string): Promise<void> {
    const lines = await this.prisma.subscriptionLine.findMany({ where: { paymentId, endedAt: null }, select: { id: true, subscription: { select: { accountId: true } } } });
    if (!lines.length) return;
    const { count } = await this.prisma.subscriptionLine.updateMany({ where: { id: { in: lines.map((line) => line.id) }, endedAt: null }, data: { endedAt: this.clock.now(), renews: false } });
    if (count === 0) return;
    const accountId = lines[0]!.subscription.accountId;
    this.logger.info({ event: LinesEvent.ended, accountId, paymentId, slots: count, reason: "refunded" }, "Line ended by a refund");
    await this.uses.settle(accountId);
  }
}
