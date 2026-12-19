import { looksLikeSlug } from "./host-rules";

/**
 * What the API may ask this app to forget (docs/features/sites/publishing.md): one store's cached
 * pages, and what a few slugs lead to. Pure: reads the body and says what is in it, or null.
 */
export const REVALIDATE_SLUGS_MAX = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Forget {
  storeId: string;
  slugs: string[];
}

export function readForget(body: unknown): Forget | null {
  if (typeof body !== "object" || body === null) return null;
  const { storeId, slugs } = body as Record<string, unknown>;
  if (typeof storeId !== "string" || !UUID.test(storeId)) return null;
  if (!Array.isArray(slugs) || slugs.length > REVALIDATE_SLUGS_MAX) return null;
  if (!slugs.every((slug): slug is string => typeof slug === "string" && looksLikeSlug(slug))) return null;
  return { storeId: storeId.toLowerCase(), slugs: [...new Set(slugs)] };
}
