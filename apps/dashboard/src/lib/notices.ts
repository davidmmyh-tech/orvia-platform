/** Shared by the toasts that tell work as it moves (plan-and-tasks.md, Notices): a title's cut, and taking away a review's toast once it is answered. */
import { toast } from "@orvistra/ui/ui/sonner";

/** The most of a piece of work's words a toast shows. */
export const NOTICE_TITLE_MAX = 80;

/** A person's words, cut to what a toast has room for. */
export const shortTitle = (words: string): string => (words.length > NOTICE_TITLE_MAX ? `${words.slice(0, NOTICE_TITLE_MAX).trimEnd()}…` : words);

/** The "ready for your review" toasts told so far: each toast's id with the drafts it is about. */
export type ReadyToasts = Map<string, readonly string[]>;

/**
 * Brings those toasts in line with what still waits for the person, wherever it was answered (on
 * another page, by a teammate): one whose drafts are all answered is taken away, and one with some
 * left, while it is still on screen, is told again under its own id with those alone.
 */
export function settleReadyToasts(told: ReadyToasts, waiting: ReadonlySet<string>, tellLeft: (toastId: string, left: readonly string[]) => void): void {
  for (const [toastId, drafts] of [...told]) {
    const left = drafts.filter((id) => waiting.has(id));
    if (left.length === drafts.length) continue;
    const shown = toast.getToasts().some((each) => each.id === toastId);
    if (left.length > 0 && shown) {
      told.set(toastId, left);
      tellLeft(toastId, left);
      continue;
    }
    told.delete(toastId);
    toast.dismiss(toastId);
  }
}
