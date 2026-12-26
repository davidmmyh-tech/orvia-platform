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

/**
 * One video of a store, from the API (docs/features/sites/pictures.md, "Videos"): what a draft, a
 * preview and a public store whose copy is not made yet play. The API serves only a video the
 * store's pages show. The request's `Range` header is passed on as it was sent and the answer comes
 * back as the API gave it (the whole video, the part asked for as 206, or 416), as a stream from
 * the API to the visitor: this app never holds a video.
 */
export async function serveVideo(storeId: string | null, fileId: string, range: string | null, cacheControl: string): Promise<Response> {
  if (!storeId || !FILE_ID.test(fileId)) return gone(404);
  let res: Response;
  try {
    res = await callApi(`/store/videos/${fileId}`, { storeId, range, stream: true });
  } catch {
    return gone(503);
  }
  if (res.status === 404) return gone(404);
  const headers = new Headers({ "x-content-type-options": "nosniff", "accept-ranges": "bytes" });
  if (res.status === 416) {
    await res.body?.cancel();
    const size = res.headers.get("content-range");
    if (size) headers.set("content-range", size);
    headers.set("cache-control", "no-store");
    return new Response(null, { status: 416, headers });
  }
  if (res.status !== 200 && res.status !== 206) {
    await res.body?.cancel();
    return gone(503);
  }
  headers.set("cache-control", cacheControl);
  for (const name of ["content-type", "content-length", "content-range"]) {
    const value = res.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(res.body, { status: res.status, headers });
}
