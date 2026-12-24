/** Log event names for limits (backend-logging skill). Ids, features and counts only. */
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
  freeGiven: "credits.free_given",
  jobRan: "credits.job_ran",
  jobFailed: "credits.job_failed",
} as const;

/** "Ask the owner" (free-account.md). */
export const PlanRequestsEvent = {
  asked: "plan_requests.asked",
} as const;

/** The free account (free-account.md): its credits given once, and its setting. */
export const FreeAccountEvent = {
  given: "free_account.credits_given",
  notGiven: "free_account.credits_not_given",
  claimForgotten: "free_account.claim_forgotten",
} as const;
