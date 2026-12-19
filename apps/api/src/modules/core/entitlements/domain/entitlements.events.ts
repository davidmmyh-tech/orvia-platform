/** Log event names for trial and limits (backend-logging skill). Ids, features and counts only. */
export const EntitlementsEvent = {
  refused: "entitlements.refused",
  overrideSet: "entitlements.override_set",
  overrideCleared: "entitlements.override_cleared",
  websiteGiven: "entitlements.website_given",
  websiteRemoved: "entitlements.website_removed",
} as const;

/** Gifts from staff (gifts.md). Ids, features and amounts: never the reason or the message. */
export const GiftsEvent = {
  given: "gifts.given",
  revoked: "gifts.revoked",
  emailFailed: "gifts.email_failed",
} as const;

/** AI credits (add-ons-and-credits.md). Counts, never what the AI work was about. */
export const CreditsEvent = {
  spent: "credits.spent",
  refused: "credits.refused",
  packBought: "credits.pack_bought",
  packRemoved: "credits.pack_removed",
  gifted: "credits.gifted",
  giftRemoved: "credits.gift_removed",
  reset: "credits.reset",
  allowanceChanged: "credits.allowance_changed",
  jobRan: "credits.job_ran",
  jobFailed: "credits.job_failed",
} as const;

/** "Ask the owner" (trial-and-limits.md). */
export const PlanRequestsEvent = {
  asked: "plan_requests.asked",
} as const;

export const TrialsEvent = {
  started: "trials.started",
  notGiven: "trials.not_given",
  ended: "trials.ended",
  endChanged: "trials.end_changed",
  backfilled: "trials.backfilled",
  settingApplied: "trials.setting_applied",
  jobRan: "trials.job_ran",
  jobFailed: "trials.job_failed",
} as const;
