import type { ThrottlerStorage } from "@nestjs/throttler";
import type { ThrottlerStorageRecord } from "@nestjs/throttler/dist/throttler-storage-record.interface";
import type { Redis } from "ioredis";
import type { CacheOutage } from "@/infra/cache/cache-outage";

/**
 * Counts hits in one atomic step: increment, start the window on the first hit,
 * and start a block once the limit is passed. Returns milliseconds.
 */
const INCREMENT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
local blocked = redis.call('PTTL', KEYS[2])
if blocked <= 0 and hits > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  blocked = tonumber(ARGV[3])
end
return { hits, ttl, blocked }
`;

/**
 * Rate-limit counters in the cache Redis, so limits hold across API copies (SETUP.md step 0.8).
 * A window is harmless to lose, and so is that Redis: when it does not answer, the request is let
 * through and the outage reported. Sign-in limits are not kept here (docs/architecture.md, Redis).
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(
    private readonly redis: Redis,
    private readonly outage: CacheOutage,
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const base = `throttle:${throttlerName}:${key}`;
    let counted: [number, number, number];
    try {
      counted = (await this.redis.eval(INCREMENT, 2, base, `${base}:block`, ttl, limit, blockDuration)) as [number, number, number];
    } catch (err) {
      this.outage.report("rate_limit", err);
      return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 };
    }
    const [hits, ttlMs, blockMs] = counted;

    return {
      totalHits: hits,
      // The throttler works in seconds, like its in-memory storage.
      timeToExpire: Math.max(0, Math.ceil(ttlMs / 1000)),
      isBlocked: blockMs > 0,
      timeToBlockExpire: Math.max(0, Math.ceil(blockMs / 1000)),
    };
  }
}
