/** Log event names (backend-logging skill). Counts and ids only, never row content. */
export const RetentionEvent = {
  /** One rule finished, live or dry: its counts, duration and status. */
  ran: "retention.ran",
  failed: "retention.failed",
  /** `retention_paused` is on: nothing ran. */
  paused: "retention.paused",
  /** Another worker holds the rule's lock. */
  skippedLocked: "retention.skipped_locked",
  /** The daily job's summary. */
  dailyRan: "retention.daily_ran",
} as const;
