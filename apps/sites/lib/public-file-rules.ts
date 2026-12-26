/**
 * What may be asked of the storage's public folder (docs/features/sites/pictures.md). Each part of
 * a copy's address is checked against the only shapes the worker writes, so no address leaves the
 * folder or names anything else in it. Pure.
 */
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VERSION = /^[a-z0-9]{1,12}(?:-[0-9a-f]{6})?$/;
/** A video's copy: the file as it is. Its poster's copies are named like a picture's. */
export const VIDEO_COPY = "video.mp4";
const NAME = /^(?:\d{1,5}\.webp|icon-\d{1,4}\.png|share\.jpg|video\.mp4)$/;

export const isCopyAddress = (storeId: string, fileId: string, version: string, name: string): boolean => ID.test(storeId) && ID.test(fileId) && VERSION.test(version) && NAME.test(name);

export const typeOfCopy = (name: string): string => (name.endsWith(".webp") ? "image/webp" : name.endsWith(".png") ? "image/png" : name.endsWith(".mp4") ? "video/mp4" : "image/jpeg");

/** A part of a file, by its first and last byte, both counted from 0 and both included. */
export interface ByteRange {
  start: number;
  end: number;
}

/**
 * The part of a file a request's `Range` header asks for, in a file of `size` bytes, read as the
 * API reads it (`parseRange` in its file rules, so a video seeks the same from a public copy and
 * through the API): `bytes=a-b`, `bytes=a-` (to the end) or `bytes=-n` (the last n), the end cut to
 * the file's. Null: no header, or one that is not understood or asks for several parts, which is
 * answered with the whole file. `unsatisfiable`: it starts past the end, or asks for no byte.
 */
export function rangeOf(header: string | null | undefined, size: number): ByteRange | "unsatisfiable" | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec((header ?? "").trim());
  if (!match || (match[1] === "" && match[2] === "")) return null;
  const [first, last] = [match[1] === "" ? null : Number(match[1]), match[2] === "" ? null : Number(match[2])];
  if ((first !== null && !Number.isSafeInteger(first)) || (last !== null && !Number.isSafeInteger(last))) return null;
  if (first === null) {
    if (last === 0 || size === 0) return "unsatisfiable";
    return { start: Math.max(0, size - last!), end: size - 1 };
  }
  if (last !== null && last < first) return null;
  if (first >= size) return "unsatisfiable";
  return { start: first, end: last === null ? size - 1 : Math.min(last, size - 1) };
}
