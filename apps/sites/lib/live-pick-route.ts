import "server-only";
import { readPick } from "./catalog-page";

/**
 * One product's choices for a card's dialog (docs/features/commerce/storefront-catalog.md, "Added
 * from a card"), as JSON. Kept a short while by the browser; never by anything shared in front of it.
 */
export async function answerPick(storeId: string | null, how: "kept" | "now", base: string, request: Request): Promise<Response> {
  const pick = storeId ? await readPick(storeId, how, base, new URL(request.url).searchParams) : null;
  if (!pick) return Response.json({ kind: "missing" }, { status: 404, headers: { "cache-control": "no-store" } });
  return Response.json(pick, { headers: { "cache-control": "private, max-age=30" } });
}
