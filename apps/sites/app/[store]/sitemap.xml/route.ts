import { readCatalogAddresses, readSite } from "@/lib/page-data";
import { sitemapXml, storeOrigin } from "@/lib/seo";
import { settings } from "@/lib/settings";
import { resolveStore } from "@/lib/stores";

/** How long a crawler, and the network in front, may keep a store's sitemap. */
const SITEMAP_CACHE = "public, max-age=3600";

/**
 * A store's sitemap (docs/features/sites/seo.md): every page, category and product once per language. Built from the
 * site as it is kept for the store's pages, so a save that clears them clears this too. The store
 * is the host's, from the segment only the proxy writes.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const { store: slug } = await params;
  const found = await resolveStore(slug);
  if (found.kind !== "store") return new Response(null, { status: 404 });
  const site = await readSite(found.id, "kept");
  return new Response(sitemapXml(site, storeOrigin(found, settings().storesDomain), await readCatalogAddresses(found.id)), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": SITEMAP_CACHE } });
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
