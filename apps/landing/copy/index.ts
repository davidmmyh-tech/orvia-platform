import type { Locale } from "@orvistra/content";
import { ar } from "./ar";
import { en } from "./en";
import type { LandingCopy } from "./types";

export type * from "./types";

const copies: Record<Locale, LandingCopy> = { en, ar };

/** The landing's words in a language. */
export function copyFor(locale: Locale): LandingCopy {
  return copies[locale];
}
