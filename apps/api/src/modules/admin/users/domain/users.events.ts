/** Log event names (backend-logging skill). The change itself is an audit event. */
export const UsersEvent = {
  pendingSignupVerified: "users.pending_signup_verified",
  accountSuspended: "users.account_suspended",
  accountSuspensionLifted: "users.account_suspension_lifted",
  suppressionLifted: "users.email_suppression_lifted",
} as const;
