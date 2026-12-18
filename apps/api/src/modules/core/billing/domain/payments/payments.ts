import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { BillingPeriod, Currency, LimitFeature, LineFeature, PaymentPurpose, PriceRegion } from "@/generated/prisma/enums";
import type { Payment } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { PAYMENT_SLOTS, type PaymentOutcome, type PaymentProvider, type PaymentSlots } from "@/infra/providers/payments/payment-provider.port";
import { ProviderError } from "@/infra/providers/provider-error";
import { PaymentsEvent } from "../billing.events";
import { cardFitsRegion, receiptNumber } from "../billing-rules";
import { paymentsUnavailable } from "../errors";

type Tx = Prisma.TransactionClient;

interface ChargeBase {
  accountId: string;
  slot: PriceRegion;
  provider: PaymentProvider;
  amount: number;
  currency: Currency;
}

/** One slot a payment charges for (renewing-lines.md), written with the charge and never changed. */
export interface ChargedLine {
  /** Null: the plan itself, in a renewal that also charges slots. */
  feature: LineFeature | null;
  amount: number;
  /** Slots: the monthly price used. */
  monthlyPrice: number | null;
  /** Bought inside a period: the days charged. Null: a whole period. */
  days: number | null;
  /** The workspace using the slot, as named now. Null: a free slot. */
  workspaceName: string | null;
}

/** A subscription's period, an add-on (add-ons-and-credits.md) or a renewing line bought mid-period (renewing-lines.md), with what it buys locked on it. */
export type NewCharge =
  | (ChargeBase & { purpose: Exclude<PaymentPurpose, "add_on" | "line">; subscriptionId: string; packageVersionId: string; billingPeriod: BillingPeriod; lines?: ChargedLine[] })
  | (ChargeBase & { purpose: "add_on"; addOn: { feature: LimitFeature; quantity: number; credits: number | null }; purchaseKey: string })
  | (ChargeBase & { purpose: "line"; subscriptionId: string; lines: ChargedLine[]; purchaseKey: string });

/** The failure code a payment gets when its provider call threw: the provider's own code. */
export const failureOf = (error: unknown): PaymentOutcome & { status: "failed" } => ({
  status: "failed",
  providerPaymentId: "",
  failureCode: error instanceof ProviderError ? error.errorCode : "provider_error",
});

/**
 * Payment rows and the slot adapters (subscriptions-and-payments.md, Payments). Rows are
 * append-only: a pending row settles once, to succeeded or failed, and never changes again.
 * Only the subscription service turns a settled payment into a subscription change.
 */
