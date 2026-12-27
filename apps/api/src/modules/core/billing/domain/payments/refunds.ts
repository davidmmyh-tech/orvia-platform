import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderRejected } from "@/infra/providers/provider-error";
import { PaymentErrorCode } from "@/infra/providers/payments/payment-provider.port";
import { BillingMail } from "../billing-mail";
import { RefundsEvent } from "../billing.events";
import type { RefundRequestDetailDto, RefundRequestStateDto, RefundRequestSummaryDto } from "../billing.dto";
import { GIVEN, periodUsed, refundable } from "../billing-rules";
import { PAYMENT_VIEW, toAdminPaymentDto } from "../billing-views";
import { alreadyDecided, notFound, paymentsUnavailable, refundRequestOpen, refundTooLarge } from "../errors";
import { AddOnPurchases } from "../add-ons/add-on-purchases";
import { LinePurchases } from "../lines/line-purchases";
import { Payments } from "./payments";
import { PaidPurposes } from "./paid-purposes";
import { Subscriptions } from "../subscriptions";

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

const SUMMARY = { payment: { select: { accountId: true, receiptNumber: true, amount: true, currency: true, simulated: true } } } as const;
type SummaryRow = Prisma.RefundRequestGetPayload<{ include: typeof SUMMARY }>;

const toSummary = (row: SummaryRow): RefundRequestSummaryDto => ({
  id: row.id,
  status: row.status,
  reason: row.reason,
  createdAt: row.createdAt.toISOString(),
  decidedAt: row.decidedAt?.toISOString() ?? null,
  accountId: row.payment.accountId,
  paymentId: row.paymentId,
  receiptNumber: row.payment.receiptNumber,
  paid: row.payment.amount,
  currency: row.payment.currency,
  amount: row.amount,
  simulated: row.payment.simulated,
});

/**
 * Refunds by request only (subscriptions-and-payments.md, Refunds): the owner asks, staff decide
 * the amount by hand. Nothing is refunded by itself, and no amount is worked out.
 */
