/**
 * Slugs that were asked for and belong to no store, remembered for a short while in this process.
 * The wildcard makes every made-up subdomain a host: a flood of them must reach neither the API
 * nor the cache instance, where it would push out rate-limit windows. Bounded: when full, the
 * oldest entry goes. Losing the list costs one lookup per slug.
 */
export const UNKNOWN_HOSTS_MAX = 2000;
export const UNKNOWN_HOST_SECONDS = 60;

export class UnknownHosts {
  private readonly until = new Map<string, number>();

  constructor(
    private readonly max = UNKNOWN_HOSTS_MAX,
    private readonly seconds = UNKNOWN_HOST_SECONDS,
    private readonly now: () => number = Date.now,
  ) {}

  has(slug: string): boolean {
    const until = this.until.get(slug);
    if (until === undefined) return false;
    if (until > this.now()) return true;
    this.until.delete(slug);
    return false;
  }

  add(slug: string): void {
    // Again at the end, so the oldest entry is always the first.
    this.until.delete(slug);
    this.until.set(slug, this.now() + this.seconds * 1000);
    while (this.until.size > this.max) this.until.delete(this.until.keys().next().value as string);
  }

  /** No longer unknown: a store took the slug, or one was published on it. */
  delete(slug: string): void {
    this.until.delete(slug);
  }

  get size(): number {
    return this.until.size;
  }
}
