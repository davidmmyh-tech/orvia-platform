/**
 * Taking payments, in our words (plans/04; docs/features/billing/subscriptions-and-payments.md).
 * Modules inject PAYMENT_SLOTS and import only this file. Errors: ProviderRejected (will not work
 * by retrying) or ProviderUnavailable (try again later). Amounts are integers in the smallest unit.
 */
export const PAYMENT_SLOTS = Symbol("PAYMENT_SLOTS");

/** What config may put in a slot. `disabled`: the slot refuses to start payments. */
export const PAYMENT_ADAPTER_NAMES = ["simulated", "disabled"] as const;
export type PaymentAdapterName = (typeof PAYMENT_ADAPTER_NAMES)[number];

/** The two fixed slots, one per price region. */
export const PAYMENT_SLOT_NAMES = ["egypt", "global"] as const;
export type PaymentSlot = (typeof PAYMENT_SLOT_NAMES)[number];

export type PaymentCurrency = "EGP" | "USD";

/** Operation names in provider logs. */
export const PaymentOperation = {
  checkout: "payments.checkout",
  charge: "payments.charge",
  refund: "payments.refund",
  getPayment: "payments.get",
} as const;

/** Codes this capability adds to ProviderErrorCode. */
export const PaymentErrorCode = {
  /** An event whose signature is missing, wrong or too old. Thrown as ProviderRejected. */
  eventRefused: "payments_event_refused",
  /** The provider knows no such payment. */
  unknownPayment: "payments_unknown_payment",
  /** A refund larger than what is left of the payment. */
  refundTooLarge: "payments_refund_too_large",
} as const;

/** The card as the provider reports it. Never its number. */
export interface CardInfo {
  brand: string;
  last4: string;
  /** Issuing country, ISO 3166-1 alpha-2, upper case. */
  country: string;
}

/** One thing to pay for: a subscription period (later, an add-on). */
export interface Purchase {
  /** Our payment id: the provider's idempotency key, so a retried call never charges twice. */
  paymentId: string;
  amount: number;
  currency: PaymentCurrency;
  /** Shown on the provider's side, for example `Orvistra: Starter, 1 month`. No personal details. */
  description: string;
  /** Keep the card for renewals (our renewal job charges it). */
  saveCard: boolean;
}

/**
 * Where a payment stands. `succeeded` with a saved card carries its token when one was asked for.
 * `failureCode` is the provider's reason in our words, for logs and the owner (`card_declined`, …).
 */
export type PaymentOutcome =
  | { status: "succeeded"; providerPaymentId: string; card: CardInfo; savedCardToken?: string }
  | { status: "failed"; providerPaymentId: string; failureCode: string; card?: CardInfo }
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
   * Starts paying for a purchase with a new card. A real provider answers `pending` with a hosted
   * checkout URL and confirms later by event; the simulator answers at once.
   */
  createCheckout(purchase: Purchase): Promise<PaymentOutcome>;
  /** Charges a saved card without the customer present (renewals). */
  chargeSavedPaymentMethod(token: string, purchase: Purchase): Promise<PaymentOutcome>;
  /** Refunds part or all of a succeeded payment. `key`: idempotency, one per refund. */
  refund(providerPaymentId: string, amount: number, key: string): Promise<{ providerRefundId: string }>;
  /**
   * Checks an event's signature, then reads it. Throws ProviderRejected(`payments_event_refused`)
   * when the signature is missing, wrong or older than 5 minutes.
   */
  parseEvent(request: IncomingPaymentEvent): PaymentEvent;
  /** A payment's current state, for reconciliation. */
  getPayment(providerPaymentId: string): Promise<PaymentOutcome>;
}

/** The adapter in each slot; null when the slot is disabled. */
export interface PaymentSlots {
  forSlot(slot: PaymentSlot): PaymentProvider | null;
  /** The adapter that reads events sent to POST /v1/payments/events/{name}; null when none is configured. */
  byName(name: string): PaymentProvider | null;
}
