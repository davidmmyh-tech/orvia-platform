/**
 * What the chat may suggest without being asked (docs/features/ai-and-chat.md, Suggestions): the
 * shape of one, whatever module says it, and which are shown. Facts of the business only, no
 * model. Pure: no database and no clock.
 */

/** In the order they matter: a discount about to end, one about to start, a product nobody was told of, a week with no post. */
export const SUGGESTION_KINDS = ["discount_ending", "discount_starting", "new_product", "quiet_week"] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

/** The most that are suggested at once. */
export const SUGGESTIONS_MAX = 3;
/** How far ahead a discount's start or end, and an empty calendar, are looked for. */
export const SUGGEST_AHEAD_DAYS = 7;
/** How long a product counts as new after it is published. */
export const NEW_PRODUCT_DAYS = 14;

export interface Suggestion {
  kind: SuggestionKind;
  /** What it is about: with its kind, what a person puts aside. */
  ref: string;
  /** What it is about, in the business's own words; a discount's code when it has one. Empty when it is about no one thing. */
  name: { en: string; ar: string };
  /** When the discount starts or ends. */
  at: Date | null;
}

/** One of a kind, the first its module gave, in the order of the kinds. */
export function suggested(found: readonly Suggestion[]): Suggestion[] {
  return SUGGESTION_KINDS.flatMap((kind) => found.find((each) => each.kind === kind) ?? []).slice(0, SUGGESTIONS_MAX);
}

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();
/** Whether any of these texts names it, in either language. */
export function isNamed(names: ReadonlyArray<string | null | undefined>, texts: readonly string[]): boolean {
  const wanted = names.map((name) => plain(name ?? "")).filter((name) => name !== "");
  return texts.some((text) => wanted.some((name) => plain(text).includes(name)));
}

/** The Monday of the week `now` is in: a quiet week put aside comes back only with the next one. */
export function weekOf(now: Date): string {
  const day = new Date(now);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
