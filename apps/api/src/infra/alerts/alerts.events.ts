/** Log event names for staff alerts (backend-logging skill). */
export const AlertEvent = {
  raised: "alert.raised",
  emailed: "alert.emailed",
  emailFailed: "alert.email_failed",
  dismissed: "alert.dismissed",
} as const;
