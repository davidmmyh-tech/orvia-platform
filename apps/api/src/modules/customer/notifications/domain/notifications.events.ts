/** Log event names (backend-logging skill). Never the recipient or the email's values. */
export const NotificationEvent = {
  emailQueued: "notifications.email_queued",
  emailSent: "notifications.email_sent",
  emailRetrying: "notifications.email_retrying",
  emailFailed: "notifications.email_failed",
} as const;
