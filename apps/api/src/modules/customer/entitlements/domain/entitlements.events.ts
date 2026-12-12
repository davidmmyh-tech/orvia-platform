/** Log event names for trial and limits (backend-logging skill). Ids, features and counts only. */
export const EntitlementsEvent = {
  refused: "entitlements.refused",
  overrideSet: "entitlements.override_set",
  overrideCleared: "entitlements.override_cleared",
} as const;

export const TrialsEvent = {
  started: "trials.started",
  notGiven: "trials.not_given",
  ended: "trials.ended",
  endChanged: "trials.end_changed",
  backfilled: "trials.backfilled",
  jobRan: "trials.job_ran",
  jobFailed: "trials.job_failed",
} as const;
