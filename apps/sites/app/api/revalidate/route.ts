import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { hostTag, storeTag } from "@/lib/page-data";
import { readForget } from "@/lib/revalidate-rules";
import { settings } from "@/lib/settings";
import { forgetStores } from "@/lib/stores";

/** The API's header for the key both sides hold (apps/api/src/common/security/internal-key.ts). */
const KEY_HEADER = "x-orvistra-internal-key";

function sameKey(sent: string | null, expected: string): boolean {
  if (!sent) return false;
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Called by the API when a store is published, unpublished or changes its address
 * (docs/features/sites/publishing.md): what its slugs and its own hostname lead to is forgotten and its cached pages
 * are stale at once, so the next visit sees the change. The proxy lets this path through only on
 * a host that is no store's, and the key is checked here; the server in front refuses it from
 * outside. Nothing depends on the call arriving: every remembered answer ends by itself.
 */
export async function POST(request: Request): Promise<Response> {
  if (!sameKey(request.headers.get(KEY_HEADER), settings().internalKey)) return Response.json({ errorCode: "unauthorized" }, { status: 401 });
  const asked = readForget(await request.json().catch(() => null));
  if (!asked) return Response.json({ errorCode: "validation_failed" }, { status: 400 });
  // Gone at once, with no stale copy served meanwhile: a store taken down must not be shown again.
  revalidateTag(storeTag(asked.storeId), { expire: 0 });
  for (const slug of asked.slugs) revalidateTag(hostTag(slug), { expire: 0 });
  await forgetStores([...asked.slugs, ...asked.hosts]);
  return new Response(null, { status: 204 });
}
