import { answerList } from "@/lib/live-list-route";
import { readStore } from "@/lib/page-data";

/** One of the store's lists, for its own page in the browser (docs/features/commerce/storefront-catalog.md). */
export async function GET(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const store = await readStore((await params).store);
  return answerList(store?.id ?? null, "kept", request);
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
