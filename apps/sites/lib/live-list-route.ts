import "server-only";
import { readList } from "./catalog-page";
import { liveQuery, readLiveRoute } from "./live-list-rules";

/**
 * One of a store's lists for its own page in the browser (docs/features/commerce/storefront-catalog.md,
 * "Lists in the browser"): the same reading as the page's (\`readList\`), from the same kept
 * answers, as JSON. Kept a short while by the browser; never by anything shared in front of it.
 */
export async function answerList(storeId: string | null, how: "kept" | "now", request: Request): Promise<Response> {
  const search = new URL(request.url).searchParams;
  const route = readLiveRoute(search);
  if (!storeId || !route) return Response.json({ kind: "missing" }, { status: 404, headers: { "cache-control": "no-store" } });
  const answer = await readList(storeId, how, route, liveQuery(route, search));
  return Response.json(answer, { status: answer.kind === "missing" ? 404 : 200, headers: { "cache-control": answer.kind === "missing" ? "no-store" : "private, max-age=30" } });
}
