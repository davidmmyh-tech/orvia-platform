import { LatencyHistogram } from "./latency-histogram";

/** One bucket per sample tick: 12 buckets of 5 s cover the last minute. */
export const WINDOW_BUCKETS = 12;
/** Per-route stats stop growing at this many routes; the rest share one bucket. */
export const MAX_ROUTES = 200;
export const UNMATCHED_ROUTE = "(unmatched)";
export const OTHER_ROUTE = "(other routes)";

export type RequestOutcome = { method: string; route: string; status: number; ms: number };

export type RequestTotals = {
  requestsPerMinute: number;
  errors4xx: number;
  errors5xx: number;
  errorRatePercent: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  inFlight: number;
};

export type RouteStat = {
  method: string;
  route: string;
  count: number;
  errors5xx: number;
  p95Ms: number;
  maxMs: number;
};

type Counts = { count: number; errors4xx: number; errors5xx: number; latency: LatencyHistogram };

const emptyCounts = (): Counts => ({ count: 0, errors4xx: 0, errors5xx: 0, latency: new LatencyHistogram() });

function add(stat: Counts, status: number, ms: number): void {
  stat.count += 1;
  if (status >= 500) stat.errors5xx += 1;
  else if (status >= 400) stat.errors4xx += 1;
  stat.latency.record(ms);
}

/**
 * HTTP request stats of this process. Two views: the last minute (a sliding window, all routes
 * together, for the live rates) and per route since the process started.
 */
export class RequestStats {
  private window: Counts[] = Array.from({ length: WINDOW_BUCKETS }, emptyCounts);
  private inFlightCount = 0;
  private readonly routes = new Map<string, { method: string; route: string; counts: Counts }>();

  requestStarted(): void {
    this.inFlightCount += 1;
  }

  requestFinished({ method, route, status, ms }: RequestOutcome): void {
    this.inFlightCount = Math.max(0, this.inFlightCount - 1);
    add(this.window[this.window.length - 1]!, status, ms);

    const key = `${method} ${route}`;
    let entry = this.routes.get(key);
    if (!entry) {
      if (this.routes.size >= MAX_ROUTES) {
        const overflowKey = `* ${OTHER_ROUTE}`;
        entry = this.routes.get(overflowKey) ?? { method: "*", route: OTHER_ROUTE, counts: emptyCounts() };
        this.routes.set(overflowKey, entry);
      } else {
        entry = { method, route, counts: emptyCounts() };
        this.routes.set(key, entry);
      }
    }
    add(entry.counts, status, ms);
  }

  /** Called once per sample tick: the oldest bucket is dropped and a fresh one starts. */
  rotateWindow(): void {
    this.window = [...this.window.slice(1), emptyCounts()];
  }

  totals(): RequestTotals {
    const merged = new LatencyHistogram();
    let count = 0;
    let errors4xx = 0;
    let errors5xx = 0;
    for (const bucket of this.window) {
      count += bucket.count;
      errors4xx += bucket.errors4xx;
      errors5xx += bucket.errors5xx;
      merged.merge(bucket.latency);
    }
    return {
      requestsPerMinute: count,
      errors4xx,
      errors5xx,
      errorRatePercent: count === 0 ? 0 : round1((errors5xx / count) * 100),
      p50Ms: merged.percentile(0.5),
      p95Ms: merged.percentile(0.95),
      p99Ms: merged.percentile(0.99),
      inFlight: this.inFlightCount,
    };
  }

  /** Routes with the slowest p95 first, then the busiest. */
  topRoutes(limit: number): RouteStat[] {
    return [...this.routes.values()]
      .map(({ method, route, counts }) => ({
        method,
        route,
        count: counts.count,
        errors5xx: counts.errors5xx,
        p95Ms: counts.latency.percentile(0.95),
        maxMs: counts.latency.max,
      }))
      .sort((a, b) => b.p95Ms - a.p95Ms || b.count - a.count)
      .slice(0, limit);
  }
}

const round1 = (value: number) => Math.round(value * 10) / 10;
