/**
 * What may be uploaded, checked before any byte is sent: the types, the size of one file, how many at
 * once, and whether they fit in the storage left. Mirrors the API's file rules. Pure.
 */
import type { UploadKind } from "./files.service";

/**
 * What an upload must pass before it is sent (files-and-storage.md), so the reason shows at once.
 * Pure. The API checks the same again, from the bytes.
 */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ACCEPTED_TYPES: Record<UploadKind, string[]> = {
  logo: ["image/png", "image/webp"],
  photo: ["image/jpeg", "image/png", "image/webp"],
};

/** The most photos sent in one drop. */
export const MAX_PHOTOS_AT_ONCE = 10;

/**
 * Whether the files fit in the space the account has left (`null`: no limit). A new logo is
 * checked whole, though it gives its slot's old logo's space back: the API decides that.
 */
export function fitsInSpace(files: readonly { size: number }[], leftBytes: number | null): boolean {
  if (leftBytes === null) return true;
  return files.reduce((sum, file) => sum + file.size, 0) <= leftBytes;
}
