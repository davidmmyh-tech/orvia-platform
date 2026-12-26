import type { Lines } from "./billing.service";

/** Whether extra monthly credits have anything to show: some paid now or next, or on sale. Pure. */
export function hasCredits(
  lines: Lines,
): lines is Lines & { credits: NonNullable<Lines["credits"]> } {
  const { credits, open } = lines;
  if (!credits) return false;
  return credits.now.blocks > 0 || credits.next > 0 || (open && credits.offer !== null);
}
