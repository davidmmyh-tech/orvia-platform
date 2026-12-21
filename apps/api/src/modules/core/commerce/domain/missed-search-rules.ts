/** Which searched words are counted when a store's search finds nothing (docs/features/commerce/sales.md, Searches that found nothing). Pure. */
import { searchWords } from "./store-catalog-rules";

/** Words are shown to the merchant from this many searches in the period: one person's odd search says nothing of the store, and may say something of them. */
export const MISSED_SEARCH_MIN = 3;
/** How many the sales page shows, the most searched first. */
export const MISSED_SEARCHES_SHOWN = 10;
/** Different words counted for a store in one day; more than that is not shoppers. */
export const MISSED_WORDS_A_DAY = 300;
/** The same visitor's same words count once in this long: a page read again is not another search. */
export const SAME_SEARCH_SECONDS = 3600;
export const MISSED_SEARCH_KEEP_DAYS = 90;

/** What a person looks for in a store is short. A longer line is more likely about them than about a product. */
const LONGEST = 40;
const MOST_WORDS = 4;
/** This many digits, however they are spaced or written, may be a phone, a card or an id number. */
const MOST_DIGITS = 4;

/** What was typed, as it is counted: one spelling for the same words. Null: not counted, as it is too short, too long or may name a person. */
export function countedWords(typed: string): string | null {
  const words = searchWords(typed.normalize("NFKC").toLowerCase());
  if (words === null || words.length > LONGEST || words.split(" ").length > MOST_WORDS) return null;
  if ((words.match(/\p{Nd}/gu) ?? []).length > MOST_DIGITS) return null;
  // An email, an address of a page, or something no product is called.
  if (/[@\\<>{}]|:\/\/|www\.|\p{Cc}/u.test(words) || !/\p{L}/u.test(words)) return null;
  return words;
}
