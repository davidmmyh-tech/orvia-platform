/** Shared by the toasts that tell work as it moves (plan-and-tasks.md, Notices). */

/** The most of a piece of work's words a toast shows. */
export const NOTICE_TITLE_MAX = 80;

/** A person's words, cut to what a toast has room for. */
export const shortTitle = (words: string): string => (words.length > NOTICE_TITLE_MAX ? `${words.slice(0, NOTICE_TITLE_MAX).trimEnd()}…` : words);
