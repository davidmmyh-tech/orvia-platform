import { robotsTxt, storeOrigin } from "@/lib/seo";
import { settings } from "@/lib/settings";
import { resolveStore } from "@/lib/stores";

/** A store's robots.txt (docs/features/sites/seo.md). The same for every store but its sitemap's address. */
export async function GET(_request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const { storesDomain, indexable } = settings();
  const found = await resolveStore((await params).store);
  if (found.kind !== "store") return new Response(null, { status: 404 });
  return new Response(robotsTxt(storeOrigin(found, storesDomain), indexable), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
