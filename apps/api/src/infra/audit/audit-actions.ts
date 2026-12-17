/**
 * Every audit action, `<area>.<past_tense>`. Renaming one breaks searches over old records,
 * so treat these as an API. The admin translates them for display.
 */
export const AuditAction = {
  flagChanged: "flag.changed",
  staffCreated: "staff.created",
  staffPasswordReset: "staff.password_reset",
  staffUpdated: "staff.updated",
  contentPublished: "content.published",
  contentRolledBack: "content.rolled_back",
  contentRefreshRetried: "content.refresh_retried",
  userEmailVerifiedByStaff: "user.email_verified_by_staff",
  inviteCreated: "invite.created",
  inviteRevoked: "invite.revoked",
  memberJoined: "member.joined",
  memberAccessChanged: "member.access_changed",
  memberRemoved: "member.removed",
  memberLeft: "member.left",
  memberRoleChanged: "member.role_changed",
  workspaceCreated: "workspace.created",
  workspaceRenamed: "workspace.renamed",
  workspaceDeleted: "workspace.deleted",
  accountStarted: "account.started",
  accountDeletionRequested: "account.deletion_requested",
  accountDeletionCanceled: "account.deletion_canceled",
  accountDeleted: "account.deleted",
  userDeleted: "user.deleted",
  accountRecoveryLinked: "account_recovery.linked",
  accountRecoveryUnlinked: "account_recovery.unlinked",
  accountRecoveryApproved: "account_recovery.approved",
  accountRecoveryRejected: "account_recovery.rejected",
  accountRecoveryCanceled: "account_recovery.canceled",
  emailSuppressionRemoved: "email_suppression.removed",
  accountSuspended: "account.suspended",
  accountSuspensionLifted: "account.suspension_lifted",
  packageCreated: "package.created",
  packageUpdated: "package.updated",
  packagePricesChanged: "package.prices_changed",
  packageCardUpdated: "package.card_updated",
  packagePublished: "package.published",
  packageArchived: "package.archived",
  packageRestored: "package.restored",
  packageDeleted: "package.deleted",
  packagesReordered: "package.reordered",
  vatNoteUpdated: "vat_note.updated",
  pricingTextUpdated: "pricing_text.updated",
  refundRequestApproved: "refund_request.approved",
  refundRequestRefused: "refund_request.refused",
  accountBillingCountryChanged: "account.billing_country_changed",
  trialSettingsUpdated: "trial_settings.updated",
  addOnPricesUpdated: "add_on_prices.updated",
  aiSettingsUpdated: "ai_settings.updated",
  accountTrialEndChanged: "account.trial_end_changed",
  accountLimitOverrideSet: "account.limit_override_set",
  accountLimitOverrideCleared: "account.limit_override_cleared",
  accountGiftGiven: "account.gift_given",
  accountGiftRevoked: "account.gift_revoked",
  /** A retention rule ran live: by the daily job (system) or from the admin (staff). Counts only. */
  retentionRan: "retention.ran",
  alertDismissed: "alert.dismissed",
  retentionDryRunRequested: "retention.dry_run_requested",
  /** Output feedback (docs/features/output-feedback.md). Never the notes or the internal note's text. */
  feedbackReviewed: "feedback.reviewed",
  feedbackRequestViewed: "feedback.request_viewed",
  feedbackDeleted: "feedback.deleted",
  /** The team's tasks (docs/features/plan-and-tasks.md). Statuses and ids, never a task's text. */
  taskRetried: "task.retried",
  taskCancelled: "task.cancelled",
  /** Social publishing (docs/features/social-publishing.md). Ids, channels and states: never a handle, a name or a post's text. */
  socialAccountConnected: "social_account.connected",
  socialAccountDisconnected: "social_account.disconnected",
  socialAccountChoicesSet: "social_account.choices_set",
  postSentAgain: "post.sent_again",
  postRetried: "post.retried",
  /** Social analytics (docs/features/social-analytics.md). Ids, channels and counts only. */
  analyticsRefreshed: "analytics.refreshed",
  analyticsImportRequested: "analytics.import_requested",
  analyticsImportRetried: "analytics.import_retried",
  /** Files and storage (docs/features/files-and-storage.md). Counts only. */
  storageCheckRequested: "storage.check_requested",
  storageDeletionsRetried: "storage.deletions_retried",
  storageSettingsUpdated: "storage.settings_updated",
} as const;

export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

/** What an audit event is about. */
export const AuditTarget = {
  flag: "flag",
  staff: "staff",
  contentEntry: "content_entry",
  landingRefresh: "landing_refresh",
  user: "user",
  invite: "invite",
  member: "member",
  account: "account",
  workspace: "workspace",
  recoveryRequest: "account_recovery_request",
  emailSuppression: "email_suppression",
  package: "package",
  /** The order of all packages (target id `packages`). */
  packageOrder: "package_order",
  /** A region's VAT note (target id: the region). */
  vatNote: "vat_note",
  /** The landing pricing section's text (target id `landing`). */
  pricingText: "pricing_text",
  refundRequest: "refund_request",
  /** The product's trial setting (target id `product`). */
  trialSettings: "trial_settings",
  addOnPrices: "add_on_prices",
  aiSettings: "ai_settings",
  /** A retention rule (target id: the rule's id, for example `retention.runs`). */
  retentionRule: "retention_rule",
  staffAlert: "staff_alert",
  outputFeedback: "output_feedback",
  campaignTask: "campaign_task",
  socialAccount: "social_account",
  post: "post",
  /** File storage as a whole (target id `storage`). */
  storage: "storage",
} as const;

export type AuditTarget = (typeof AuditTarget)[keyof typeof AuditTarget];
