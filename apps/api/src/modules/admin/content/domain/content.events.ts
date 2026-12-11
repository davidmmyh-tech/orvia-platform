/**
 * Log event names (backend-logging skill). These become audit events once the audit
 * module exists (docs/features/landing-cms.md, Prerequisites).
 */
export const ContentEvent = {
  saved: "content.saved",
  published: "content.published",
  rolledBack: "content.rolled_back",
  seeded: "content.seeded",
  deployQueued: "content.deploy_queued",
  deploySucceeded: "content.deploy_succeeded",
  deploySkipped: "content.deploy_skipped",
  deployRetrying: "content.deploy_retrying",
  deployFailed: "content.deploy_failed",
  deployRetried: "content.deploy_retried",
} as const;