@Injectable()
export class Payments {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_SLOTS) private readonly slots: PaymentSlots,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Payments.name);
  }

  /** The adapter in the region's slot. Refused (`payments_unavailable`) when the slot is disabled. */
  /** The slot's adapter, or null while the slot is disabled. */
  slotAdapter(slot: PriceRegion): PaymentProvider | null {
    return this.slots.forSlot(slot);
  }

  adapter(slot: PriceRegion): PaymentProvider {
    const adapter = this.slots.forSlot(slot);
    if (!adapter) throw paymentsUnavailable();
    return adapter;
  }

  /** The adapter that took a payment: its slot's, when it still runs the same provider. */
  adapterOf(payment: Pick<Payment, "slot" | "provider">): PaymentProvider | null {
    const adapter = this.slots.forSlot(payment.slot);
    return adapter?.name === payment.provider ? adapter : null;
  }

  /** The adapter that reads events sent to POST /v1/payments/events/{name}. */
  eventReader(name: string): PaymentProvider | null {
    return this.slots.byName(name);
  }

  /** A pending charge, written before the provider is called, so a crash never loses a payment. */
  createCharge(tx: Tx, charge: NewCharge): Promise<Payment> {
    const buys =
      charge.purpose === "add_on"
        ? { addOnFeature: charge.addOn.feature, addOnQuantity: charge.addOn.quantity, addOnCredits: charge.addOn.credits, purchaseKey: charge.purchaseKey }
        : charge.purpose === "line"
          ? { subscriptionId: charge.subscriptionId, purchaseKey: charge.purchaseKey, lines: { create: charge.lines } }
          : { subscriptionId: charge.subscriptionId, packageVersionId: charge.packageVersionId, billingPeriod: charge.billingPeriod, ...(charge.lines?.length ? { lines: { create: charge.lines } } : {}) };
    return tx.payment.create({
      data: {
        accountId: charge.accountId,
        kind: "charge",
        purpose: charge.purpose,
        slot: charge.slot,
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
   * for the same payment change the subscription once. A first payment's card must fit its region
   * (`checkCard`); a misfit is voided and fails as `card_region_mismatch`.
   */
  async settle(paymentId: string, outcome: PaymentOutcome, { checkCard }: { checkCard: boolean }): Promise<{ payment: Payment; changed: boolean }> {
    const current = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (current.status !== "pending") return { payment: current, changed: false };
    const providerPaymentId = outcome.providerPaymentId || current.providerPaymentId;

    if (outcome.status === "pending") {
      if (providerPaymentId && !current.providerPaymentId) {
        const payment = await this.prisma.payment.update({ where: { id: paymentId }, data: { providerPaymentId } });
        return { payment, changed: false };
      }
      return { payment: current, changed: false };
    }

    if (outcome.status === "succeeded" && checkCard && !cardFitsRegion(current.slot, outcome.card.country)) {
      await this.void(current, outcome.providerPaymentId);
      this.logger.warn({ event: PaymentsEvent.cardRegionRefused, paymentId, slot: current.slot, provider: current.provider }, "Card issued outside the payment's region refused");
      return this.settle(paymentId, { status: "failed", providerPaymentId: outcome.providerPaymentId, failureCode: "card_region_mismatch", card: outcome.card }, { checkCard: false });
    }

    const now = this.clock.now();
    const result = await this.prisma.$transaction(async (tx) => {
      const card = outcome.status === "succeeded" ? outcome.card : outcome.card;
      const data: Prisma.PaymentUpdateManyMutationInput = {
        status: outcome.status,
        providerPaymentId: providerPaymentId || null,
        settledAt: now,
        cardBrand: card?.brand ?? null,
        cardLast4: card?.last4 ?? null,
        cardCountry: card?.country.toUpperCase() ?? null,
        failureCode: outcome.status === "failed" ? outcome.failureCode : null,
        receiptNumber: outcome.status === "succeeded" ? await this.nextReceipt(tx, now) : null,
      };
      const { count } = await tx.payment.updateMany({ where: { id: paymentId, status: "pending" }, data });
      if (count === 0) return null;
      if (outcome.status === "succeeded" && outcome.savedCardToken && current.accountId) {
        const saved = { provider: current.provider, token: outcome.savedCardToken, brand: outcome.card.brand, last4: outcome.card.last4, country: outcome.card.country.toUpperCase(), savedAt: now };
        await tx.savedCard.upsert({ where: { accountId_slot: { accountId: current.accountId, slot: current.slot } }, create: { accountId: current.accountId, slot: current.slot, ...saved }, update: saved });
      }
      return tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    });
    if (!result) return { payment: await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } }), changed: false };

    const fields = { paymentId, slot: result.slot, provider: result.provider, amount: result.amount, currency: result.currency, purpose: result.purpose, simulated: result.simulated };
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
        slot: payment.slot,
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

  /** Gives back a payment taken with a card that does not fit its region. Best effort: logged when it fails. */
  private async void(payment: Payment, providerPaymentId: string): Promise<void> {
    const adapter = this.adapterOf(payment);
    try {
      if (!adapter) throw new Error("No adapter for the payment's provider");
      await adapter.refund(providerPaymentId, payment.amount, `void-${payment.id}`);
    } catch (error) {
      this.logger.error({ event: PaymentsEvent.voidFailed, paymentId: payment.id, provider: payment.provider, errorCode: error instanceof ProviderError ? error.errorCode : "unknown" }, "Could not give back a refused card's payment");
    }
  }
}
