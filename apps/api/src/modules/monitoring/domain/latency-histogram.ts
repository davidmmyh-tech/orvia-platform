/** Upper bounds of the latency buckets, in ms. Percentiles report a bucket's upper bound. */
export const LATENCY_BUCKETS_MS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000] as const;

/** A fixed-bucket latency histogram: one increment per call, cheap to merge over a window. */
export class LatencyHistogram {
  private readonly counts = new Array<number>(LATENCY_BUCKETS_MS.length + 1).fill(0);
  private total = 0;
  private maxMs = 0;

  record(ms: number): void {
    let index = LATENCY_BUCKETS_MS.findIndex((bound) => ms <= bound);
    if (index === -1) index = LATENCY_BUCKETS_MS.length;
    this.counts[index]! += 1;
    this.total += 1;
    if (ms > this.maxMs) this.maxMs = ms;
  }

  get count(): number {
    return this.total;
  }

  get max(): number {
    return this.maxMs;
  }

  /** The latency under which `fraction` (0–1) of the calls fell. 0 when nothing was recorded. */
  percentile(fraction: number): number {
    if (this.total === 0) return 0;
    const target = Math.ceil(this.total * fraction);
    let seen = 0;
    for (let i = 0; i < this.counts.length; i += 1) {
      seen += this.counts[i]!;
      if (seen >= target) return i < LATENCY_BUCKETS_MS.length ? LATENCY_BUCKETS_MS[i]! : this.maxMs;
    }
    return this.maxMs;
  }

  /** Adds another histogram's calls into this one. */
  merge(other: LatencyHistogram): void {
    for (let i = 0; i < this.counts.length; i += 1) this.counts[i]! += other.counts[i]!;
    this.total += other.total;
    if (other.maxMs > this.maxMs) this.maxMs = other.maxMs;
  }
}
