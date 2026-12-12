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
  contentDeployRetried: "content.deploy_retried",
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
} as const;

export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

/** What an audit event is about. */
export const AuditTarget = {
  flag: "flag",
  staff: "staff",
  contentEntry: "content_entry",
  landingDeploy: "landing_deploy",
  user: "user",
  invite: "invite",
  member: "member",
  account: "account",
  workspace: "workspace",
  recoveryRequest: "account_recovery_request",
  emailSuppression: "email_suppression",
} as const;

export type AuditTarget = (typeof AuditTarget)[keyof typeof AuditTarget];
