import type { DesignRequestStatus } from "@/generated/prisma/enums";

/**
 * Rules of custom design requests (docs/features/sites/custom-designs.md). Pure: no database, no
 * clock of their own.
 */

/** The store's pages a merchant can say matter most. */
export const DESIGN_PAGES = ["home", "products", "product", "about", "contact", "cart"] as const;
export type DesignPage = (typeof DESIGN_PAGES)[number];

/** References of one round: at least one, at most 10. */
export const MIN_REFERENCES = 1;
export const MAX_REFERENCES = 10;
/** What the merchant likes about one reference. */
export const REFERENCE_NOTE_MAX = 500;
export const REFERENCE_URL_MAX = 2000;
/** The request's notes, and the one round of changes. */
export const NOTES_MAX = 2000;
export const CHANGES_MAX = 2000;
/** Staff's words: a price's reason (theirs alone), a decline's reason (shown as written). */
export const REASON_MIN = 3;
export const REASON_MAX = 500;
/** The highest price staff can set, in piastres: EGP 1,000,000. */
export const MAX_PRICE = 100_000_000;

/** Days an accepted request waits to be paid before it is cancelled. */
export const PAY_DAYS = 7;
/** Days a ready design waits for the merchant before it counts as delivered. */
export const DELIVER_DAYS = 14;
/** Days after a request ends before its reference pictures are deleted (decided 2026-12-23). */
export const PICTURE_KEEP_DAYS = 30;
/** A picture uploaded for a reference and never sent with a request goes after this. */
export const UNSENT_PICTURE_HOURS = 24;

const DAY_MS = 24 * 60 * 60 * 1000;
export const daysAfter = (from: Date, days: number): Date => new Date(from.getTime() + days * DAY_MS);

/** Where a request ends: nothing moves it after. */
export const ENDED: readonly DesignRequestStatus[] = ["delivered", "declined", "cancelled"];
/** A store has at most one request that has not ended. */
export const OPEN: readonly DesignRequestStatus[] = ["submitted", "in_review", "awaiting_payment", "in_progress", "ready", "changes_requested"];
export const isEnded = (status: DesignRequestStatus): boolean => ENDED.includes(status);

/** Staff can take a request into review, accept it or decline it while nobody has started it. */
export const REVIEWABLE: readonly DesignRequestStatus[] = ["submitted", "in_review"];
/** The merchant can cancel before work starts; paying starts it. */
export const CANCELLABLE: readonly DesignRequestStatus[] = ["submitted", "in_review", "awaiting_payment"];
/** Staff release a design (`ready`) from work, first or after the changes. */
export const RELEASABLE: readonly DesignRequestStatus[] = ["in_progress", "changes_requested"];

/**
 * Whether the merchant may ask for changes: once, while the design is ready the first time
 * (decided 2026-12-23: one round, and no more).
 */
export const mayAskChanges = (status: DesignRequestStatus, changesAt: Date | null): boolean => status === "ready" && changesAt === null;

/** What accepting moves a request to: work, when a free design pays for it; else payment. */
export const acceptedStatus = (free: boolean): DesignRequestStatus => (free ? "in_progress" : "awaiting_payment");

/**
 * Free designs the account has left: what staff gave (gifts not taken back), what a package
 * included (once per account), less those spent on requests that were not declined or cancelled.
 * Never below 0: a gift taken back after it was spent leaves nothing to give back.
 */
export const freeDesignsLeft = (given: number, fromPackage: number, spent: number): number => Math.max(0, given + fromPackage - spent);

/**
 * Due for the hourly job: an accepted request unpaid for PAY_DAYS is cancelled (unless a payment is
 * still being made), and a ready design not switched to for DELIVER_DAYS counts as delivered.
 */
export const timedOut = (status: DesignRequestStatus, since: Date, now: Date): "cancel" | "deliver" | null => {
  if (status === "awaiting_payment" && now >= daysAfter(since, PAY_DAYS)) return "cancel";
  if (status === "ready" && now >= daysAfter(since, DELIVER_DAYS)) return "deliver";
  return null;
};

/** How long a request may stay in one status before the admin shows it as stuck. */
export const STUCK_DAYS: Partial<Record<DesignRequestStatus, number>> = { submitted: 3, in_review: 3, in_progress: 21, changes_requested: 21 };
export const isStuck = (status: DesignRequestStatus, since: Date, now: Date): boolean => {
  const days = STUCK_DAYS[status];
  return days !== undefined && now >= daysAfter(since, days);
};

/** A reference's link: an http or https address, written as given. Null: none, or not an address. */
export function referenceUrl(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}
