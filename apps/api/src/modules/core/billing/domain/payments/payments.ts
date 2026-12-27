import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { BillingPeriod, Currency, LimitFeature, LineFeature, PaymentPurpose } from "@/generated/prisma/enums";
import type { Payment } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { PAYMENT_ADAPTERS, type PaymentAdapters, type PaymentOutcome, type PaymentProvider } from "@/infra/providers/payments/payment-provider.port";
import { DashboardLinks } from "@/modules/core/auth/auth.module";
import { ProviderError } from "@/infra/providers/provider-error";
import { PaymentsEvent } from "../billing.events";
import { CHECKOUT_MINUTES, GIVEN, receiptNumber } from "../billing-rules";
import { paymentsUnavailable } from "../errors";

type Tx = Prisma.TransactionClient;

interface ChargeBase {
  accountId: string;
  /** Who takes it: a payment provider, or GIVEN for a plan staff gave. */
  provider: { name: string; simulated: boolean };
  amount: number;
  currency: Currency;
}

/** One slot a payment charges for (renewing-lines.md), written with the charge and never changed. */
export interface ChargedLine {
  /** Null: the plan itself, in a renewal that also charges slots. */
  feature: LineFeature | null;
  amount: number;
  /** Slots and credit blocks: the monthly price used. */
  monthlyPrice: number | null;
  /** A credit block: the credits it adds each month. */
  credits: number | null;
  /** Bought inside a period: the days charged. Null: a whole period. */
  days: number | null;
  /** The workspace using the slot, as named now. Null: a free slot. */
  workspaceName: string | null;
}

/** A plan's charge line by line: the plan itself, then what was added to it. Undefined when it is the plan alone. */
export const chargedLines = (planAmount: number, lines: ChargedLine[]): ChargedLine[] | undefined =>
  lines.length ? [{ feature: null, amount: planAmount, monthlyPrice: null, credits: null, days: null, workspaceName: null }, ...lines] : undefined;

/** A subscription's period, an add-on (add-ons-and-credits.md), a renewing line bought mid-period (renewing-lines.md) or a custom design (sites/custom-designs.md), with what it buys locked on it. */
export type NewCharge =
  | (ChargeBase & { purpose: Exclude<PaymentPurpose, "add_on" | "line" | "custom_design">; subscriptionId: string; packageVersionId: string; billingPeriod: BillingPeriod; lines?: ChargedLine[] })
  | (ChargeBase & { purpose: "add_on"; addOn: { feature: LimitFeature; quantity: number; credits: number | null }; purchaseKey: string })
  | (ChargeBase & { purpose: "line"; subscriptionId: string; lines: ChargedLine[]; purchaseKey: string })
  /** What it buys is the design request that names this payment. */
  | (ChargeBase & { purpose: "custom_design"; purchaseKey: string });

/** The failure code a payment gets when its provider call threw: the provider's own code. */
export const failureOf = (error: unknown): PaymentOutcome & { status: "failed" } => ({
  status: "failed",
  providerPaymentId: "",
  failureCode: error instanceof ProviderError ? error.errorCode : "provider_error",
});

/**
 * Payment rows and the payment adapter (subscriptions-and-payments.md, Payments). Rows are
 * append-only: a pending row settles once, to succeeded or failed, and never changes again.
 * Only the subscription service turns a settled payment into a subscription change.
 */
