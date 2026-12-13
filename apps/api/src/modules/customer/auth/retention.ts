import { expire, moduleRules, withParent } from "../../../infra/retention/retention-rule";

/** What sign-up and sign-in leave behind once it has expired (docs/features/customer-accounts/sign-up-and-sign-in.md). */
export const customerAuthRules = moduleRules("customer-auth", [
  expire({ id: "auth.pending_signups", model: "PendingSignup", personalData: true, field: "expiresAt", description: "A sign-up whose email link expired is removed." }),
  expire({ id: "auth.user_tokens", model: "UserToken", personalData: true, field: "expiresAt", description: "Expired links (password reset, email change) are removed." }),
  expire({ id: "auth.invites", model: "Invite", personalData: true, field: "expiresAt", description: "An invite nobody accepted in time is removed." }),
  withParent({ id: "auth.invite_workspaces", model: "InviteWorkspace", parent: "Invite", personalData: false, description: "The workspaces an invite gives go with the invite." }),
]);
