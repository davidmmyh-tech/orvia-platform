/**
 * The rules of the library picker (files-and-storage.md, Pictures in chat and the library): which
 * kinds are pictures, how many may be chosen, and why one cannot be. Pure.
 */
import type { WorkspaceFile } from "./files.service";

/** The kinds that are pictures. Mirrors the API's `PICTURE_KINDS` (file-rules.ts); the API checks again. */
export const PICTURE_KINDS = ["photo", "logo", "generated_design"] as const;
export type PictureKind = (typeof PICTURE_KINDS)[number];

/** Why a file cannot be chosen, or null when it can. The limit is not one of them: it is said once, for all. */
export type BlockedReason = "added";

export function blockedReason(
  file: Pick<WorkspaceFile, "id">,
  alreadyAdded: readonly string[],
): BlockedReason | null {
  return alreadyAdded.includes(file.id) ? "added" : null;
}

/** The choice after a click on `file`: taken out if it was in, added if there is room, else unchanged. */
export function toggled<T extends { id: string }>(chosen: readonly T[], file: T, max: number): T[] {
  if (chosen.some((one) => one.id === file.id)) return chosen.filter((one) => one.id !== file.id);
  return chosen.length < max ? [...chosen, file] : [...chosen];
}

/** `more` added to the choice, in order, up to `max`; those that did not fit are counted. */
export function withAdded<T extends { id: string }>(
  chosen: readonly T[],
  more: readonly T[],
  max: number,
): { chosen: T[]; leftOut: number } {
  const next = [...chosen];
  let leftOut = 0;
  for (const file of more) {
    if (next.some((one) => one.id === file.id)) continue;
    if (next.length < max) next.push(file);
    else leftOut += 1;
  }
  return { chosen: next, leftOut };
}
