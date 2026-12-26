import { serveVideo } from "@/lib/pictures";
import { STORE_ID_HEADER } from "@/lib/storefront-api";

/**
 * A video in a preview (docs/features/sites/preview.md): the store is the one the proxy found for
 * the token, the video is asked of the API, which serves only one the store's settings or pages
 * name, and nothing is kept. A player's `Range` header is passed on, so it can seek.
 */
export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }): Promise<Response> {
  const { fileId } = await params;
  return serveVideo(request.headers.get(STORE_ID_HEADER), fileId, request.headers.get("range"), "no-store");
}

/** Read per request: the store is known only from the proxy. */
export const dynamic = "force-dynamic";
