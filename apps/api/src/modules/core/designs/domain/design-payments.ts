import { Injectable, type OnModuleInit } from "@nestjs/common";
import { CURRENCY } from "@orvistra/content";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { Payment } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, systemActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { PaymentOutcome } from "@/infra/providers/payments/payment-provider.port";
import { failureOf, type PaidPurpose, PaidPurposes, Payments, Subscriptions } from "@/modules/core/billing/billing.module";
import { isEnded } from "./design-rules";
import { REQUEST_VIEW, requestView } from "./design-views";
import type { DesignPaymentDto } from "./designs.dto";
import { DesignsEvent } from "./designs.events";
import { requestMoved, requestNotFound } from "./errors";

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * Paying for a custom design (docs/features/sites/custom-designs.md): one charge bought once, taken
 * through billing like an add-on, so its receipt, refund and provider events are billing's. Paid,
 * the request goes to work; a refund cancels a request not delivered yet.
 */
@Injectable()
export class DesignPayments implements PaidPurpose, OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: Payments,
    private readonly subscriptions: Subscriptions,
    private readonly purposes: PaidPurposes,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DesignPayments.name);
  }

  onModuleInit(): void {
    this.purposes.useForCustomDesigns(this);
  }

  /**
   * Pays an accepted request at the price staff set. A payment already waiting on the provider's
   * page is given again; the same key again answers the same payment. With the simulator it is
   * confirmed in this request and work starts at once.
   */
  async pay(workspaceId: string, requestId: string, purchaseKey: string): Promise<DesignPaymentDto> {
    const row = await this.prisma.designRequest.findFirst({ where: { id: requestId, workspaceId }, select: { accountId: true, status: true, price: true, payment: true } });
    if (!row) throw requestNotFound();
    const repeat = await this.prisma.payment.findUnique({ where: { accountId_purchaseKey: { accountId: row.accountId, purchaseKey } } });
    if (repeat) return this.view(workspaceId, requestId, repeat);
    if (row.payment?.status === "pending") return this.view(workspaceId, requestId, row.payment, row.payment.checkoutUrl);
    if (row.status !== "awaiting_payment" || row.price === null) throw requestMoved();

    const adapter = this.payments.adapter();
    let payment: Payment;
    try {
      payment = await this.prisma.$transaction(async (tx) => {
        const made = await this.payments.createCharge(tx, { accountId: row.accountId, purpose: "custom_design", provider: adapter, amount: row.price!, currency: CURRENCY, purchaseKey });
        // A failed attempt before stays a payment of its own; the request names the latest.
        const { count } = await tx.designRequest.updateMany({ where: { id: requestId, status: "awaiting_payment" }, data: { paymentId: made.id } });
        if (count === 0) throw requestMoved();
        return made;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const again = await this.prisma.payment.findUnique({ where: { accountId_purchaseKey: { accountId: row.accountId, purchaseKey } } });
        if (again) return this.view(workspaceId, requestId, again);
      }
      throw error;
    }
    this.logger.info({ event: DesignsEvent.paymentStarted, requestId, accountId: row.accountId, paymentId: payment.id, amount: payment.amount, provider: adapter.name, simulated: adapter.simulated }, "Design payment started");

    let outcome: PaymentOutcome;
    try {
      outcome = await this.payments.checkout(adapter, payment, "Orvistra custom design");
    } catch (error) {
      outcome = failureOf(error);
    }
    const settled = await this.subscriptions.settleAndApply(payment.id, outcome);
    return this.view(workspaceId, requestId, settled, outcome.status === "pending" ? (outcome.checkoutUrl ?? null) : null);
  }

  /** Billing settled a design's payment: paid, its request goes to work. A failed one changes nothing: it can be paid again. */
  async afterPayment(payment: Payment): Promise<void> {
    const request = await this.prisma.designRequest.findUnique({ where: { paymentId: payment.id }, select: { id: true, accountId: true, status: true } });
    if (!request) return;
    if (payment.status === "failed") {
      this.logger.info({ event: DesignsEvent.paymentFailed, requestId: request.id, paymentId: payment.id, failureCode: payment.failureCode }, "Design payment failed");
      return;
    }
    if (payment.status !== "succeeded") return;
    const now = this.clock.now();
    const { count } = await this.prisma.designRequest.updateMany({ where: { id: request.id, status: "awaiting_payment" }, data: { status: "in_progress", statusSince: now } });
    if (count === 0) {
      // Paid for a request cancelled meanwhile: staff refund it from the payment.
      this.logger.error({ event: DesignsEvent.paidLate, requestId: request.id, paymentId: payment.id, status: request.status }, "A design was paid for a request no longer awaiting payment");
      return;
    }
    this.logger.info({ event: DesignsEvent.paid, requestId: request.id, accountId: request.accountId, paymentId: payment.id, amount: payment.amount, simulated: payment.simulated }, "Design paid; work starts");
  }

  /** A refund of a design's payment cancels its request, unless the design was already delivered. A grant given stays for staff to take back. */
  async afterRefund(payment: Payment): Promise<void> {
    const request = await this.prisma.designRequest.findUnique({ where: { paymentId: payment.id }, select: { id: true, status: true } });
    if (!request || isEnded(request.status)) return;
    const now = this.clock.now();
    const { count } = await this.prisma.designRequest.updateMany({ where: { id: request.id, status: request.status }, data: { status: "cancelled", statusSince: now, endedAt: now } });
    if (count === 0) return;
    await this.audit.record({ actor: systemActor(), action: AuditAction.designCancelled, target: { type: AuditTarget.designRequest, id: request.id }, before: { status: request.status }, after: { status: "cancelled", reason: "refunded", paymentId: payment.id } });
    this.logger.info({ event: DesignsEvent.refunded, requestId: request.id, paymentId: payment.id }, "Design refunded; request cancelled");
  }

  private async view(workspaceId: string, requestId: string, payment: Payment, checkoutUrl: string | null = payment.checkoutUrl): Promise<DesignPaymentDto> {
    const row = await this.prisma.designRequest.findFirst({ where: { id: requestId, workspaceId }, select: REQUEST_VIEW });
    if (!row) throw requestNotFound();
    return { status: payment.status, paymentId: payment.id, checkoutUrl: payment.status === "pending" ? checkoutUrl : null, request: requestView(row) };
  }
}
