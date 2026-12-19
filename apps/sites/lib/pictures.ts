import "server-only";
import { callApi } from "./storefront-api";

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const gone = (status: 404 | 503): Response => new Response(null, { status, headers: { "cache-control": "no-store", ...(status === 503 ? { "retry-after": "30" } : {}) } });

/**
 * One picture of a store, from the API (docs/features/sites/templates.md): the API serves only a
 * picture the store's pages show, so asking by id reaches nothing else. This lasts until object
 * storage serves public pictures itself (plan 10, stage 10). `cacheControl` says who may keep it.
 */
export async function servePicture(storeId: string | null, fileId: string, cacheControl: string): Promise<Response> {
  if (!storeId || !FILE_ID.test(fileId)) return gone(404);
  let res: Response;
  try {
    res = await callApi(`/store/pictures/${fileId}`, { storeId });
  } catch {
    return gone(503);
  }
  if (res.status === 404) return gone(404);
  if (!res.ok) return gone(503);
  const headers = new Headers({ "cache-control": cacheControl, "x-content-type-options": "nosniff" });
  for (const name of ["content-type", "content-length"]) {
    const value = res.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(res.body, { status: 200, headers });
}
