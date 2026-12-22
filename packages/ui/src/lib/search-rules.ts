/** How the command search matches what is typed (command-search.tsx). Pure. */

/**
 * Text as it is compared: lower case, Arabic letters that are written several ways made one
 * (أ إ آ ٱ → ا, ة → ه, ى → ي), Arabic diacritics and tatweel removed, spaces collapsed. So
 * "اوردر" finds "أوردر" and "Orders" finds "orders".
 */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The score of one entry for what is typed (cmdk's `filter`): 0 hides it. Every word typed must be
 * in its label or one of its keywords; a label that starts with what was typed comes first.
 */
export function searchScore(value: string, search: string, keywords: readonly string[] = []): number {
  const words = normalise(search).split(" ").filter(Boolean);
  if (words.length === 0) return 1;
  const haystack = normalise([value, ...keywords].join(" "));
  if (!words.every((word) => haystack.includes(word))) return 0;
  const label = normalise(keywords[0] ?? value);
  if (label.startsWith(words.join(" "))) return 1;
  if (label.split(" ").some((part) => part.startsWith(words[0]!))) return 0.8;
  return 0.5;
}

/** The ids of recent entries, newest first, without one chosen again, at most `max`. */
export function withRecent(recent: readonly string[], id: string, max = 5): string[] {
  return [id, ...recent.filter((each) => each !== id)].slice(0, max);
}