@Injectable()
export class Refunds {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: Payments,
    private readonly subscriptions: Subscriptions,
    private readonly addOnPurchases: AddOnPurchases,
    private readonly linePurchases: LinePurchases,
    private readonly purposes: PaidPurposes,
    private readonly mail: BillingMail,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Refunds.name);
  }

  /** The owner asks for a refund of one of the account's succeeded charges. One open request per payment. */
  async request(accountId: string, userId: string, paymentId: string, reason: string): Promise<RefundRequestStateDto> {
    const payment = await this.prisma.payment.findFirst({ where: { id: paymentId, accountId, kind: "charge", status: "succeeded", provider: { not: GIVEN.name } }, include: { refunds: { select: { amount: true } } } });
    if (!payment) throw notFound("No such payment");
    if (refundable(payment.amount, payment.refunds.map((r) => r.amount)) === 0) throw refundTooLarge();
    let row;
    try {
      row = await this.prisma.refundRequest.create({ data: { paymentId, requestedById: userId, reason: reason.trim(), status: "requested", createdAt: this.clock.now() } });
    } catch (error) {
      if (isUniqueViolation(error)) throw refundRequestOpen();
      throw error;
    }
    this.logger.info({ event: RefundsEvent.requested, accountId, paymentId, requestId: row.id, actorId: userId }, "Refund requested");
    await this.mail.toOwner(accountId, `refund-requested-${row.id}`, (owner) => ({ template: "refund_requested", to: owner.email, locale: owner.locale, params: { name: owner.name, receiptNumber: payment.receiptNumber ?? "" } }));
    return { id: row.id, status: row.status, createdAt: row.createdAt.toISOString() };
  }

  /** Waiting requests first, oldest first; then decided ones, newest first. */
  async list(): Promise<RefundRequestSummaryDto[]> {
    const [waiting, decided] = await Promise.all([
      this.prisma.refundRequest.findMany({ where: { status: "requested" }, orderBy: { createdAt: "asc" }, include: SUMMARY }),
      this.prisma.refundRequest.findMany({ where: { status: { not: "requested" } }, orderBy: { decidedAt: "desc" }, take: 200, include: SUMMARY }),
    ]);
    return [...waiting, ...decided].map(toSummary);
  }

  async forAccount(accountId: string): Promise<RefundRequestSummaryDto[]> {
    const rows = await this.prisma.refundRequest.findMany({ where: { payment: { accountId } }, orderBy: { createdAt: "desc" }, include: SUMMARY });
    return rows.map(toSummary);
  }

  /** A request beside what staff need to decide it: the payment, its period and how much of it passed. */
  async get(requestId: string): Promise<RefundRequestDetailDto> {
    const row = await this.prisma.refundRequest.findUnique({ where: { id: requestId }, include: { ...SUMMARY } });
    if (!row) throw notFound("No such refund request");
    const payment = await this.prisma.payment.findUniqueOrThrow({ where: { id: row.paymentId }, include: PAYMENT_VIEW });
    const decider = row.decidedById ? await this.prisma.staffUser.findUnique({ where: { id: row.decidedById }, select: { displayName: true } }) : null;
    return {
      ...toSummary(row),
      payment: toAdminPaymentDto(payment),
      period: payment.period ? { startsAt: payment.period.startsAt.toISOString(), endsAt: payment.period.endsAt.toISOString(), used: periodUsed(payment.period.startsAt, payment.period.endsAt, this.clock.now()) } : null,
      refundable: refundable(payment.amount, payment.refunds.filter((r) => r.status === "succeeded").map((r) => r.amount)),
      subscriptionStatus: payment.subscription?.status ?? null,
      staffReason: row.staffReason,
      decidedBy: decider?.displayName ?? null,
    };
  }

  /**
   * Refunds `amount` through the adapter that took the payment, as a new payment row, and cancels
   * the subscription it paid for at once, or removes the add-on it bought. The owner is emailed.
   */
  async approve(requestId: string, staffId: string, amount: number): Promise<RefundRequestDetailDto> {
    const row = await this.prisma.refundRequest.findUnique({ where: { id: requestId } });
    if (!row) throw notFound("No such refund request");
    if (row.status !== "requested") throw alreadyDecided();
    const payment = await this.prisma.payment.findUniqueOrThrow({ where: { id: row.paymentId }, include: { refunds: { where: { status: "succeeded" }, select: { amount: true } }, period: { select: { id: true } } } });
    if (amount > refundable(payment.amount, payment.refunds.map((r) => r.amount))) throw refundTooLarge();
    const adapter = this.payments.adapterOf(payment);
    if (!adapter || !payment.providerPaymentId) throw paymentsUnavailable();

    let providerRefundId: string;
    try {
      ({ providerRefundId } = await adapter.refund(payment.providerPaymentId, amount, row.id));
    } catch (error) {
      if (error instanceof ProviderRejected && error.errorCode === PaymentErrorCode.refundTooLarge) throw refundTooLarge();
      throw paymentsUnavailable();
    }

    const decided = await this.prisma.$transaction(async (tx) => {
      const refund = await this.payments.recordRefund(tx, payment, amount, providerRefundId);
      const { count } = await tx.refundRequest.updateMany({ where: { id: row.id, status: "requested" }, data: { status: "refunded", amount, refundPaymentId: refund.id, decidedById: staffId, decidedAt: this.clock.now() } });
      if (count === 0) throw alreadyDecided();
      await this.audit.record(
        { actor: staffActor(staffId), action: AuditAction.refundRequestApproved, target: { type: AuditTarget.refundRequest, id: row.id }, after: { amount, currency: payment.currency, paymentId: payment.id, simulated: payment.simulated } },
        tx,
      );
      return refund;
    });
    // A line's refund ends its slot and leaves the plan; a period's refund cancels the subscription, and its slots with it.
    // A next period paid ahead and not started is only voided: the current one runs to its end (plan 13).
    if (payment.purpose === "line") await this.linePurchases.endByRefund(payment.id);
    else if (payment.subscriptionId && !(payment.purpose === "renewal" && !payment.period)) await this.subscriptions.cancelNow(payment.subscriptionId, "refunded");
    // An add-on's refund removes it; a credit pack takes back what is left of it.
    if (payment.purpose === "add_on") await this.addOnPurchases.remove(payment.id);
    // A custom design's refund cancels its request if it was not delivered yet.
    if (payment.purpose === "custom_design") await this.purposes.afterRefund(payment);
    this.logger.info({ event: RefundsEvent.decided, requestId: row.id, paymentId: payment.id, outcome: "refunded", amount, currency: payment.currency, actorId: staffId }, "Refund request decided");
    if (payment.accountId) {
      await this.mail.toOwner(payment.accountId, `refund-refunded-${row.id}`, (owner) => ({
        template: "refund_refunded",
        to: owner.email,
        locale: owner.locale,
        params: { name: owner.name, receiptNumber: payment.receiptNumber ?? "", amount: decided.amount, currency: decided.currency, test: payment.simulated },
      }));
    }
    return this.get(row.id);
  }

  /** Refuses with staff's reason, which the owner never sees. Nothing else changes. */
  async refuse(requestId: string, staffId: string, reason: string): Promise<RefundRequestDetailDto> {
    const row = await this.prisma.refundRequest.findUnique({ where: { id: requestId }, include: SUMMARY });
    if (!row) throw notFound("No such refund request");
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.refundRequest.updateMany({ where: { id: row.id, status: "requested" }, data: { status: "refused", staffReason: reason.trim(), decidedById: staffId, decidedAt: this.clock.now() } });
      if (count === 0) throw alreadyDecided();
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.refundRequestRefused, target: { type: AuditTarget.refundRequest, id: row.id }, after: { paymentId: row.paymentId } }, tx);
    });
    this.logger.info({ event: RefundsEvent.decided, requestId: row.id, paymentId: row.paymentId, outcome: "refused", actorId: staffId }, "Refund request decided");
    if (row.payment.accountId) {
      await this.mail.toOwner(row.payment.accountId, `refund-refused-${row.id}`, (owner) => ({ template: "refund_refused", to: owner.email, locale: owner.locale, params: { name: owner.name, receiptNumber: row.payment.receiptNumber ?? "" } }));
    }
    return this.get(row.id);
  }
}
