/**
 * Every feature flag, declared here so code can only ask for a flag that exists.
 * A flag is off until an admin turns it on. The admin app has a name and description
 * for each key, in English and Arabic.
 */
export const FLAG_KEYS = [
  /** Customer sign-up (docs/features/customer-accounts/sign-up-and-sign-in.md). Off: new sign-ups are refused. */
  "customer_signup",
  /** Inviting people to an account (docs/features/customer-accounts/members-and-workspaces.md). Off: no new invites; sent ones still work. */
  "customer_invites",
  /** Pauses the daily purge of deleted accounts (docs/features/customer-accounts/deleting-accounts-and-users.md). On: due deletions wait; asking and canceling still work. */
  "account_purge_paused",
  /** Lost owner recovery requests (docs/features/customer-accounts/admin-views-bounces-and-recovery.md). Off: new requests are refused; waiting ones can still be decided. */
  "account_recovery",
  /** Starting subscriptions (docs/features/billing/subscriptions-and-payments.md). Off: new subscriptions are refused; existing ones keep renewing. */
  "customer_subscriptions",
  /** Buying add-ons (docs/features/billing/add-ons-and-credits.md). Off: nothing can be bought; add-ons bought keep counting. */
  "add_ons",
  /** A workspace's website (docs/features/billing/renewing-lines.md). Off: no website slot is sold and no website is switched on; the dashboard hides the line. Slots already paid keep counting and renewing. */
  "sites",
  /** Stores in public (docs/features/sites/publishing.md). Off: no store can be published and every published store answers "unavailable" (the kill switch); building, previews and the dashboard go on. */
  "storefront",
  /** Shoppers paying a store online on its own gateway (docs/features/commerce/online-payment.md). Off: checkout offers cash only and connecting is closed (the kill switch); payments already started still get their messages. */
  "store_payments",
  /** A store's custom pages (docs/features/sites/custom-pages.md). Off: none is made, changed or published, and no store shows one (the kill switch); nothing is deleted. */
  "site_pages",
  /** A store at its merchant's own domain (docs/features/sites/own-domains.md). Off: none is connected or checked by a person; domains already live stay, and letting one go stays open. */
  "own_domains",
  /** A store's messages from shoppers (docs/features/sites/messages.md). Off: the contact form takes nothing and the dashboard's Messages page is closed (the kill switch); messages kept stay. */
  "store_messages",
  /** The support chat (docs/features/support-chat.md). Off: the dashboard has no Help button and nothing is sent; staff still read what was said. */
  "support_chat",
  /** Custom designs (docs/features/sites/custom-designs.md). Off: no new request can be sent; requests already sent go on, and can be paid. */
  "custom_designs",
  /** Onboarding a new account (docs/features/onboarding.md). Off: nobody is held to its steps, and accounts that had not finished open as usual; nothing is lost. */
  "onboarding",
  /** The workspace chat (docs/features/ai-and-chat.md). Off: no new replies (the kill switch); conversations stay readable. */
  "ai_chat",
  /** Rating and reporting outputs (docs/features/output-feedback.md). Off: no new feedback; what was given stays for staff. */
  "ai_feedback",
  /** Preparing a workspace (docs/features/workspace-brief.md). Off: the preparation screen and its routes are closed; briefs stay saved and are still used. */
  "workspace_brief",
  /** Adding and deleting a workspace's files (docs/features/files-and-storage.md). Off: no upload and no delete; files already stored are still listed and served. */
  "brand_assets",
  /** Making designs and 3D models (docs/features/ai-media.md). Off: none is started (the kill switch); one already running finishes, and files made stay. */
  "ai_media",
  /** Making videos (docs/features/videos.md), apart from pictures because a video costs far more. Off: none is started (the kill switch); one already running finishes, and videos made stay, play and go out in posts. */
  "ai_video",
  /** The team's roles and the work given to them (docs/features/team-roles.md). Off: the team's routes are closed (the kill switch). */
  "agents",
  /** Publishing posts to social channels (docs/features/social-publishing.md). Off: nothing is sent and connecting is closed (the kill switch); posts stay scheduled, connected accounts stay. */
  "social_publishing",
  /** Pauses every retention rule (docs/features/data-retention.md). On: the daily run deletes and clears nothing; dry runs still work. */
  "retention_paused",
] as const;

export type FlagKey = (typeof FLAG_KEYS)[number];

export const isFlagKey = (value: string): value is FlagKey => (FLAG_KEYS as readonly string[]).includes(value);

/**
 * The flags the customer apps read (`flags_get`), to hide or disable what is off before anyone
 * asks. Staff-only switches (`account_purge_paused`, `retention_paused`) are left out. The API still refuses on its own.
 */
export const CUSTOMER_FLAG_KEYS = ["customer_signup", "customer_invites", "account_recovery", "customer_subscriptions", "add_ons", "sites", "ai_chat", "ai_feedback", "workspace_brief", "brand_assets", "ai_media", "ai_video", "agents", "social_publishing", "store_payments", "site_pages", "own_domains", "store_messages", "support_chat", "custom_designs"] as const satisfies readonly FlagKey[];
export type CustomerFlagKey = (typeof CUSTOMER_FLAG_KEYS)[number];
