/** Log event names (backend-logging skill). Changes to staff accounts are also audit events (infra/audit). */
export const AuthEvent = {
  loginSucceeded: "auth.staff_login_succeeded",
  loginFailed: "auth.staff_login_failed",
  loggedOut: "auth.staff_logged_out",
  setupCompleted: "auth.setup_completed",
  setupRefused: "auth.setup_refused",
} as const;

/** Why a login failed. Logged as a code only; the client always sees invalid_credentials. */
export type LoginFailureReason = "unknown_username" | "wrong_password" | "disabled";

/** Why first-time setup was refused. Logged as a code only. */
export type SetupRefusalReason = "done" | "closed" | "token_invalid";
