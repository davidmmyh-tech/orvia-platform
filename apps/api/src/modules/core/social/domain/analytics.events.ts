/** Log event names for social analytics (backend-logging skill). Ids, channels, states and counts only: never a post's text, a handle, a comment or a picture's address. */
export const AnalyticsEvent = {
  historyStarted: "analytics.history_started",
  historyDone: "analytics.history_done",
  historyRetryLater: "analytics.history_retry_later",
  historyFailed: "analytics.history_failed",
  numbersRead: "analytics.numbers_read",
  numbersFailed: "analytics.numbers_failed",
  audienceRead: "analytics.audience_read",
  audienceFailed: "analytics.audience_failed",
  pictureRefused: "analytics.picture_refused",
  sweepDone: "analytics.sweep_done",
  refreshAsked: "analytics.refresh_asked",
  importAsked: "analytics.import_asked",
  commentsFailed: "analytics.comments_failed",
} as const;
