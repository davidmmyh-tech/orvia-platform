/**
 * A store's shoppers paying the merchant online, through a gateway account of the merchant's own
 * (docs/features/commerce/online-payment.md), in our words. Apart from PAYMENT_ADAPTERS, which takes
 * Orvistra's own plans. Modules inject STORE_GATEWAYS and import only this file. The money goes
 * from the shopper to the merchant on the gateway's own page: no card detail ever reaches us.
 * Errors: ProviderRejected (will not work by retrying) or ProviderUnavailable (try again later).
 * Amounts are integers in the smallest unit.
 */
export const STORE_GATEWAYS = Symbol("STORE_GATEWAYS");

/** What config may offer merchants. A real gateway is added here and in VENDOR_NAMES. */
export const STORE_GATEWAY_NAMES = ["simulated"] as const;
export type StoreGatewayName = (typeof STORE_GATEWAY_NAMES)[number];

/** Operation names in provider logs. */
export const StoreGatewayOperation = {
  check: "store_payments.check",
  start: "store_payments.start",
  read: "store_payments.read",
} as const;

/** Codes this capability adds to ProviderErrorCode. */
export const StoreGatewayErrorCode = {
  /** The gateway refused the merchant's keys (wrong, withdrawn, or the account closed). */
  keysRefused: "store_payments_keys_refused",
  /** A message whose signature is missing or wrong. */
  messageRefused: "store_payments_message_refused",
  /** The gateway knows no such payment. */
  unknownPayment: "store_payments_unknown_payment",
} as const;

/** The merchant's keys as they typed them, by the names the gateway's `keyFields` give. Never logged, never sent back. */
export type GatewayKeys = Record<string, string>;

/** One thing the merchant types to connect: `secret` ones are never shown again, even in part. */
export interface GatewayKeyField {
  name: string;
  secret: boolean;
}

/** What the store asks the gateway to take. The ids travel with the payment and come back in its messages. */
export interface StorePaymentRequest {
  /** Our payment id: the gateway's idempotency key. */
  paymentId: string;
  storeId: string;
  orderId: string;
  amount: number;
  currency: string;
  /** Shown on the gateway's page, for example the store's name and the order's reference. No personal details. */
  description: string;
  /** Where the gateway sends the shopper back: the order's page on the store's host. */
  returnUrl: string;
  /** Where the gateway sends its messages about this payment: the store's own address for it. */
  messageUrl: string;
}

/** A payment as the gateway keeps it, with the ids we gave it. */
export interface GatewayPayment {
  gatewayPaymentId: string;
  status: "pending" | "paid" | "failed" | "refunded";
  paymentId: string;
  storeId: string;
  orderId: string;
  amount: number;
  currency: string;
}

/** A message as it arrived: the exact bytes (signatures cover them) and headers, lower-cased. */
export interface IncomingGatewayMessage {
  rawBody: Buffer;
  headers: Record<string, string | undefined>;
}

/** What a message said. `ignored`: one the store does not act on. */
export type GatewayMessage = { kind: "payment"; messageId: string; payment: GatewayPayment } | { kind: "ignored"; messageId: string };

export interface StoreGateway {
  readonly name: StoreGatewayName;
  /** Simulated money: labelled "test" wherever it shows. */
  readonly simulated: boolean;
  /** What the merchant types to connect. */
  readonly keyFields: readonly GatewayKeyField[];
  /** A test call with the keys. Throws ProviderRejected(`store_payments_keys_refused`) when the gateway refuses them. */
  check(keys: GatewayKeys): Promise<void>;
  /** Starts a payment on the gateway's own page. The same `paymentId` twice answers the same payment. */
  start(keys: GatewayKeys, request: StorePaymentRequest): Promise<{ gatewayPaymentId: string; payUrl: string }>;
  /** A payment as the gateway has it now, for the checks that do not wait for a message. */
  read(keys: GatewayKeys, gatewayPaymentId: string): Promise<GatewayPayment>;
  /** Checks a message's signature with the store's keys, then reads it. Throws ProviderRejected(`store_payments_message_refused`). */
  readMessage(keys: GatewayKeys, message: IncomingGatewayMessage): GatewayMessage;
}

/** The gateways merchants may connect, as config offers them. */
export interface StoreGateways {
  offered(): readonly StoreGateway[];
  /** The gateway of that name, or null when it is not offered (any more). */
  byName(name: string): StoreGateway | null;
}
