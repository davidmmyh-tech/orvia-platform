/**
 * The outbox's numbers and its one rule of time (docs/features/outbox.md). Pure: no database, no clock.
 */

/** How long a fresh row is left to the API, which sends it right after its commit, before the worker may. */
export const API_FIRST_MS = 10_000;
/** How long a row being sent is kept from anyone else; one whose sender died is picked up after it. */
export const SENDING_LEASE_MS = 60_000;
/** Failures before a row stops being tried and waits for staff. */
export const MAX_ATTEMPTS = 10;
/** Rows the worker sends in one round. */
export const BATCH = 50;
/** How often the worker looks. */
export const DRAIN_EVERY_MS = 5_000;
/** The longest wait between two tries. */
const MAX_WAIT_MS = 60 * 60_000;
const FIRST_WAIT_MS = 5_000;

/** The wait before the next try after `attempts` failures: 5 s, doubling, at most an hour. */
export const retryDelay = (attempts: number): number => Math.min(FIRST_WAIT_MS * 2 ** Math.max(attempts - 1, 0), MAX_WAIT_MS);

/** A failure as it is kept: a stable code, never a message with data in it. */
export function failureCode(error: unknown): string {
  if (error instanceof OutboxFailure) return error.code;
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return "timeout";
  return "error";
}

/** What a sender throws to say why it failed, as a stable code (`sites_status_503`). */
export class OutboxFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
