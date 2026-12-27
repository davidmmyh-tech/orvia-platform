import { answerPick } from "@/lib/live-pick-route";
import { readStore } from "@/lib/page-data";

/** One product's choices, for a card's dialog in the browser (docs/features/commerce/storefront-catalog.md). */
export async function GET(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const store = await readStore((await params).store);
  return answerPick(store?.id ?? null, "kept", "", request);
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
