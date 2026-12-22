import { readSite } from "@/lib/page-data";
import { serveDemoPicture } from "@/lib/demo/demo-pictures";
import { STORE_ID_HEADER } from "@/lib/storefront-api";

/**
 * A sample picture in a preview (docs/features/sites/editor.md, "Every page"): a store with no
 * products shows its template's sample ones, and the sample cart always does. Only the store's
 * template's own sample files are served here; a store's own pictures have no copies in a preview.
 */
export async function GET(request: Request, { params }: { params: Promise<{ fileId: string; version: string; name: string }> }): Promise<Response> {
  const storeId = request.headers.get(STORE_ID_HEADER);
  if (!storeId) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  const { fileId, version, name } = await params;
  return serveDemoPicture((await readSite(storeId, "now")).template, [fileId, version, name]);
}

/** Read per request: the store is known only from the proxy. */
export const dynamic = "force-dynamic";
