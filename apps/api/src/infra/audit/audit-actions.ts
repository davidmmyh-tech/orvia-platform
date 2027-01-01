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
  /** A workspace's business details changed (business-details.md): which fields and the "show the address" switch, never a value. */
  businessDetailsChanged: "workspace.business_details_changed",
  /** One of a workspace's own skills was added, changed or removed (skills.md): its id, its roles and its switch, never its name or words. */
  skillAdded: "workspace.skill_added",
  skillChanged: "workspace.skill_changed",
  skillRemoved: "workspace.skill_removed",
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
  accountOnboarded: "account.onboarded",
  accountOnboardingSkipped: "account.onboarding_skipped",
  // Custom designs (docs/features/sites/custom-designs.md).
  designRequested: "design_request.submitted",
  designReviewing: "design_request.in_review",
  designAccepted: "design_request.accepted",
  designDeclined: "design_request.declined",
  designStarted: "design_request.started",
  designReady: "design_request.ready",
  designChangesAsked: "design_request.changes_requested",
  designCancelled: "design_request.cancelled",
  designPriceSet: "design_settings.price_set",
  templateGranted: "template.granted",
  templateGrantRevoked: "template.grant_revoked",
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
  freeAccountSettingsUpdated: "free_account_settings.updated",
  addOnPricesUpdated: "add_on_prices.updated",
  aiSettingsUpdated: "ai_settings.updated",
  accountLimitOverrideSet: "account.limit_override_set",
  accountLimitOverrideCleared: "account.limit_override_cleared",
  accountGiftGiven: "account.gift_given",
  accountGiftRevoked: "account.gift_revoked",
  /** Staff gave an account a plan free, or ended one they gave (billing/given-plans.md). */
  accountPlanGiven: "account.plan_given",
  accountPlanEnded: "account.plan_ended",
  /** Staff gave one workspace a website beyond what its plan covers, or took it back (sites/store.md). */
  workspaceWebsiteGiven: "workspace.website_given",
  workspaceWebsiteRemoved: "workspace.website_removed",
  /** A store went public, or was taken back to a draft, by its owner or an admin (sites/publishing.md). */
  storePublished: "store.published",
  storeUnpublished: "store.unpublished",
  /** A store's template was changed, by its owner or an admin: a public store looks different at once (sites/templates.md). */
  storeTemplateChanged: "store.template_changed",
  /** A store's live chat was switched on or off, or its hours changed, by its owner or an admin (sites/messages.md). */
  storeChatSettingsChanged: "store.chat_settings_changed",
  /** Support (support-chat.md): ids only, never the words. */
  supportTaken: "support.taken",
  supportAssigned: "support.assigned",
  supportReplied: "support.replied",
  supportNoted: "support.noted",
  supportClosed: "support.closed",
  supportHoursChanged: "support.hours_changed",
  roleAutoApproveChanged: "team.auto_approve_changed",
  /** Staff took a store away from the public, or gave it back, with a reason (sites/abuse-controls.md). */
  storeSuspended: "store.suspended",
  outboxRetried: "outbox.retried",
  outboxDiscarded: "outbox.discarded",
  storeRestored: "store.restored",
  /** Staff took a store's address back, with a reason: the address is blocked and the store is a draft on a generated one. */
  storeAddressTakenBack: "store.address_taken_back",
  storeReportClosed: "store.report_closed",
  /** A store's own domain was asked for, or let go, by its owner, an admin or staff (sites/own-domains.md). */
  storeDomainAdded: "store.domain_added",
  storeDomainRemoved: "store.domain_removed",
  /** A store's currency, low-stock number or language rule for products changed (commerce/catalog.md). */
  catalogSettingsChanged: "catalog.settings_changed",
  /** A store's shipping ways were saved, or its number for orders through chat (commerce/checkout.md). */
  shippingSaved: "shipping.saved",
  /** A store's order moved, was paid or unpaid, edited, typed in, or given a courier (commerce/orders.md). */
  orderMoved: "order.moved",
  orderPaymentSet: "order.payment_set",
  orderEdited: "order.edited",
  orderTyped: "order.typed",
  /** What a campaign cost was typed, changed or taken away (commerce/revenue.md). */
  campaignCostSet: "campaign.cost_set",
  orderCourierSet: "order.courier_set",
  discountCreated: "discount.created",
  discountSaved: "discount.saved",
  discountEnded: "discount.ended",
  shopperExported: "shopper.exported",
  shopperDeleted: "shopper.deleted",
  /** A store's own gateway was connected or disconnected (commerce/online-payment.md). The gateway's name only, never a key. */
  storeGatewayConnected: "store.gateway_connected",
  storeGatewayDisconnected: "store.gateway_disconnected",
  orderChatChanged: "store.order_chat_changed",
  /** A store's custom page was made, shown to visitors, taken off or deleted (sites/custom-pages.md). Never what it says. */
  pageCreated: "page.created",
  pagePublished: "page.published",
  pageUnpublished: "page.unpublished",
  pageDeleted: "page.deleted",
  /** A product went on the store or came off it, was archived, restored or deleted (commerce/catalog.md). */
  productPublished: "product.published",
  productUnpublished: "product.unpublished",
  productArchived: "product.archived",
  productRestored: "product.restored",
  productDeleted: "product.deleted",
  /** A variant's price, sale price or cost changed. */
  productPriceChanged: "product.price_changed",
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
  outboxMessage: "outbox_message",
  user: "user",
  invite: "invite",
  member: "member",
  account: "account",
  workspace: "workspace",
  store: "store",
  supportConversation: "support_conversation",
  /** Support's hours (target id `support`). */
  supportHours: "support_hours",
  order: "order",
  discount: "discount",
  shopper: "shopper",
  storeReport: "store_report",
  storePage: "store_page",
  designRequest: "design_request",
  /** Custom designs' settings (target id `designs`). */
  designSettings: "design_settings",
  /** A private template (target id: its key). */
  template: "template",
  product: "product",
  recoveryRequest: "account_recovery_request",
  emailSuppression: "email_suppression",
  package: "package",
  /** The order of all packages (target id `packages`). */
  packageOrder: "package_order",
  /** The VAT note. */
  vatNote: "vat_note",
  /** The landing pricing section's text (target id `landing`). */
  pricingText: "pricing_text",
  refundRequest: "refund_request",
  /** The free account's setting (target id `product`). */
  freeAccountSettings: "free_account_settings",
  addOnPrices: "add_on_prices",
  aiSettings: "ai_settings",
  /** A retention rule (target id: the rule's id, for example `retention.runs`). */
  retentionRule: "retention_rule",
  staffAlert: "staff_alert",
  outputFeedback: "output_feedback",
  campaign: "campaign",
  campaignTask: "campaign_task",
  socialAccount: "social_account",
  post: "post",
  /** File storage as a whole (target id `storage`). */
  storage: "storage",
} as const;

export type AuditTarget = (typeof AuditTarget)[keyof typeof AuditTarget];
