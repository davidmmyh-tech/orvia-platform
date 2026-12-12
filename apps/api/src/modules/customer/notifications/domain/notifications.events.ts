/** Log event names (backend-logging skill). Never the recipient or the email's values. */
export const NotificationEvent = {
  emailQueued: "notifications.email_queued",
  emailSent: "notifications.email_sent",
  emailRetrying: "notifications.email_retrying",
  emailFailed: "notifications.email_failed",
  /** The address is suppressed: the job ends without calling the provider. */
  emailSkippedSuppressed: "notifications.email_skipped_suppressed",
  webhookReceived: "notifications.webhook_received",
  webhookRefused: "notifications.webhook_refused",
  /** Logged with the hash prefix only. */
  addressSuppressed: "notifications.address_suppressed",
  addressUnsuppressed: "notifications.address_unsuppressed",
} as const;
