/**
 * A store's live chat, as rules (docs/features/sites/messages.md): its bounds and limits, when the
 * shopper is asked how to reach them, and how chats are ordered for the merchant. Pure.
 */

export const CHAT_BOUNDS = { line: 1000 } as const;
/** New chats one shopper may start in one store, an hour. */
export const CHATS_PER_HOUR = 3;
/** Lines one shopper may send in one store, a minute. */
export const LINES_PER_MINUTE = 30;
/** With no answer this long, the shopper is asked for an email or a phone, and the chat is unanswered. */
export const ASK_CONTACT_AFTER_MINUTES = 5;
/** A shopper's browser finds its chat again within this long of its last line; later one starts anew. */
export const CHAT_RESUME_HOURS = 24;
/** A chat and its lines are deleted this long after their last change (decided 2026-12-22). */
export const CHAT_KEEP_DAYS = 90;
/** Lines a chat shows; older ones are not sent (a chat this long is rare). */
export const CHAT_LINES_SHOWN = 200;

const MINUTE = 60_000;

export interface ChatTimes {
  status: "open" | "closed";
  waitingSince: Date | null;
  email: string | null;
  phone: string | null;
}

/** Waiting for an answer for 5 minutes or more: listed first, and the shopper asked for a contact. */
export function unanswered(chat: ChatTimes, now: Date): boolean {
  return chat.status === "open" && chat.waitingSince !== null && now.getTime() - chat.waitingSince.getTime() >= ASK_CONTACT_AFTER_MINUTES * MINUTE;
}

/**
 * In how many seconds the shopper is to be asked how to reach them: 0 now, null when there is
 * nothing to ask (a contact left, nothing waiting, the chat closed). Relative, so the browser's
 * clock does not matter.
 */
export function askContactIn(chat: ChatTimes, now: Date): number | null {
  if (chat.status !== "open" || chat.waitingSince === null || chat.email || chat.phone) return null;
  const left = chat.waitingSince.getTime() + ASK_CONTACT_AFTER_MINUTES * MINUTE - now.getTime();
  return Math.max(0, Math.ceil(left / 1000));
}

/** Whether a shopper's browser still finds this chat: open, and spoken in within a day. */
export function resumable(chat: { status: "open" | "closed"; lastLineAt: Date }, now: Date): boolean {
  return chat.status === "open" && now.getTime() - chat.lastLineAt.getTime() < CHAT_RESUME_HOURS * 60 * MINUTE;
}

/** The merchant's list: open before closed, unanswered first (the longest wait first), then the latest line first. */
export function chatOrder<T extends ChatTimes & { lastLineAt: Date; id: string }>(chats: T[], now: Date): T[] {
  const rank = (chat: T) => (chat.status === "closed" ? 2 : unanswered(chat, now) ? 0 : 1);
  return [...chats].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    if (rank(a) === 0) return a.waitingSince!.getTime() - b.waitingSince!.getTime();
    return b.lastLineAt.getTime() - a.lastLineAt.getTime() || (a.id < b.id ? 1 : -1);
  });
}
