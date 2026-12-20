import { servePicture } from "@/lib/pictures";
import { resolveStore } from "@/lib/stores";

/**
 * A file's bytes never change (a new picture is a new file), so a browser and the network in
 * front may keep one for a day; a picture taken off the store is gone from here at once.
 */
const PICTURE_CACHE = "public, max-age=86400";

/** A picture on a store's page (docs/features/sites/templates.md). The store is the host's, from the segment only the proxy writes. */
export async function GET(_request: Request, { params }: { params: Promise<{ store: string; fileId: string }> }): Promise<Response> {
  const { store: slug, fileId } = await params;
  const found = await resolveStore(slug);
  return servePicture(found.kind === "store" ? found.id : null, fileId, PICTURE_CACHE);
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
