/**
 * The chat list's groups by day, as chat apps show them: today, yesterday, the seven days before,
 * and earlier. Pure: the list is already newest first, and each group keeps that order.
 */
export const CHAT_GROUPS = ["today", "yesterday", "week", "earlier"] as const;
export type ChatGroup = (typeof CHAT_GROUPS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Which group a chat last changed in, by the person's own calendar days. */
export function groupOf(updatedAt: string, now: Date): ChatGroup {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const at = new Date(updatedAt).getTime();
  if (at >= startOfToday) return "today";
  if (at >= startOfToday - DAY_MS) return "yesterday";
  if (at >= startOfToday - 7 * DAY_MS) return "week";
  return "earlier";
}

/** The groups that have a chat, in order, each with its chats. */
export function groupChats<T extends { updatedAt: string }>(items: readonly T[], now: Date): { group: ChatGroup; items: T[] }[] {
  return CHAT_GROUPS.map((group) => ({ group, items: items.filter((item) => groupOf(item.updatedAt, now) === group) })).filter((entry) => entry.items.length > 0);
}
