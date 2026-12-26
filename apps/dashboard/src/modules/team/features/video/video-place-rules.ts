/**
 * A video asked from the place it is for (videos.md, On the store): which ask a place is waiting
 * on, remembered in this browser's tab, and what that place says about it meanwhile. Pure, but
 * for the tab's storage it reads and writes.
 */
import type { TaskWork } from "../../shared/task.service";

/** What a place says while the video asked for it is not there yet. */
export type VideoPending = "making" | "review" | "failed";

/** Where the tab keeps the task a place asked for: per workspace and place. */
const ASK_KEY = "orvistra.video.ask";
export const askKey = (workspaceId: string, place: string) => `${ASK_KEY}:${workspaceId}:${place}`;

/**
 * A task that has ended for the place: approved (its video is in the files, to be chosen),
 * discarded or cancelled. The place forgets it.
 */
export const isOver = (status: TaskWork["status"]): boolean => status === "approved" || status === "cancelled";

/** What the place says for a task still open; null once it is over. Unknown yet (not read): it was asked for, so it is being made. */
export const pendingOf = (status: TaskWork["status"] | undefined): VideoPending | null =>
  status === undefined ? "making" : isOver(status) ? null : status === "in_review" ? "review" : status === "failed" ? "failed" : "making";

/** What this page alone remembers: the places named only for it, and every place when the tab's storage refuses (private mode, full). */
const held = new Map<string, string>();
const listeners = new Set<() => void>();

/** `inTab` false: the place lives only as long as this page (it has no name that outlasts it), so the tab's storage is not asked. */
export function readAsk(key: string, inTab = true): string | null {
  if (!inTab) return held.get(key) ?? null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return held.get(key) ?? null;
  }
}

export function writeAsk(key: string, taskId: string | null, inTab = true): void {
  const here = () => void (taskId ? held.set(key, taskId) : held.delete(key));
  if (!inTab) here();
  else
    try {
      if (taskId) window.sessionStorage.setItem(key, taskId);
      else window.sessionStorage.removeItem(key);
    } catch {
      // Storage refused: the page still remembers.
      here();
    }
  for (const listener of listeners) listener();
}

export function onAsksChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** For tests: nothing remembered. */
export function forgetAsks(): void {
  held.clear();
  try {
    window.sessionStorage.clear();
  } catch {
    // Nothing to clear.
  }
}
