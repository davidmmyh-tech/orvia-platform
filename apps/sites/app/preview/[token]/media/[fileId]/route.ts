import { servePicture } from "@/lib/pictures";
import { STORE_ID_HEADER } from "@/lib/storefront-api";

/** A picture in a preview (docs/features/sites/preview.md): the store is the one the proxy found for the token, and nothing is kept. */
export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }): Promise<Response> {
  return servePicture(request.headers.get(STORE_ID_HEADER), (await params).fileId, "no-store");
}

/** Read per request: the build has no settings and no API (a store is known only at its first visit). */
export const dynamic = "force-dynamic";
