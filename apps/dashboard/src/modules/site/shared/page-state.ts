import type { StorePageState } from "./pages.service";

/** A page's state in one tone: public, public with edits visitors do not see yet, or a draft. */
export const PAGE_STATE_TONE = {
  draft: "off",
  public: "ok",
  changed: "warn",
} as const satisfies Record<StorePageState, string>;
