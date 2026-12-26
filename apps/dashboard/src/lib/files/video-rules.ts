/**
 * How a video's length is written wherever one is listed (docs/features/videos.md): minutes and
 * seconds, as a player shows them. Pure. Null: the length is not known, and nothing is written.
 */
export function videoLength(durationMs: number | null | undefined): string | null {
  if (durationMs === null || durationMs === undefined || !Number.isFinite(durationMs) || durationMs < 0) return null;
  const seconds = Math.round(durationMs / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;
}
