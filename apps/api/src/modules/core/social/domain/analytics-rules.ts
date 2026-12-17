import { SOCIAL_METRICS, type SocialDay, type SocialMetrics } from "@/infra/providers/social/social.port";

/**
 * The rules of social analytics that need no database and no clock of their own
 * (docs/features/social-analytics.md): how far back a channel's past is brought in, how often its
 * numbers are read, and what a day is.
 */

/** Where bringing in a channel's past stands (the schema's `SocialHistoryState`), in the order it moves through them. */
export const HISTORY_STATES = ["waiting", "importing", "ready", "failed"] as const;
export type HistoryState = (typeof HISTORY_STATES)[number];

/** How far back a channel's past is brought in when it is connected, and how many of its posts at most (the owner, 2026-12-16). */
export const HISTORY_DAYS = 90;
export const HISTORY_POSTS = 200;
/** Tries to bring a history in, and the wait between two. */
export const HISTORY_ATTEMPTS = 3;
export const HISTORY_RETRY_MINUTES = 60;
/** A fetch of past posts the provider has not finished after this is a try that failed. */
export const HISTORY_STUCK_MINUTES = 30;

/** A channel not heard from for this long is read anyway. */
export const READ_EVERY_MINUTES = 6 * 60;
/** After a read that failed, and after the provider's limit. */
export const READ_RETRY_MINUTES = 15;
/** The days before today a read still writes again: the channels correct them. Older days stay as they were. */
export const REWRITE_DAYS = 3;
/** Readings behind the Today view are at least this far apart, however often the provider says the numbers changed. */
export const READING_GAP_MINUTES = 30;
/** Posts of ours read by their own id in one read, when the provider's list did not hold them. */
export const OWN_POSTS_READ = 100;

/** An audience moves slowly: read once a week; a read that failed is tried the next day. */
export const AUDIENCE_EVERY_DAYS = 7;
export const AUDIENCE_RETRY_DAYS = 1;
/** A kind of account the channel gives no audience for is asked again this rarely, in case the account changed kind. */
export const AUDIENCE_NOT_GIVEN_DAYS = 30;

/** Tries to copy a post's picture before it is left without one. */
export const PICTURE_TRIES = 3;

export const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;

/** The day (UTC) an instant falls on. Days are UTC until a workspace has its own time zone (later-decisions.md). */
export const dayOf = (at: Date): SocialDay => at.toISOString().slice(0, 10);
/** A day as the database keeps it: its first instant, UTC. */
export const dateOf = (day: SocialDay): Date => new Date(`${day}T00:00:00.000Z`);
/** The day `days` before the one `at` falls on. */
export const daysBefore = (at: Date, days: number): SocialDay => dayOf(new Date(at.getTime() - days * DAY_MS));

/**
 * The first day a read asks for: the whole history the first time; afterwards the days still
 * being corrected, and any day missed since the last read, never further back than the history.
 */
export function readFrom(now: Date, lastReadAt: Date | null): SocialDay {
  const oldest = daysBefore(now, HISTORY_DAYS);
  if (!lastReadAt) return oldest;
  const since = daysBefore(lastReadAt, REWRITE_DAYS);
  const recent = daysBefore(now, REWRITE_DAYS);
  const from = since < recent ? since : recent;
  return from < oldest ? oldest : from;
}

/** Whether a day is still written again by a read. */
export const isRewritten = (day: SocialDay, now: Date): boolean => day >= daysBefore(now, REWRITE_DAYS);

/** Whether any number moved, a number that came or went included. */
export const metricsChanged = (before: SocialMetrics, after: SocialMetrics): boolean => SOCIAL_METRICS.some((metric) => before[metric] !== after[metric]);

/** The numbers alone, from a row that holds them among other things. */
export const metricsOf = (row: SocialMetrics): SocialMetrics => Object.fromEntries(SOCIAL_METRICS.map((metric) => [metric, row[metric]])) as SocialMetrics;
