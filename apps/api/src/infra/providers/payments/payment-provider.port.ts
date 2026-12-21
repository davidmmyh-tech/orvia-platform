/**
 * Taking payments, in our words (plans/04; docs/features/billing/subscriptions-and-payments.md).
 * Modules inject PAYMENT_ADAPTERS and import only this file. Egypt only (plan 14): one provider, in EGP. Errors: ProviderRejected (will not work
 * by retrying) or ProviderUnavailable (try again later). Amounts are integers in the smallest unit.
 */
export const PAYMENT_ADAPTERS = Symbol("PAYMENT_ADAPTERS");

/** What config may name in PAYMENTS_PROVIDER. `disabled`: payments refuse to start. */
export const PAYMENT_ADAPTER_NAMES = ["simulated", "disabled", "xpay"] as const;
export type PaymentAdapterName = (typeof PAYMENT_ADAPTER_NAMES)[number];

export type PaymentCurrency = "EGP";

/** Operation names in provider logs. */
export const PaymentOperation = {
  checkout: "payments.checkout",
  refund: "payments.refund",
  getPayment: "payments.get",
  closeCheckout: "payments.close_checkout",
} as const;

/** The failure code of a payment whose page the owner closed before paying. */
export const CHECKOUT_CANCELED = "checkout_canceled";

/** Codes this capability adds to ProviderErrorCode. */
export const PaymentErrorCode = {
  /** An event whose signature is missing, wrong or too old. Thrown as ProviderRejected. */
  eventRefused: "payments_event_refused",
  /** The provider knows no such payment. */
  unknownPayment: "payments_unknown_payment",
  /** A refund larger than what is left of the payment. */
  refundTooLarge: "payments_refund_too_large",
  /** Closing a page that is no longer open (paid or expired). Adapters read the payment instead. */
  checkoutNotOpen: "payments_checkout_not_open",
} as const;

/** One thing to pay for: a subscription's period, a renewing line or an add-on. */
export interface Purchase {
  /** Our payment id: the provider's idempotency key, so a retried call never charges twice. */
  paymentId: string;
  amount: number;
  currency: PaymentCurrency;
  /** Shown on the provider's side, for example `Orvistra: Starter, 1 month`. No personal details. */
  description: string;
  /** Where the provider's page sends the owner back when they are done: the payment's page in the dashboard. */
  returnUrl: string;
  /** How long the provider's page takes payment; it closes before we give up on the payment (PENDING_LIMIT_MS). */
  checkoutMinutes: number;
}

/**
 * Where a payment stands: only the provider's ids, never anything about the card (plan 13, no card
 * data). `failureCode` is the provider's reason in our words, for logs and the owner (`card_declined`, …).
 */
export type PaymentOutcome =
  | { status: "succeeded"; providerPaymentId: string }
  | { status: "failed"; providerPaymentId: string; failureCode: string }
  | { status: "pending"; providerPaymentId: string; checkoutUrl?: string };

/** A provider event request as it arrived: the exact bytes (signatures cover them) and headers, lower-cased. */
export interface IncomingPaymentEvent {
  rawBody: Buffer;
  headers: Record<string, string | undefined>;
}

/** What the provider told us. `ignored`: an event Orvistra does not act on. */
export type PaymentEvent =
  | { kind: "payment"; eventId: string; outcome: PaymentOutcome }
  | { kind: "chargeback_lost"; eventId: string; providerPaymentId: string; amount: number }
  | { kind: "ignored"; eventId: string };

export interface PaymentProvider {
  /** Stored on each payment; names its event endpoint, POST /v1/payments/events/{name}. */
  readonly name: Exclude<PaymentAdapterName, "disabled">;
  /** Simulated money: labelled "test" everywhere. */
  readonly simulated: boolean;
  /**
   * Starts paying for a purchase on the provider's page; nothing is kept for a later charge. A real
   * provider answers `pending` with a hosted checkout URL and confirms later by event; the simulator
   * answers at once.
   */
  createCheckout(purchase: Purchase): Promise<PaymentOutcome>;
  /** Refunds part or all of a succeeded payment. `key`: idempotency, one per refund. */
  refund(providerPaymentId: string, amount: number, key: string): Promise<{ providerRefundId: string }>;
  /**
   * Checks an event's signature, then reads it. Throws ProviderRejected(`payments_event_refused`)
   * when the signature is missing, wrong or older than 5 minutes.
   */
  parseEvent(request: IncomingPaymentEvent): PaymentEvent;
  /** A payment's current state, for reconciliation. */
  getPayment(providerPaymentId: string): Promise<PaymentOutcome>;
  /**
   * Closes a pending payment's page so nothing can be paid on it, and answers where the payment
   * ended: `failed` with CHECKOUT_CANCELED when the page was still open; otherwise what it already
   * was, `succeeded` included (paid just before), so money taken is never lost. `pending` means it
   * is still being decided and the page could not be closed. Calling it again answers the same.
   */
  closeCheckout(providerPaymentId: string): Promise<PaymentOutcome>;
}

/** The configured adapter. */
export interface PaymentAdapters {
  /** The one that takes new payments; null when payments are disabled. */
  readonly active: PaymentProvider | null;
  /** The adapter that reads events sent to POST /v1/payments/events/{name}, and answers about its payments; null when it is not configured. */
  byName(name: string): PaymentProvider | null;
}
