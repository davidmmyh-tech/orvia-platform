import type { ConnectedDomain, StoreReportReason, StoreState } from "./sites.service";

/** A store's state and a report's reason, as staff read them. A new value fails the type check until it has text. */
export const STATE_LABELS = { draft: "Draft", published: "Published", unavailable: "Unavailable", suspended: "Suspended" } as const satisfies Record<StoreState, string>;
export const STATE_TONE = { draft: "off", published: "ok", unavailable: "warn", suspended: "bad" } as const satisfies Record<StoreState, string>;

/** Where a store's own domain stands, and what is in the way (sites/own-domains.md). */
export const DOMAIN_LABELS = { unproved: "Not proved", connecting: "Connecting", live: "Live", stopped: "Stopped" } as const satisfies Record<ConnectedDomain["status"], string>;
export const DOMAIN_TONE = { unproved: "warn", connecting: "info", live: "ok", stopped: "bad" } as const satisfies Record<ConnectedDomain["status"], string>;
export const DOMAIN_PROBLEMS = {
  proof_missing: "The TXT record was not found.",
  taken: "Another store proved this domain. If that store should not have it, take it away there.",
  not_pointing: "The CNAME record was not found, so visitors do not arrive.",
  securing: "Visitors arrive. The certificate is being issued.",
  refused: "The routing service refuses this name.",
} as const satisfies Record<NonNullable<ConnectedDomain["problem"]>, string>;

export const REASON_LABELS = {
  scam: "Scam or fraud",
  illegal_products: "Illegal or dangerous products",
  counterfeit: "Counterfeit, or copies a brand",
  offensive: "Offensive or harmful content",
  other: "Something else",
} as const satisfies Record<StoreReportReason, string>;