@Injectable()
export class Payments {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_ADAPTERS) private readonly adapters: PaymentAdapters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
    private readonly links: DashboardLinks,
  ) {
    this.logger.setContext(Payments.name);
  }

  /**
   * Sends a pending charge to its provider's page. The owner comes back to the payment's own page in
   * the dashboard, and the page closes before the payment would be given up on (CHECKOUT_MINUTES).
   */
  checkout(adapter: PaymentProvider, payment: Payment, description: string): Promise<PaymentOutcome> {
    return adapter.createCheckout({
      paymentId: payment.id,
      amount: payment.amount,
      currency: payment.currency,
      description,
      returnUrl: this.links.receipt(payment.accountId!, payment.id),
      checkoutMinutes: CHECKOUT_MINUTES,
    });
  }

  /** The configured adapter, or null while payments are disabled. */
  active(): PaymentProvider | null {
    return this.adapters.active;
  }

  /** The configured adapter. Refused (`payments_unavailable`) while payments are disabled. */
  adapter(): PaymentProvider {
    const adapter = this.adapters.active;
    if (!adapter) throw paymentsUnavailable();
    return adapter;
  }

  /** The adapter that took a payment, while the same provider is still configured. */
  adapterOf(payment: Pick<Payment, "provider">): PaymentProvider | null {
    return this.adapters.byName(payment.provider);
  }

  /** The adapter that reads events sent to POST /v1/payments/events/{name}. */
  eventReader(name: string): PaymentProvider | null {
    return this.adapters.byName(name);
  }

  /**
   * The next period, paid ahead (plan 13): a succeeded renewal that has not started its period yet
   * and was not refunded (a refund voids it). Null when the next period is not paid.
   */
  paidRenewal(subscriptionId: string, db: Tx = this.prisma): Promise<Payment | null> {
    return db.payment.findFirst({ where: { subscriptionId, kind: "charge", purpose: "renewal", status: "succeeded", period: { is: null }, refunds: { none: {} } }, orderBy: { createdAt: "asc" } });
  }

  /** A renewal still waiting for its provider: paying again opens the same checkout. */
  pendingRenewal(subscriptionId: string): Promise<Payment | null> {
    return this.prisma.payment.findFirst({ where: { subscriptionId, kind: "charge", purpose: "renewal", status: "pending" }, orderBy: { createdAt: "desc" } });
  }

  /** A pending charge, written before the provider is called, so a crash never loses a payment. */
  createCharge(tx: Tx, charge: NewCharge): Promise<Payment> {
    const buys =
      charge.purpose === "add_on"
        ? { addOnFeature: charge.addOn.feature, addOnQuantity: charge.addOn.quantity, addOnCredits: charge.addOn.credits, purchaseKey: charge.purchaseKey }
        : charge.purpose === "line"
          ? { subscriptionId: charge.subscriptionId, purchaseKey: charge.purchaseKey, lines: { create: charge.lines } }
          : charge.purpose === "custom_design"
            ? { purchaseKey: charge.purchaseKey }
            : { subscriptionId: charge.subscriptionId, packageVersionId: charge.packageVersionId, billingPeriod: charge.billingPeriod, ...(charge.lines?.length ? { lines: { create: charge.lines } } : {}) };
    return tx.payment.create({
      data: {
        accountId: charge.accountId,
        kind: "charge",
        purpose: charge.purpose,
        provider: charge.provider.name,
        amount: charge.amount,
        currency: charge.currency,
        status: "pending",
        ...buys,
        simulated: charge.provider.simulated,
        createdAt: this.clock.now(),
      },
    });
  }

  /**
   * Records what the provider said about a pending payment. Returns the row and whether this call
   * settled it: only that caller applies the result, so an event and the reconciliation job racing
   * for the same payment change the subscription once. Only the provider's ids are kept, never
   * anything about the card (plan 13); a pending payment keeps its checkout page to give again.
   */
  async settle(paymentId: string, outcome: PaymentOutcome): Promise<{ payment: Payment; changed: boolean }> {
    const current = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (current.status !== "pending") return { payment: current, changed: false };
    const providerPaymentId = outcome.providerPaymentId || current.providerPaymentId;

    if (outcome.status === "pending") {
      const checkoutUrl = outcome.checkoutUrl ?? current.checkoutUrl;
      if (providerPaymentId !== current.providerPaymentId || checkoutUrl !== current.checkoutUrl) {
        const { count } = await this.prisma.payment.updateMany({ where: { id: paymentId, status: "pending" }, data: { providerPaymentId: providerPaymentId || null, checkoutUrl } });
        if (count) return { payment: await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } }), changed: false };
      }
      return { payment: current, changed: false };
    }

    const now = this.clock.now();
    const result = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.PaymentUpdateManyMutationInput = {
        status: outcome.status,
        providerPaymentId: providerPaymentId || null,
        settledAt: now,
        checkoutUrl: null,
        failureCode: outcome.status === "failed" ? outcome.failureCode : null,
        // Nothing was paid for a plan staff gave: it has no receipt.
        receiptNumber: outcome.status === "succeeded" && current.provider !== GIVEN.name ? await this.nextReceipt(tx, now) : null,
      };
      const { count } = await tx.payment.updateMany({ where: { id: paymentId, status: "pending" }, data });
      if (count === 0) return null;
      return tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    });
    if (!result) return { payment: await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } }), changed: false };

    const fields = { paymentId, provider: result.provider, amount: result.amount, currency: result.currency, purpose: result.purpose, simulated: result.simulated };
    if (result.status === "succeeded") this.logger.info({ event: PaymentsEvent.confirmed, ...fields }, "Payment confirmed");
    else this.logger.warn({ event: PaymentsEvent.failed, ...fields, failureCode: result.failureCode }, "Payment failed");
    return { payment: result, changed: true };
  }

  /** A succeeded payment's refund, as a new row (refunds never change the payment they refund). */
  async recordRefund(tx: Tx, payment: Payment, amount: number, providerRefundId: string): Promise<Payment> {
    const now = this.clock.now();
    return tx.payment.create({
      data: {
        accountId: payment.accountId,
        subscriptionId: payment.subscriptionId,
        kind: "refund",
        refundOfId: payment.id,
        provider: payment.provider,
        providerPaymentId: providerRefundId,
        amount,
        currency: payment.currency,
        status: "succeeded",
        simulated: payment.simulated,
        receiptNumber: await this.nextReceipt(tx, now),
        createdAt: now,
        settledAt: now,
      },
    });
  }

  /** The year's next receipt number, from one counter row per year (locked by the upsert). */
  private async nextReceipt(tx: Tx, now: Date): Promise<string> {
    const year = now.getUTCFullYear();
    const [row] = await tx.$queryRaw<{ last: number }[]>`
      INSERT INTO receipt_counters (year, last) VALUES (${year}, 1)
      ON CONFLICT (year) DO UPDATE SET last = receipt_counters.last + 1
      RETURNING last`;
    return receiptNumber(year, row!.last);
  }

}
