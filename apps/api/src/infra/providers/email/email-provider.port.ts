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
} as const;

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
}

export interface SentEmail {
  /** The provider's id for the message. Safe to log. */
  providerMessageId: string;
}

export interface EmailProvider {
  readonly name: EmailProviderName;
  send(email: OutgoingEmail): Promise<SentEmail>;
}
