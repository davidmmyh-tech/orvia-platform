/** Log event names for AI actions and chat (backend-logging skill). Ids, counts and costs only: never what was written. */
export const AiEvent = {
  ran: "ai.ran",
  failed: "ai.failed",
  capReached: "ai.cap_reached",
  spendNotRecorded: "ai.spend_not_recorded",
  balanceChecked: "ai.balance_checked",
  balanceCheckFailed: "ai.balance_check_failed",
  callNotRecorded: "ai.call_not_recorded",
  ratesRead: "ai.rates_read",
  ratesReadFailed: "ai.rates_read_failed",
  spendChecked: "ai.spend_checked",
  spendCheckFailed: "ai.spend_check_failed",
  /** A picture or a 3D model was made, or was not. Ids, the model, the cost and the size: never the prompt. */
  mediaMade: "ai.media_made",
  mediaFailed: "ai.media_failed",
  /** A person's recording was written down. Never the words. */
  transcribed: "ai.transcribed",
  /** Made and paid for at the provider, and then not kept. */
  mediaNotStored: "ai.media_not_stored",
} as const;

/** Feedback on outputs. Ids and the rating only: never the notes. */
export const FeedbackEvent = {
  given: "feedback.given",
  reviewed: "feedback.reviewed",
  requestViewed: "feedback.request_viewed",
  deleted: "feedback.deleted",
} as const;

export const ChatEvent = {
  campaignStarted: "campaign.started",
  campaignDeleted: "campaign.deleted",
  started: "chat.started",
  deleted: "chat.deleted",
  compacted: "chat.compacted",
  proposalConfirmed: "chat.proposal_confirmed",
  proposalFailed: "chat.proposal_failed",
  autoApproveChanged: "team.auto_approve_changed",
  replied: "chat.replied",
  /** A person stopped a reply. */
  replyStopped: "chat.reply_stopped",
  /** This process is going away: the replies it was writing are saved as they are. */
  repliesStopped: "chat.replies_stopped",
  replyNotReleased: "chat.reply_not_released",
  /** A reply was written and could not be kept: its chat was deleted meanwhile, or the database failed. */
  replyNotSaved: "chat.reply_not_saved",
  proposalsAdopted: "chat.proposals_adopted",
  /** Part of the work a reply proposed could not be read: where and why, never what was written. */
  workUnread: "chat.work_unread",
  /** A reply asked the person something without answers to pick from, and was asked for them: never what it said. */
  choicesAsked: "chat.choices_asked",
  suggestionsUnread: "chat.suggestions_unread",
  waitingUnread: "chat.waiting_unread",
  summarised: "chat.summarised",
  summarySkipped: "chat.summary_skipped",
} as const;
