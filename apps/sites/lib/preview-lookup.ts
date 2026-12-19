import type { StoreLanguages } from "./store-lookup";
import type { UnknownHosts } from "./unknown-hosts";

/**
 * Which store a preview token leads to (docs/features/sites/preview.md). Asked on every preview
 * request and never remembered, so a reset link stops at once. Tokens no store has are kept in
 * this process for a short while, like unknown hosts: guessing must not reach the API each time.
 * Pure but for what it is given.
 */
export type PreviewLookup = ({ kind: "store"; id: string } & StoreLanguages) | { kind: "unknown" } | { kind: "limited" } | { kind: "down" };

/** The API's answer: the store and its languages, null when no store has the token, "limited" when this visitor asked too often. Throws when the API cannot be reached or answers anything else. */
export type FindPreview = (token: string) => Promise<({ id: string } & StoreLanguages) | null | "limited">;

export async function lookupPreview(token: string, { find, unknown }: { find: FindPreview; unknown: UnknownHosts }): Promise<PreviewLookup> {
  if (unknown.has(token)) return { kind: "unknown" };
  let found: Awaited<ReturnType<FindPreview>>;
  try {
    found = await find(token);
  } catch {
    return { kind: "down" };
  }
  if (found === "limited") return { kind: "limited" };
  if (found === null) {
    unknown.add(token);
    return { kind: "unknown" };
  }
  return { kind: "store", ...found };
}
