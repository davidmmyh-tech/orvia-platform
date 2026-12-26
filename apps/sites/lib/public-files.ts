import "server-only";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { isCopyAddress, rangeOf, typeOfCopy } from "./public-file-rules";

/** A copy's address has its version in it: what is there never changes, so it is kept for a year and never asked about again. */
const KEEP = "public, max-age=31536000, immutable";
const gone = (): Response => new Response(null, { status: 404, headers: { "cache-control": "no-store" } });

/**
 * One public copy of a store's picture or video, from the storage's public folder (docs/features/sites/pictures.md).
 * No call to the API: whatever is in that folder is public, and the store is the host's, so one
 * store's host reaches no other's. `dir` null: this server has no such folder, and no page names a copy.
 * `range`: the request's `Range` header as it was sent. A player seeking in a video asks for one
 * part of it: that part is read from the disk and sent as 206, and a part that is not in the file
 * is answered 416. The file is always a stream, never held whole.
 */
export async function servePublicCopy(dir: string | null, storeId: string | null, fileId: string, version: string, name: string, range?: string | null): Promise<Response> {
  if (!dir || !storeId || !isCopyAddress(storeId, fileId, version, name)) return gone();
  const path = join(dir, "stores", storeId, fileId, version, name);
  try {
    const file = await stat(path);
    if (!file.isFile()) return gone();
    const headers = { "content-type": typeOfCopy(name), "cache-control": KEEP, "x-content-type-options": "nosniff", "accept-ranges": "bytes" };
    const part = rangeOf(range, file.size);
    if (part === "unsatisfiable") return new Response(null, { status: 416, headers: { "content-range": `bytes */${String(file.size)}`, "accept-ranges": "bytes", "cache-control": "no-store" } });
    if (part)
      return new Response(Readable.toWeb(createReadStream(path, part)) as ReadableStream, {
        status: 206,
        headers: { ...headers, "content-length": String(part.end - part.start + 1), "content-range": `bytes ${String(part.start)}-${String(part.end)}/${String(file.size)}` },
      });
    return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { status: 200, headers: { ...headers, "content-length": String(file.size) } });
  } catch {
    // Removed since the page that named it was drawn (the picture was taken off the store).
    return gone();
  }
}
