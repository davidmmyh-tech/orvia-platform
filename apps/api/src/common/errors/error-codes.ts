/**
 * Machine-readable error codes. The apps translate them (@orvia/i18n, `error.<code>`),
 * so every new code needs English and Arabic text in the frontend in the same PR.
 */
export const ErrorCode = {
  internal_error: "internal_error",
  service_unavailable: "service_unavailable",
  bad_request: "bad_request",
  validation_failed: "validation_failed",
  unauthorized: "unauthorized",
  forbidden: "forbidden",
  not_found: "not_found",
  conflict: "conflict",
  payload_too_large: "payload_too_large",
  rate_limited: "rate_limited",
  csrf_invalid: "csrf_invalid",
  // Staff login and management (docs/features/staff-login.md)
  invalid_credentials: "invalid_credentials",
  username_taken: "username_taken",
  cannot_change_own_account: "cannot_change_own_account",
  // First-time setup (docs/features/first-time-setup.md)
  setup_done: "setup_done",
  setup_closed: "setup_closed",
  setup_token_invalid: "setup_token_invalid",
  // Landing CMS (docs/features/landing-cms.md)
  content_draft_conflict: "content_draft_conflict",
  content_no_changes: "content_no_changes",
  content_deploy_not_failed: "content_deploy_not_failed",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
