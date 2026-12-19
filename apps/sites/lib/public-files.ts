import "server-only";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { isCopyAddress, typeOfCopy } from "./public-file-rules";

/** A copy's address has its version in it: what is there never changes, so it is kept for a year and never asked about again. */
const KEEP = "public, max-age=31536000, immutable";
const gone = (): Response => new Response(null, { status: 404, headers: { "cache-control": "no-store" } });

/**
 * One public copy of a store's picture, from the storage's public folder (docs/features/sites/pictures.md).
 * No call to the API: whatever is in that folder is public, and the store is the host's, so one
 * store's host reaches no other's. `dir` null: this server has no such folder, and no page names a copy.
 */
export async function servePublicCopy(dir: string | null, storeId: string | null, fileId: string, version: string, name: string): Promise<Response> {
  if (!dir || !storeId || !isCopyAddress(storeId, fileId, version, name)) return gone();
  const path = join(dir, "stores", storeId, fileId, version, name);
  try {
    const file = await stat(path);
    if (!file.isFile()) return gone();
    return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, {
      status: 200,
      headers: { "content-type": typeOfCopy(name), "content-length": String(file.size), "cache-control": KEEP, "x-content-type-options": "nosniff" },
    });
  } catch {
    // Removed since the page that named it was drawn (the picture was taken off the store).
    return gone();
  }
}
