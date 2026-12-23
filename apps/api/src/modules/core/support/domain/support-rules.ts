/**
 * The support chat's rules (docs/features/support-chat.md): its bounds, how long things wait, and
 * which conversations each of the staff inbox's lists holds. Pure: no database, no clock of its own.
 */
import type { SupportStatus } from "@/generated/prisma/enums";

/** A line is up to this many characters. */
export const SUPPORT_BOUNDS = { line: 2000, page: 300 } as const;
/** Lines a user may send in a minute. */
export const SUPPORT_LINES_PER_MINUTE = 30;
/** A conversation waiting on the merchant this long with no word from them is closed (`no_reply`). */
export const NO_REPLY_DAYS = 7;
/** A closed conversation and its lines are deleted this long after it closed (decided 2026-12-22). */
export const SUPPORT_KEEP_DAYS = 90;
/** At most one "support replied" email per conversation in this long. */
export const NOTICE_EVERY_MINUTES = 60;
/** The newest lines shown of a conversation. */
export const SUPPORT_LINES_SHOWN = 200;
/** A staff inbox list's page. */
export const SUPPORT_PAGE = 30;
/** Closed conversations a user still sees, newest first. */
export const EARLIER_SHOWN = 10;

/** The staff inbox's lists. */
export const SUPPORT_FILTERS = ["unassigned", "mine", "waiting_on_merchant", "closed"] as const;
export type SupportFilter = (typeof SUPPORT_FILTERS)[number];

const DAY = 24 * 60 * 60 * 1000;

/** The conversations a list holds, for the staff member asking. */
export function filterWhere(filter: SupportFilter, staffId: string): { status?: SupportStatus | { not: SupportStatus }; staffId?: string | null } {
  switch (filter) {
    case "unassigned":
      return { status: "waiting_on_staff", staffId: null };
    case "mine":
      return { status: { not: "closed" }, staffId };
    case "waiting_on_merchant":
      return { status: "waiting_on_merchant" };
    case "closed":
      return { status: "closed" };
  }
}

/** The time before which a conversation waiting on the merchant is closed for no reply. */
export const noReplyBefore = (now: Date): Date => new Date(now.getTime() - NO_REPLY_DAYS * DAY);

/** Whether the user may be emailed that staff replied: not within the last hour for this conversation. */
export function mayNotice(noticedAt: Date | null, now: Date): boolean {
  return noticedAt === null || now.getTime() - noticedAt.getTime() >= NOTICE_EVERY_MINUTES * 60_000;
}

/** The median of a list of numbers, or null for none. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** Where a dashboard page is: only its path, cut to the bound, so no query or fragment (a token) is kept. */
export function pageOf(page: string | undefined): string | null {
  if (!page) return null;
  const path = page.split(/[?#]/)[0]!.trim();
  return path.startsWith("/") ? path.slice(0, SUPPORT_BOUNDS.page) : null;
}
