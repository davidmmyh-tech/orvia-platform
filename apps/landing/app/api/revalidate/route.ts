import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { CONTENT_TAG, refreshContent } from "@/lib/content";

const SECRET_HEADER = "x-revalidate-secret";

function sameSecret(sent: string | null, expected: string | undefined): boolean {
  if (!sent || !expected) return false;
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Called by the API's worker after a CMS publish or rollback (docs/features/landing-cms.md).
 * Marks the cached CMS content stale and reads it again at once. Until the read completes,
 * visits get the previous copy ("max"), so a slow or down API never breaks the landing.
 * The tunnel refuses this path from outside (deploy/tunnel); the worker reaches it on the internal network.
 */
export async function POST(request: Request): Promise<Response> {
  if (!sameSecret(request.headers.get(SECRET_HEADER), process.env.LANDING_REVALIDATE_SECRET)) {
    return Response.json({ errorCode: "unauthorized" }, { status: 401 });
  }
  revalidateTag(CONTENT_TAG, "max");
  try {
    await refreshContent();
  } catch {
    // The worker retries on this answer. Visits keep the previous copy, and refresh again themselves.
    return Response.json({ errorCode: "cms_unreachable" }, { status: 502 });
  }
  return new Response(null, { status: 204 });
}
