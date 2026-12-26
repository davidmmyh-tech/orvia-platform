/**
 * Finding a product by the words a person used for it (docs/features/ai-and-chat.md, Reading): a
 * question seldom has a product's whole name ("tote bag" for "Real leather tote"), so each word is
 * looked for by itself and what has the most of them comes first. Pure: the search itself is handed in.
 */

/** The most words of a question that are looked for: each is a search. */
const WORDS_MAX = 5;

/** The words of a question worth looking for: two letters or more, each once, without the Arabic article and an English plural's "s", so each is a part of the name however it is written there. */
export function searchWords(question: string): string[] {
  const words = question
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((word) => (/^ال\p{L}{3,}$/u.test(word) ? word.slice(2) : /^[a-z]{3,}[^s]s$/.test(word) ? word.slice(0, -1) : word))
    .filter((word) => word.length >= 2);
  return [...new Set(words)].slice(0, WORDS_MAX);
}

/** What the words of a question find, those with the most of them first; among equals, the order they were found in. Only the best stay: one that shares a single word with a question of three is no answer beside one that shares two. */
export async function findByWords<T extends { id: string }>(question: string, search: (word: string) => Promise<readonly T[]>): Promise<T[]> {
  const hits = new Map<string, { item: T; count: number }>();
  for (const found of await Promise.all(searchWords(question).map(search))) for (const item of found) hits.set(item.id, { item, count: (hits.get(item.id)?.count ?? 0) + 1 });
  const most = Math.max(0, ...[...hits.values()].map((hit) => hit.count));
  return [...hits.values()].filter((hit) => hit.count === most).map((hit) => hit.item);
}
