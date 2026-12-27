import { useEffect, useState } from "react";
import type { Activity } from "./activity";

/** How long a line stays when another waits behind it: long enough to be read. */
const LINE_MS = 900;

/**
 * What the Team chat is doing, one line at a time. What it reads ends in milliseconds and often
 * several at once, so the lines wait in a queue and each is shown long enough to be read; the last
 * one stays. The reply itself waits for none of them.
 */
export function useActivity() {
  const [lines, setLines] = useState<Activity[]>([]);

  useEffect(() => {
    if (lines.length < 2) return;
    // "Thinking…" says nothing worth waiting for: it gives way at once.
    const timer = setTimeout(() => setLines(([, ...rest]) => rest), lines[0]!.step === "thinking" ? 0 : LINE_MS);
    return () => clearTimeout(timer);
  }, [lines]);

  return {
    /** The line shown now; null: none. */
    now: lines[0] ?? null,
    /** Shown at once, in place of everything. */
    start: (line: Activity) => setLines([line]),
    /** Shown after what is there. "Putting the answer together…" gives way to more reading. */
    then: (...next: Activity[]) => setLines((current) => [...current.filter((line) => line.step !== "answering"), ...next]),
    end: () => setLines([]),
  };
}
