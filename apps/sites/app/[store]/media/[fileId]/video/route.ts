import { serveVideo } from "@/lib/pictures";
import { resolveStore } from "@/lib/stores";

/**
 * A file's bytes never change (a new video is a new file), so a browser and the network in front
 * may keep what they read for a day; a video taken off the store is gone from here at once.
 */
const VIDEO_CACHE = "public, max-age=86400";

/**
 * A video on a store's page, through the API (docs/features/sites/pictures.md, "Videos"): what a
 * public store plays until its copy is made, and a store on a server with no public folder. The
 * store is the host's, from the segment only the proxy writes. A player's `Range` header is passed
 * on, so it can seek.
 */
export async function GET(request: Request, { params }: { params: Promise<{ store: string; fileId: string }> }): Promise<Response> {
  const { store: slug, fileId } = await params;
  const found = await resolveStore(slug);
  return serveVideo(found.kind === "store" ? found.id : null, fileId, request.headers.get("range"), VIDEO_CACHE);
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
