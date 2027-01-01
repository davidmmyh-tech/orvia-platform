/**
 * Machine-readable error codes. The apps translate them (@orvistra/i18n, `error.<code>`),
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
  content_refresh_not_failed: "content_refresh_not_failed",
  outbox_not_failed: "outbox_not_failed",
  // Customer sign-up and sign-in (docs/features/customer-accounts/sign-up-and-sign-in.md)
  email_not_verified: "email_not_verified",
  token_invalid: "token_invalid",
  sign_in_delayed: "sign_in_delayed",
  signup_closed: "signup_closed",
  signup_country_not_allowed: "signup_country_not_allowed",
  reauth_required: "reauth_required",
  email_taken: "email_taken",
  // Members and workspaces (docs/features/customer-accounts/members-and-workspaces.md)
  already_member: "already_member",
  owner_cannot_leave: "owner_cannot_leave",
  account_already_owned: "account_already_owned",
  invite_for_other_user: "invite_for_other_user",
  invites_closed: "invites_closed",
  last_workspace: "last_workspace",
  // Deleting accounts and users (docs/features/customer-accounts/deleting-accounts-and-users.md)
  account_pending_deletion: "account_pending_deletion",
  // Admin views, email bounces and owner recovery (docs/features/customer-accounts/admin-views-bounces-and-recovery.md)
  recovery_closed: "recovery_closed",
  recovery_unconfirmed: "recovery_unconfirmed",
  recovery_limit: "recovery_limit",
  recovery_cooldown: "recovery_cooldown",
  recovery_stale: "recovery_stale",
  account_suspended: "account_suspended",
  // Packages and prices (docs/features/billing/packages-and-prices.md)
  package_key_taken: "package_key_taken",
  package_version_conflict: "package_version_conflict",
  package_not_publishable: "package_not_publishable",
  // Subscriptions and payments (docs/features/billing/subscriptions-and-payments.md)
  subscriptions_closed: "subscriptions_closed",
  subscription_exists: "subscription_exists",
  subscription_state_invalid: "subscription_state_invalid",
  package_unavailable: "package_unavailable",
  payment_failed: "payment_failed",
  payments_unavailable: "payments_unavailable",
  refund_request_open: "refund_request_open",
  refund_too_large: "refund_too_large",
  // Limits (docs/features/billing/free-account.md)
  limit_reached: "limit_reached",
  plan_required: "plan_required",
  // Add-ons and AI credits (docs/features/billing/add-ons-and-credits.md)
  credits_exhausted: "credits_exhausted",
  // Files and storage (docs/features/files-and-storage.md)
  storage_full: "storage_full",
  files_closed: "files_closed",
  file_too_large: "file_too_large",
  file_type_unsupported: "file_type_unsupported",
  file_unreadable: "file_unreadable",
  storage_unavailable: "storage_unavailable",
  add_ons_closed: "add_ons_closed",
  add_on_unavailable: "add_on_unavailable",
  line_unavailable: "line_unavailable",
  website_not_paid: "website_not_paid",
  feature_not_in_plan: "feature_not_in_plan",
  policies_missing: "policies_missing",
  workspace_locked: "workspace_locked",
  // AI and chat (docs/features/ai-and-chat.md)
  ai_unavailable: "ai_unavailable",
  ai_chat_closed: "ai_chat_closed",
  voice_too_long: "voice_too_long",
  voice_not_heard: "voice_not_heard",
  ai_media_closed: "ai_media_closed",
  ai_video_closed: "ai_video_closed",
  video_sound_unchangeable: "video_sound_unchangeable",
  chat_reply_running: "chat_reply_running",
  chat_nothing_to_answer: "chat_nothing_to_answer",
  /** A proposal in a chat was already confirmed or dismissed (plan 15). */
  proposal_decided: "proposal_decided",
  /** Something was written in the chat after the proposal and is being answered now: the proposal may be about to change (docs/features/ai-and-chat.md, When a card is outdated). */
  proposal_held: "proposal_held",
  /** A newer proposal of the chat took its place. */
  proposal_outdated: "proposal_outdated",
  chat_pictures_unsupported: "chat_pictures_unsupported",
  // Feedback on outputs (docs/features/output-feedback.md)
  ai_feedback_closed: "ai_feedback_closed",
  // The workspace brief (docs/features/workspace-brief.md)
  brief_closed: "brief_closed",
  brief_incomplete: "brief_incomplete",
  // The team's roles (docs/features/team-roles.md)
  team_closed: "team_closed",
  // A campaign's plan (docs/features/plan-and-tasks.md)
  plan_running: "plan_running",
  plan_approved: "plan_approved",
  plan_changed: "plan_changed",
  plan_failed: "plan_failed",
  plan_page_unavailable: "plan_page_unavailable",
  plan_video_unavailable: "plan_video_unavailable",
  task_not_retryable: "task_not_retryable",
  task_not_cancellable: "task_not_cancellable",
  task_not_in_review: "task_not_in_review",
  brief_products_full: "brief_products_full",
  brand_colors_full: "brand_colors_full",
  brief_draft_failed: "brief_draft_failed",
  sites_closed: "sites_closed",
  store_not_found: "store_not_found",
  // A workspace's own skills (docs/features/skills.md)
  skill_not_found: "skill_not_found",
  skills_full: "skills_full",
  slug_taken: "slug_taken",
  store_not_set_up: "store_not_set_up",
  site_out_of_date: "site_out_of_date",
  product_not_ready: "product_not_ready",
  product_published: "product_published",
  product_archived: "product_archived",
  site_proposal_open: "site_proposal_open",
  site_fill_running: "site_fill_running",
  // A store's custom pages (docs/features/sites/custom-pages.md)
  site_pages_closed: "site_pages_closed",
  page_changed: "page_changed",
  page_not_ready: "page_not_ready",
  page_run_going: "page_run_going",
  // A store at its merchant's own domain (docs/features/sites/own-domains.md)
  own_domains_closed: "own_domains_closed",
  // A store's messages from shoppers (docs/features/sites/messages.md)
  store_messages_closed: "store_messages_closed",
  store_message_not_found: "store_message_not_found",
  store_chat_away: "store_chat_away",
  store_chat_not_found: "store_chat_not_found",
  store_chat_closed: "store_chat_closed",
  /** The `support_chat` flag is off (support-chat.md). */
  support_closed: "support_closed",
  support_conversation_not_found: "support_conversation_not_found",
  /** A staff line to a conversation that is closed. */
  support_conversation_closed: "support_conversation_closed",
  /** Another staff member has the conversation: an admin may give it to someone else. */
  support_taken: "support_taken",
  onboarding_incomplete: "onboarding_incomplete",
  brand_logo_missing: "brand_logo_missing",
  brand_logo_unreadable: "brand_logo_unreadable",
  brand_logo_redraw_failed: "brand_logo_redraw_failed",
  /** Custom designs (docs/features/sites/custom-designs.md): the `custom_designs` flag is off. */
  designs_closed: "designs_closed",
  /** The store already has a request that has not ended. */
  design_request_open: "design_request_open",
  design_request_not_found: "design_request_not_found",
  /** The request is no longer in a status that allows this (someone moved it meanwhile). */
  design_request_moved: "design_request_moved",
  /** The one round of changes was already asked for. */
  design_changes_used: "design_changes_used",
  own_domain_not_in_plan: "own_domain_not_in_plan",
  own_domain_taken: "own_domain_taken",
  own_domain_check_failed: "own_domain_check_failed",
  product_draft_open: "product_draft_open",
  preview_unavailable: "preview_unavailable",
  publishing_closed: "publishing_closed",
  store_suspended: "store_suspended",
  // Cart and checkout (docs/features/commerce/checkout.md)
  store_not_open: "store_not_open",
  product_unavailable: "product_unavailable",
  not_enough_stock: "not_enough_stock",
  checkout_blocked: "checkout_blocked",
  shipping_way_unavailable: "shipping_way_unavailable",
  order_total_changed: "order_total_changed",
  // Running orders (docs/features/commerce/orders.md)
  order_move_not_allowed: "order_move_not_allowed",
  order_not_editable: "order_not_editable",
  order_payment_not_allowed: "order_payment_not_allowed",
  // Discounts (docs/features/commerce/discounts.md)
  discount_code_taken: "discount_code_taken",
  discount_code_unknown: "discount_code_unknown",
  discount_used_up: "discount_used_up",
  discount_already_used: "discount_already_used",
  discount_ended: "discount_ended",
  // Shopper accounts (docs/features/commerce/shopper-accounts.md)
  shopper_code_invalid: "shopper_code_invalid",
  shopper_signed_out: "shopper_signed_out",
  // Paying a store online (docs/features/commerce/online-payment.md)
  store_payments_closed: "store_payments_closed",
  store_gateway_keys_refused: "store_gateway_keys_refused",
  store_gateway_unavailable: "store_gateway_unavailable",
  store_payment_unavailable: "store_payment_unavailable",
  // Social publishing (docs/features/social-publishing.md)
  social_closed: "social_closed",
  social_unavailable: "social_unavailable",
  social_no_connection: "social_no_connection",
  post_published: "post_published",
  post_not_sendable: "post_not_sendable",
  // Social analytics (docs/features/social-analytics.md)
  analytics_range: "analytics_range",
  analytics_refreshed_recently: "analytics_refreshed_recently",
  comments_unavailable: "comments_unavailable",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
