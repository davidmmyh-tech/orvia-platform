import type { PinoLogger } from "nestjs-pino";

/** Log event names for the cache Redis (backend-logging skill). */
export const CacheEvent = {
  unavailable: "cache.unavailable",
} as const;

/** What went on without the cache Redis: cached reads, or request rate limits. */
export type CacheUse = "read_cache" | "rate_limit";

const WARN_EVERY_MS = 60_000;

/**
 * The cache Redis is not required (docs/architecture.md, Redis): when it fails, its callers go on
 * without it and say so here. One warning a minute for each use, however many requests hit the outage.
 */
export class CacheOutage {
  private readonly lastWarned = new Map<CacheUse, number>();

  constructor(private readonly logger: PinoLogger) {}

  report(use: CacheUse, err: unknown): void {
    const now = Date.now();
    if (now - (this.lastWarned.get(use) ?? 0) < WARN_EVERY_MS) return;
    this.lastWarned.set(use, now);
    this.logger.warn({ event: CacheEvent.unavailable, use, err }, "The cache Redis is unavailable; going on without it");
  }
}
