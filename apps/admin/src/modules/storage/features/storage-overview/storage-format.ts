/** Turns the storage check's result into one line of text for the page. Pure. */
import type { StorageCheck } from "../../shared/storage.service";

/** What the last check found, in one line. Pure. */
export function checkResult(check: StorageCheck): string {
  if (check.finishedAt === null) return "Running now";
  if (check.errorCode) return `Stopped with ${check.errorCode}`;
  const parts = [`${check.blobs.toLocaleString("en")} blobs seen`];
  if (check.held) parts.push(`${check.orphans.toLocaleString("en")} with no row, none removed`);
  else if (check.orphans > 0) parts.push(`${check.orphansRemoved.toLocaleString("en")} of ${check.orphans.toLocaleString("en")} with no row removed`);
  else parts.push("none with no row");
  parts.push(check.missing > 0 ? `${check.missing.toLocaleString("en")} files with no blob` : "no file without its blob");
  if (check.tmpCleared > 0) parts.push(`${check.tmpCleared.toLocaleString("en")} unfinished writes cleared`);
  return parts.join("; ");
}
