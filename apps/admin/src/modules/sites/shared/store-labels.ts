import type { StoreReportReason, StoreState } from "./sites.service";

/** A store's state and a report's reason, as staff read them. A new value fails the type check until it has text. */
export const STATE_LABELS = { draft: "Draft", published: "Published", unavailable: "Unavailable", suspended: "Suspended" } as const satisfies Record<StoreState, string>;
export const STATE_TONE = { draft: "off", published: "ok", unavailable: "warn", suspended: "bad" } as const satisfies Record<StoreState, string>;

export const REASON_LABELS = {
  scam: "Scam or fraud",
  illegal_products: "Illegal or dangerous products",
  counterfeit: "Counterfeit, or copies a brand",
  offensive: "Offensive or harmful content",
  other: "Something else",
} as const satisfies Record<StoreReportReason, string>;
