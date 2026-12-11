/** Log event names (backend-logging skill). Ids and reason codes only: never an email, name or token. */
export const CustomerAuthEvent = {
  signupRequested: "auth.signup_requested",
  emailVerified: "auth.email_verified",
  emailVerifiedByStaff: "auth.email_verified_by_staff",
  loginSucceeded: "auth.login_succeeded",
  loginFailed: "auth.login_failed",
  loginBlocked: "auth.login_blocked",
  loggedOut: "auth.logged_out",
  passwordResetRequested: "auth.password_reset_requested",
  passwordReset: "auth.password_reset",
  passwordConfirmed: "auth.password_confirmed",
  profileUpdated: "users.profile_updated",
  passwordChanged: "users.password_changed",
  emailChangeRequested: "users.email_change_requested",
  emailChanged: "users.email_changed",
  expiredRemoved: "auth.expired_removed",
} as const;

/** Why a sign-in failed. Logged as a code; the client sees invalid_credentials, email_not_verified or sign_in_delayed. */
export type LoginFailureReason = "unknown_email" | "wrong_password" | "not_verified" | "delayed" | "blocked";
