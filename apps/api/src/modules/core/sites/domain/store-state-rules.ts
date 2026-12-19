/**
 * A store's state and whether it may be published (docs/features/sites/store.md): computed from
 * the store's own fields and what `Entitlements.website` answers about its workspace, in this one
 * place. Nothing stores a state. Pure: no database, no clock.
 */
export const STORE_STATES = ["draft", "published", "unavailable", "suspended"] as const;
export type StoreState = (typeof STORE_STATES)[number];

/** Why a store cannot be published now, as a key the dashboard turns into what to do next. */
export const PUBLISH_REFUSALS = ["store_suspended", "store_not_set_up", "publishing_closed", "workspace_locked", "publish_needs_plan", "plan_required", "website_not_paid", "policies_missing"] as const;
export type PublishRefusal = (typeof PUBLISH_REFUSALS)[number];

export interface StoreFacts {
  setUp: boolean;
  published: boolean;
  suspended: boolean;
  /** Each of the four policies is written in the store's default language (sites/templates.md). */
  policiesWritten: boolean;
}

/** What the plan says about the store's workspace (`Entitlements.website`). */
export interface WebsiteFacts {
  source: "subscription" | "trial" | "none";
  locked: boolean;
  /** The workspace has its website: switched on within what the plan covers or a slot pays for, or given by staff. */
  has: boolean;
}

/**
 * What a visitor would meet: nothing public for a draft, the store when published, and the
 * "unavailable" page when the workspace is locked or lost its website (having both again shows
 * the store at once, with no grace) or when staff switched every store off (`open`: the
 * `storefront` flag). A suspended store is its own state.
 */
export function storeState(store: Omit<StoreFacts, "policiesWritten">, website: WebsiteFacts, open: boolean): StoreState {
  if (store.suspended) return "suspended";
  if (!store.published) return "draft";
  return open && website.has && !website.locked ? "published" : "unavailable";
}

/** The first thing that stands between this store and being public, or null when nothing does. */
export function publishRefusal(store: StoreFacts, website: WebsiteFacts, open: boolean): PublishRefusal | null {
  if (store.suspended) return "store_suspended";
  if (!store.setUp) return "store_not_set_up";
  // Staff have not opened publishing (or closed every store): nothing the merchant can do lifts it.
  if (!open) return "publishing_closed";
  if (website.locked) return "workspace_locked";
  // A trial builds and previews; publishing is the paid switch.
  if (website.source === "trial") return "publish_needs_plan";
  if (website.source === "none") return "plan_required";
  if (!website.has) return "website_not_paid";
  // The last thing asked for, and the one only the merchant can write: a published store states its policies.
  return store.policiesWritten ? null : "policies_missing";
}
