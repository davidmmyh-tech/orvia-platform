import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "../../../../generated/prisma/client";
import type { Currency, PaymentKind, PaymentStatus, PriceRegion } from "../../../../generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { DailyCounters } from "../../../../infra/metrics/daily-counters";
import { RefundsEvent } from "./billing.events";
import type { AccountBillingDto, AdminPaymentsPageDto, BillingOverviewDto, LocalizedTextDto, PaymentDto, ReceiptDto } from "./billing.dto";
import { LIVE_STATUSES, RECONCILE_AFTER_MS, REGION_CURRENCY, regionOf } from "./billing-rules";
import { PAYMENT_VIEW, SUBSCRIPTION_VIEW, toAdminPaymentDto, toPaymentDto, toPeriodDto, toSubscriptionDto } from "./billing-views";
import { notFound } from "./errors";
import { Refunds } from "./refunds";

const DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PaymentFilter {
  provider?: string;
  slot?: PriceRegion;
  status?: PaymentStatus;
  kind?: PaymentKind;
  page: number;
  pageSize: number;
}

/** Reading payments and billing facts: the owner's receipts, and staff's lists and numbers. */
@Injectable()
export class BillingRecords {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refunds: Refunds,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BillingRecords.name);
  }

  /** The account's charges and refunds, newest first. Pending ones too: they show as waiting. */
  async payments(accountId: string): Promise<PaymentDto[]> {
    const rows = await this.prisma.payment.findMany({ where: { accountId }, orderBy: { createdAt: "desc" }, include: PAYMENT_VIEW });
    return rows.map(toPaymentDto);
  }

  /** One payment as a receipt, with its region's VAT note. */
  async receipt(accountId: string, paymentId: string): Promise<ReceiptDto> {
    const row = await this.prisma.payment.findFirst({ where: { id: paymentId, accountId }, include: PAYMENT_VIEW });
    if (!row) throw notFound("No such payment");
    const vat = await this.prisma.vatNote.findUnique({ where: { region: row.slot } });
    return { ...toPaymentDto(row), vatNote: (vat?.note as unknown as LocalizedTextDto | undefined) ?? null };
  }

  async adminPayments(filter: PaymentFilter): Promise<AdminPaymentsPageDto> {
    const where: Prisma.PaymentWhereInput = { provider: filter.provider, slot: filter.slot, status: filter.status, kind: filter.kind };
    const [total, rows] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({ where, orderBy: { createdAt: "desc" }, skip: (filter.page - 1) * filter.pageSize, take: filter.pageSize, include: PAYMENT_VIEW }),
    ]);
    return { items: rows.map(toAdminPaymentDto), total, page: filter.page, pageSize: filter.pageSize };
  }

  /** Everything about one account's billing, read-only, for staff. */
  async account(accountId: string): Promise<AccountBillingDto> {
    const account = await this.prisma.account.findUnique({ where: { id: accountId }, select: { billingCountry: true } });
    if (!account) throw notFound("No such account");
    const [live, last, periods, payments, cards, refundRequests] = await Promise.all([
      this.prisma.subscription.findFirst({ where: { accountId, status: { in: [...LIVE_STATUSES] } }, include: SUBSCRIPTION_VIEW }),
      this.prisma.subscription.findFirst({ where: { accountId }, orderBy: { createdAt: "desc" }, include: SUBSCRIPTION_VIEW }),
      this.prisma.subscriptionPeriod.findMany({ where: { subscription: { accountId } }, orderBy: { startsAt: "desc" } }),
      this.prisma.payment.findMany({ where: { accountId }, orderBy: { createdAt: "desc" }, include: PAYMENT_VIEW }),
      this.prisma.savedCard.findMany({ where: { accountId }, orderBy: { slot: "asc" } }),
      this.refunds.forAccount(accountId),
    ]);
    const subscription = live ?? last;
    return {
      billingCountry: account.billingCountry,
      region: regionOf(account.billingCountry),
      subscription: subscription ? toSubscriptionDto(subscription) : null,
      periods: periods.map(toPeriodDto),
      payments: payments.map(toAdminPaymentDto),
      savedCards: cards.map((c) => ({ slot: c.slot, brand: c.brand, last4: c.last4, country: c.country, savedAt: c.savedAt.toISOString() })),
      refundRequests,
    };
  }

  /**
   * Changes the account's billing country (staff only, with a reason). The paid period keeps its
   * region; the next renewal uses the new one, with its currency, price and payment slot.
   */
  async setBillingCountry(accountId: string, staffId: string, country: string, reason: string): Promise<AccountBillingDto> {
    const upper = country.toUpperCase();
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.account.findUnique({ where: { id: accountId }, select: { billingCountry: true } });
      if (!before) throw notFound("No such account");
      if (before.billingCountry === upper) return;
      await tx.account.update({ where: { id: accountId }, data: { billingCountry: upper, currency: REGION_CURRENCY[regionOf(upper)] } });
      await this.audit.record(
        { actor: staffActor(staffId), action: AuditAction.accountBillingCountryChanged, target: { type: AuditTarget.account, id: accountId }, before: { billingCountry: before.billingCountry }, after: { billingCountry: upper, reason: reason.trim() } },
        tx,
      );
    });
    this.logger.info({ event: RefundsEvent.billingCountryChanged, accountId, actorId: staffId }, "Billing country changed by staff");
    return this.account(accountId);
  }

  /** The numbers staff watch (Admin controls, Monitoring): per day for 30 days, and now. Money per currency only. */
  async overview(): Promise<BillingOverviewDto> {
    const now = this.clock.now();
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const days = Array.from({ length: DAYS }, (_, i) => new Date(today - (DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10));
    const since = new Date(today - (DAYS - 1) * DAY_MS);
    const index = (date: Date) => days.indexOf(date.toISOString().slice(0, 10));
    const perDay = (dates: (Date | null)[]) => {
      const values = days.map(() => 0);
      for (const date of dates) {
        const i = date ? index(date) : -1;
        if (i >= 0) values[i]! += 1;
      }
      return values;
    };

    const [subs, periods, payments, requests, active, pastDue, pendingPayment, stuck, open, renewalsLastRunAt, reconcileLastRunAt] = await Promise.all([
      this.prisma.subscription.findMany({ where: { OR: [{ activatedAt: { gte: since } }, { canceledAt: { gte: since } }] }, select: { activatedAt: true, canceledAt: true } }),
      this.prisma.subscriptionPeriod.findMany({ where: { number: { gt: 1 }, startsAt: { gte: since } }, select: { startsAt: true } }),
      this.prisma.payment.findMany({ where: { settledAt: { gte: since } }, select: { kind: true, status: true, slot: true, amount: true, currency: true, simulated: true, settledAt: true } }),
      this.prisma.refundRequest.findMany({ where: { OR: [{ createdAt: { gte: since } }, { decidedAt: { gte: since } }] }, select: { createdAt: true, decidedAt: true } }),
      this.prisma.subscription.count({ where: { status: "active" } }),
      this.prisma.subscription.count({ where: { status: "past_due" } }),
      this.prisma.subscription.count({ where: { status: "pending_payment" } }),
      this.prisma.payment.count({ where: { status: "pending", createdAt: { lte: new Date(now.getTime() - RECONCILE_AFTER_MS) } } }),
      this.prisma.refundRequest.count({ where: { status: "requested" } }),
      this.counters.lastRun("renewals_ran"),
      this.counters.lastRun("reconcile_ran"),
    ]);
    const pastDueEvents = await this.prisma.payment.findMany({ where: { purpose: "renewal", status: "failed", settledAt: { gte: since } }, select: { settledAt: true } });

    const charges = payments.filter((p) => p.kind === "charge");
    const series = [
      { name: "subscriptions_started", values: perDay(subs.map((s) => s.activatedAt)) },
      { name: "subscriptions_renewed", values: perDay(periods.map((p) => p.startsAt)) },
      { name: "subscriptions_past_due", values: perDay(pastDueEvents.map((p) => p.settledAt)) },
      { name: "subscriptions_canceled", values: perDay(subs.map((s) => s.canceledAt)) },
      ...(["egypt", "global"] as const).flatMap((slot) => [
        { name: `payments_succeeded_${slot}`, values: perDay(charges.filter((p) => p.slot === slot && p.status === "succeeded").map((p) => p.settledAt)) },
        { name: `payments_failed_${slot}`, values: perDay(charges.filter((p) => p.slot === slot && p.status === "failed").map((p) => p.settledAt)) },
      ]),
      { name: "refunds_requested", values: perDay(requests.map((r) => r.createdAt)) },
      { name: "refunds_decided", values: perDay(requests.map((r) => r.decidedAt)) },
    ];

    const revenue = new Map<string, { currency: Currency; simulated: boolean; values: number[] }>();
    for (const p of payments) {
      if (p.status !== "succeeded" || !p.settledAt) continue;
      const key = `${p.currency}:${p.simulated}`;
      const entry = revenue.get(key) ?? { currency: p.currency, simulated: p.simulated, values: days.map(() => 0) };
      const i = index(p.settledAt);
      if (i >= 0) entry.values[i]! += p.kind === "refund" ? -p.amount : p.amount;
      revenue.set(key, entry);
    }

    return {
      days,
      series,
      revenue: [...revenue.values()].sort((a, b) => a.currency.localeCompare(b.currency) || Number(a.simulated) - Number(b.simulated)),
      active,
      pastDue,
      pendingPayment,
      stuckPayments: stuck,
      openRefundRequests: open,
      renewalsLastRunAt,
      reconcileLastRunAt,
    };
  }
}
