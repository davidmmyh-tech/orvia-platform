import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import type { IncomingPaymentEvent, PaymentEvent } from "@/infra/providers/payments/payment-provider.port";
import { ProviderError, ProviderRejected } from "@/infra/providers/provider-error";
import { PaymentsEvent } from "../billing.events";
import { PENDING_LIMIT_MS, RECONCILE_AFTER_MS } from "../billing-rules";
import { LinePurchases } from "../lines/line-purchases";
import { Payments } from "./payments";
import { Subscriptions } from "../subscriptions";

export type EventResult = "handled" | "duplicate" | "ignored" | "refused" | "unknown_provider";

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * What providers tell us (subscriptions-and-payments.md, The port and its slots): signed events,
 * each handled once, and the reconciliation job for events that never came.
 */
@Injectable()
export class PaymentEvents {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: Payments,
    private readonly subscriptions: Subscriptions,
    private readonly linePurchases: LinePurchases,
    private readonly clock: Clock,
    private readonly counters: DailyCounters,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PaymentEvents.name);
  }

  /** Checks the signature first; reads nothing from an unsigned event. A repeated event id changes nothing. */
  async receive(providerName: string, request: IncomingPaymentEvent): Promise<EventResult> {
    const adapter = this.payments.eventReader(providerName);
    if (!adapter) return "unknown_provider";
    let event: PaymentEvent;
    try {
      event = adapter.parseEvent(request);
    } catch (error) {
      if (!(error instanceof ProviderRejected)) throw error;
      this.logger.warn({ event: PaymentsEvent.eventRefused, provider: adapter.name, errorCode: error.errorCode }, "Payment event refused");
      return "refused";
    }
    const key = { provider: adapter.name, eventId: event.eventId };
    if (await this.prisma.paymentEventReceipt.findUnique({ where: { provider_eventId: key } })) {
      this.logger.info({ event: PaymentsEvent.eventDuplicate, ...key }, "Payment event already handled");
      return "duplicate";
    }

    await this.apply(adapter.name, event);
    try {
      await this.prisma.paymentEventReceipt.create({ data: { ...key, kind: event.kind, receivedAt: this.clock.now() } });
    } catch (error) {
      // Two deliveries at once: both applied the same settled result, which changes things once.
      if (!isUniqueViolation(error)) throw error;
    }
    this.logger.info({ event: PaymentsEvent.eventReceived, ...key, kind: event.kind }, "Payment event received");
    return event.kind === "ignored" ? "ignored" : "handled";
  }

  private async apply(provider: string, event: PaymentEvent): Promise<void> {
    if (event.kind === "payment") {
      const payment = await this.prisma.payment.findUnique({ where: { provider_providerPaymentId: { provider, providerPaymentId: event.outcome.providerPaymentId } }, select: { id: true } });
      if (payment) await this.subscriptions.settleAndApply(payment.id, event.outcome);
      return;
    }
    if (event.kind === "chargeback_lost") {
      const payment = await this.prisma.payment.findUnique({ where: { provider_providerPaymentId: { provider, providerPaymentId: event.providerPaymentId } } });
      if (!payment || payment.kind !== "charge" || payment.status !== "succeeded") return;
      // Recorded as a refund row; the subscription it paid for ends at once.
      await this.prisma.$transaction((tx) => this.payments.recordRefund(tx, payment, Math.min(event.amount, payment.amount), `chargeback-${payment.id}`));
      // A line's payment: only its slot ends.
      if (payment.purpose === "line") await this.linePurchases.endByRefund(payment.id);
      else if (payment.subscriptionId) await this.subscriptions.cancelNow(payment.subscriptionId, "chargeback");
    }
  }

  /**
   * The owner is back from the provider's page: asks about this one pending payment at once, so the
   * page shows the result without waiting for an event (and works where none can arrive). A provider
   * that cannot be asked changes nothing; the event or reconciliation settles it later.
   */
  async check(accountId: string, paymentId: string): Promise<void> {
    const payment = await this.prisma.payment.findFirst({ where: { id: paymentId, accountId, status: "pending" } });
    const adapter = payment ? this.payments.adapterOf(payment) : null;
    if (!payment?.providerPaymentId || !adapter) return;
    try {
      const outcome = await adapter.getPayment(payment.providerPaymentId);
      if (outcome.status !== "pending") await this.subscriptions.settleAndApply(payment.id, outcome);
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      this.logger.warn({ event: PaymentsEvent.reconcileFailed, paymentId, provider: payment.provider, errorCode: error.errorCode }, "Checking a payment failed");
    }
  }

  /**
   * Asks the provider about payments pending for over 30 minutes, so a lost event never leaves a
   * subscription stuck. A payment the provider never got (no provider id) fails after 24 hours.
   */
  async reconcile(): Promise<{ checked: number; settled: number; errors: number }> {
    const now = this.clock.now();
    const pending = await this.prisma.payment.findMany({ where: { status: "pending", createdAt: { lte: new Date(now.getTime() - RECONCILE_AFTER_MS) } }, orderBy: { createdAt: "asc" }, take: 200 });
    let settled = 0;
    let errors = 0;
    for (const payment of pending) {
      try {
        const adapter = this.payments.adapterOf(payment);
        if (!adapter || !payment.providerPaymentId) {
          if (now.getTime() - payment.createdAt.getTime() >= PENDING_LIMIT_MS) {
            await this.subscriptions.settleAndApply(payment.id, { status: "failed", providerPaymentId: "", failureCode: "not_confirmed" });
            settled += 1;
          }
          continue;
        }
        const outcome = await adapter.getPayment(payment.providerPaymentId);
        if (outcome.status === "pending") continue;
        await this.subscriptions.settleAndApply(payment.id, outcome);
        settled += 1;
        this.logger.info({ event: PaymentsEvent.reconciled, paymentId: payment.id, provider: payment.provider, status: outcome.status }, "Pending payment reconciled");
      } catch (error) {
        errors += 1;
        this.logger.error({ event: PaymentsEvent.reconcileFailed, paymentId: payment.id, provider: payment.provider, errorCode: error instanceof ProviderError ? error.errorCode : "unknown", err: error instanceof ProviderError ? undefined : error }, "Reconciling a payment failed");
      }
    }
    this.logger.info({ event: PaymentsEvent.reconcileRan, checked: pending.length, settled, errors }, "Reconciliation ran");
    await this.counters.markRun("reconcile_ran");
    return { checked: pending.length, settled, errors };
  }
}
