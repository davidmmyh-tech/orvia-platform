/**
 * Sending email, in our words (plans/04). Modules inject EMAIL_PROVIDER and import only this file.
 * Errors: ProviderRejected (will not work by retrying) or ProviderUnavailable (try again later).
 */
export const EMAIL_PROVIDER = Symbol("EMAIL_PROVIDER");

export const EMAIL_PROVIDER_NAMES = ["simulated", "resend"] as const;
export type EmailProviderName = (typeof EMAIL_PROVIDER_NAMES)[number];

/** Operation name in provider logs. */
export const EmailOperation = { send: "email.send" } as const;

/** Codes this capability adds to ProviderErrorCode. */
export const EmailErrorCode = {
  invalidRecipient: "email_invalid_recipient",
  /** A webhook whose signature is missing, wrong or too old. Thrown as ProviderRejected. */
  webhookRefused: "email_webhook_refused",
} as const;

/** A webhook request as it arrived: the exact bytes (signatures cover them) and its headers, lower-cased. */
export interface IncomingWebhook {
  rawBody: Buffer;
  headers: Record<string, string | undefined>;
}

/**
 * What the provider told us, in our words (admin-views-bounces-and-recovery.md, Email bounces).
 * `bounced` is a permanent bounce only: a temporary one is `ignored`. `unsuppressed`: the address
 * was taken off the provider's own suppression list.
 */
export type EmailWebhookEvent =
  | { kind: "bounced" | "complained" | "unsuppressed"; eventId: string; recipients: string[] }
  | { kind: "ignored"; eventId: string };

export interface OutgoingEmail {
  /** One recipient per email, so one person's address never shows in another's message. */
  to: string;
  subject: string;
  html: string;
  /** Plain text version, for clients that do not show HTML. */
  text: string;
  /**
   * The same key sends at most once (kept by the provider for at least 24 hours), so a retried
   * job never sends twice. Build it from what the email is about, for example `verify-email:<tokenId>`.
   */
  idempotencyKey: string;
  /** Which email this is, for example `verify_email`. Letters, digits, `_` and `-` only. */
  template: string;
  /**
   * Sent for a store (docs/features/commerce/orders.md): from the stores' own sending address
   * under the store's name, with replies to the merchant. Left out: Orvistra's own address.
   */
  sender?: { name: string; replyTo: string | null };
}

export interface SentEmail {
  /** The provider's id for the message. Safe to log. */
  providerMessageId: string;
}

export interface EmailProvider {
  readonly name: EmailProviderName;
  send(email: OutgoingEmail): Promise<SentEmail>;
  /**
   * Checks a webhook's signature and reads it. Throws ProviderRejected(`email_webhook_refused`)
   * when the signature is missing or wrong, or the request is older than 5 minutes (replay).
   */
  readWebhook(request: IncomingWebhook): EmailWebhookEvent;
}
