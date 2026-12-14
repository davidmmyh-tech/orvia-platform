/**
 * Log event names (backend-logging skill). These become audit events once the audit
 * module exists (docs/features/landing-cms.md, Prerequisites).
 */
export const ContentEvent = {
  saved: "content.saved",
  published: "content.published",
  rolledBack: "content.rolled_back",
  seeded: "content.seeded",
  refreshQueued: "content.refresh_queued",
  refreshSucceeded: "content.refresh_succeeded",
  refreshSkipped: "content.refresh_skipped",
  refreshRetrying: "content.refresh_retrying",
  refreshFailed: "content.refresh_failed",
  refreshRetried: "content.refresh_retried",
} as const;
