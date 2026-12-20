import { servePublicCopy } from "@/lib/public-files";
import { settings } from "@/lib/settings";
import { resolveStore } from "@/lib/stores";

/**
 * A public copy of a picture on a store's page (docs/features/sites/pictures.md), from the
 * storage's public folder. The store is the host's, from the segment only the proxy writes, and
 * only a store that is public now has any.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ store: string; fileId: string; version: string; name: string }> }): Promise<Response> {
  const { store: slug, fileId, version, name } = await params;
  const found = await resolveStore(slug);
  return servePublicCopy(settings().publicFilesDir, found.kind === "store" ? found.id : null, fileId, version, name);
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
