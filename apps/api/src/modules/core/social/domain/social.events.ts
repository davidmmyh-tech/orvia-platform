/** Log event names for social publishing (backend-logging skill). Ids, channels, states and reasons only: never a handle, a name or a post's text. */
export const SocialEvent = {
  connectStarted: "social.connect_started",
  accountConnected: "social.account_connected",
  accountDisconnected: "social.account_disconnected",
  accountLostSignIn: "social.account_lost_sign_in",
  choicesSet: "social.choices_set",
  postPublished: "social.post_published",
  postPublishing: "social.post_publishing",
  postFailed: "social.post_failed",
  /** A post's video could not be sent because its file is gone: the post went on with its picture. */
  postVideoGone: "social.post_video_gone",
  postRetryLater: "social.post_retry_later",
  postsMissed: "social.posts_missed",
  postSentAgain: "social.post_sent_again",
  sendFailed: "social.send_failed",
  sweepDone: "social.sweep_done",
  webhookReceived: "social.webhook_received",
  webhookRefused: "social.webhook_refused",
} as const;
