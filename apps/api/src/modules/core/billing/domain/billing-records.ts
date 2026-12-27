import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import type { Currency, PaymentKind, PaymentStatus } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import type { AccountBillingDto, AdminPaymentsPageDto, BillingOverviewDto, GivenPlanDto, LocalizedTextDto, PaymentDto, ReceiptDto } from "./billing.dto";
import { GIVEN, LIVE_STATUSES, RECONCILE_AFTER_MS } from "./billing-rules";
import { PAYMENT_VIEW, PERIOD_VIEW, SUBSCRIPTION_VIEW, toAdminPaymentDto, toPaymentDto, type SubscriptionRow, toPeriodDto, toSubscriptionDto, givenEndable } from "./billing-views";
import { notFound } from "./errors";
import { Refunds } from "./payments/refunds";

const DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A plan staff gave is no payment: it is in no list of payments, has no receipt and counts in no number (given-plans.md). */
const REAL = { provider: { not: GIVEN.name } } as const;

export interface PaymentFilter {
  provider?: string;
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
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BillingRecords.name);
  }

  /** The account's charges and refunds, newest first. Pending ones too: they show as waiting. */
  async payments(accountId: string): Promise<PaymentDto[]> {
    const rows = await this.prisma.payment.findMany({ where: { accountId, ...REAL }, orderBy: { createdAt: "desc" }, include: PAYMENT_VIEW });
    return rows.map(toPaymentDto);
  }

  /** One payment as a receipt, with the VAT note (its one row). */
  async receipt(accountId: string, paymentId: string): Promise<ReceiptDto> {
    const row = await this.prisma.payment.findFirst({ where: { id: paymentId, accountId, ...REAL }, include: PAYMENT_VIEW });
    if (!row) throw notFound("No such payment");
    const vat = await this.prisma.vatNote.findFirst();
    return { ...toPaymentDto(row), vatNote: (vat?.note as unknown as LocalizedTextDto | undefined) ?? null };
  }

  async adminPayments(filter: PaymentFilter): Promise<AdminPaymentsPageDto> {
    const where: Prisma.PaymentWhereInput = { AND: REAL, provider: filter.provider, status: filter.status, kind: filter.kind };
    const [total, rows] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({ where, orderBy: { createdAt: "desc" }, skip: (filter.page - 1) * filter.pageSize, take: filter.pageSize, include: PAYMENT_VIEW }),
    ]);
    return { items: rows.map(toAdminPaymentDto), total, page: filter.page, pageSize: filter.pageSize };
  }

  /** Everything about one account's billing, read-only, for staff. */
  async account(accountId: string): Promise<AccountBillingDto> {
    const account = await this.prisma.account.findUnique({ where: { id: accountId }, select: { id: true } });
    if (!account) throw notFound("No such account");
    const [live, last, periods, payments, refundRequests] = await Promise.all([
      this.prisma.subscription.findFirst({ where: { accountId, status: { in: [...LIVE_STATUSES] } }, include: SUBSCRIPTION_VIEW }),
      this.prisma.subscription.findFirst({ where: { accountId }, orderBy: { createdAt: "desc" }, include: SUBSCRIPTION_VIEW }),
      this.prisma.subscriptionPeriod.findMany({ where: { subscription: { accountId } }, orderBy: { startsAt: "desc" }, include: PERIOD_VIEW }),
      this.prisma.payment.findMany({ where: { accountId, ...REAL }, orderBy: { createdAt: "desc" }, include: PAYMENT_VIEW }),
      this.refunds.forAccount(accountId),
    ]);
    const subscription = live ?? last;
    return {
      subscription: subscription ? toSubscriptionDto(subscription) : null,
      givenPlan: subscription ? await this.givenPlan(subscription) : null,
      periods: periods.map(toPeriodDto),
      payments: payments.map(toAdminPaymentDto),
      refundRequests,
    };
  }

  /** Who gave this subscription and why, and whether staff can end it now. Null: its owner bought it. */
  private async givenPlan(sub: SubscriptionRow): Promise<GivenPlanDto | null> {
    if (!sub.givenById) return null;
    const staff = await this.prisma.staffUser.findUnique({ where: { id: sub.givenById }, select: { displayName: true } });
    return { givenAt: sub.createdAt.toISOString(), givenByName: staff?.displayName ?? null, reason: sub.givenReason ?? "", canEnd: givenEndable(sub) };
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
      this.prisma.payment.findMany({ where: { settledAt: { gte: since }, ...REAL }, select: { kind: true, status: true, amount: true, currency: true, simulated: true, settledAt: true } }),
      this.prisma.refundRequest.findMany({ where: { OR: [{ createdAt: { gte: since } }, { decidedAt: { gte: since } }] }, select: { createdAt: true, decidedAt: true } }),
      this.prisma.subscription.count({ where: { status: "active" } }),
      this.prisma.subscription.count({ where: { status: "past_due" } }),
      this.prisma.subscription.count({ where: { status: "pending_payment" } }),
      this.prisma.payment.count({ where: { ...REAL, status: "pending", createdAt: { lte: new Date(now.getTime() - RECONCILE_AFTER_MS) } } }),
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
      { name: "payments_succeeded", values: perDay(charges.filter((p) => p.status === "succeeded").map((p) => p.settledAt)) },
      { name: "payments_failed", values: perDay(charges.filter((p) => p.status === "failed").map((p) => p.settledAt)) },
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
