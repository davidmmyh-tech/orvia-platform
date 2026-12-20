import { robotsTxt, storeOrigin } from "@/lib/seo";
import { settings } from "@/lib/settings";

/** A store's robots.txt (docs/features/sites/seo.md). The same for every store but its sitemap's address. */
export async function GET(_request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const { storesDomain, indexable } = settings();
  return new Response(robotsTxt(storeOrigin((await params).store, storesDomain), indexable), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
