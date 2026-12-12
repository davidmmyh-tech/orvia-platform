import type { RecoveryRejection, RecoveryStatus, SuspensionReason } from "./users.service";

/** Staff-facing words for the API's keys. The admin is English only. */

export const SUSPENSION_REASONS: readonly SuspensionReason[] = ["payment_issue", "terms_violation", "security_review", "other"];

export const SUSPENSION_REASON_LABELS: Record<SuspensionReason, string> = {
  payment_issue: "Payment issue",
  terms_violation: "Terms violation",
  security_review: "Security review",
  other: "Other",
};

export const RECOVERY_STATUS_LABELS: Record<RecoveryStatus, string> = {
  unconfirmed: "Email not confirmed",
  waiting: "Waiting for a link",
  linked: "Linked",
  approved: "Approved",
  rejected: "Rejected",
  canceled: "Canceled by the owner",
  expired: "Expired",
};

export const RECOVERY_STATUS_TONE: Record<RecoveryStatus, "info" | "ok" | "warn" | "bad" | "off"> = {
  unconfirmed: "off",
  waiting: "warn",
  linked: "info",
  approved: "ok",
  rejected: "bad",
  canceled: "off",
  expired: "off",
};

export const REJECTIONS: readonly RecoveryRejection[] = ["not_convinced", "no_account", "other"];

export const REJECTION_LABELS: Record<RecoveryRejection, string> = {
  not_convinced: "Answers don't convince",
  no_account: "No matching account",
  other: "Other",
};

/** The recovery form's questions, as the person read them (the dashboard's English text). */
export const RECOVERY_QUESTION_LABELS: Record<string, string> = {
  businessName: "Business or workspace name",
  signUpDate: "When the account was created",
  billingCountry: "Billing country",
  billingCurrency: "Billing currency",
  subscription: "Subscription plan",
  workspaceCount: "Number of workspaces",
  workspaceNames: "Workspace names",
  workspaceBrands: "Brands or products in the workspaces",
  memberCount: "Number of team members",
  memberNames: "Team members' names or emails",
  pendingInvites: "Invites not yet accepted",
  lastInvited: "Last person invited",
  lastPayment: "Last payment (date and amount)",
  card: "Payment card (brand and last 4 digits)",
  lastInvoice: "Last invoice number",
  lastSignIn: "Last sign-in (when, from where)",
  lastWorkspaceChange: "Last workspace change",
  lastInviteSent: "Last invite sent",
  lastMemberChange: "Last team change",
  lastExport: "Last data export",
  lastBillingChange: "Last billing change",
};

/** The overview's daily series, in reading order. */
export const SERIES_LABELS: Record<string, string> = {
  signups_requested: "Sign-ups started",
  signups_verified: "Sign-ups verified",
  sign_in_failed: "Failed sign-ins",
  sign_in_blocked: "Sign-ins blocked",
  invites_sent: "Invites sent",
  invites_accepted: "Invites accepted",
  emails_sent: "Emails sent",
  emails_failed: "Emails failed",
  emails_suppressed: "Emails skipped (suppressed)",
  bounces: "Bounces",
  complaints: "Spam complaints",
  deletions_requested: "Deletions requested",
  deletions_completed: "Deletions completed",
  recovery_requests: "Recovery requests",
  purge_failed: "Purge failures",
};
