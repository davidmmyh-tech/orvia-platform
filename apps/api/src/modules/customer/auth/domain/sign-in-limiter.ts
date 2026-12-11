import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "../../../../infra/clock/clock";
import { REDIS } from "../../../../infra/redis/redis.module";

/** After this many failures for one email, each next attempt waits longer. */
export const FREE_FAILURES = 5;
export const FIRST_DELAY_MS = 1_000;
export const MAX_DELAY_MS = 15 * 60 * 1000;
/** Failures for one email from one IP before that IP is blocked for that email. */
export const PAIR_BLOCK_FAILURES = 10;
export const PAIR_BLOCK_MS = 15 * 60 * 1000;
/** Counters are forgotten a day after the last failure. */
const FORGET_MS = 24 * 60 * 60 * 1000;

type EmailState = { failures: number; nextAt: number };
type PairState = { failures: number; blockedUntil: number };

/** The wait after `failures` failures: none up to 5, then 1 s doubling, at most 15 minutes. */
export function delayAfter(failures: number): number {
  if (failures < FREE_FAILURES) return 0;
  return Math.min(FIRST_DELAY_MS * 2 ** (failures - FREE_FAILURES), MAX_DELAY_MS);
}

const hash = (value: string) => createHash("sha256").update(value).digest("base64url");

/**
 * Growing delay, not lockout (sign-up-and-sign-in.md, Rules). A stranger can slow sign-in for an
 * email but never lock its owner out for long. Keys hold hashes, never the email or IP.
 * Times come from the Clock; Redis expiry only cleans up.
 */
@Injectable()
export class SignInLimiter {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  private emailKey(email: string): string {
    return `signin:email:${hash(email)}`;
  }

  private pairKey(email: string, ip: string): string {
    return `signin:pair:${hash(`${email}|${ip}`)}`;
  }

  /** Milliseconds this attempt must still wait, and why; null when it may go ahead. A correct password waits too. */
  async check(email: string, ip: string): Promise<{ waitMs: number; reason: "delayed" | "blocked" } | null> {
    const now = this.clock.now().getTime();
    const pair = await this.read<PairState>(this.pairKey(email, ip));
    if (pair && pair.blockedUntil > now) return { waitMs: pair.blockedUntil - now, reason: "blocked" };
    const state = await this.read<EmailState>(this.emailKey(email));
    if (state && state.nextAt > now) return { waitMs: state.nextAt - now, reason: "delayed" };
    return null;
  }

  /** Counts a failure. `blockStarted` is true on the failure that blocks this IP, once per block. */
  async fail(email: string, ip: string): Promise<{ blockStarted: boolean }> {
    const now = this.clock.now().getTime();
    const state = (await this.read<EmailState>(this.emailKey(email))) ?? { failures: 0, nextAt: 0 };
    state.failures += 1;
    state.nextAt = now + delayAfter(state.failures);

    const pair = (await this.read<PairState>(this.pairKey(email, ip))) ?? { failures: 0, blockedUntil: 0 };
    pair.failures += 1;
    let blockStarted = false;
    if (pair.failures >= PAIR_BLOCK_FAILURES) {
      pair.failures = 0;
      pair.blockedUntil = now + PAIR_BLOCK_MS;
      blockStarted = true;
    }

    await this.redis
      .multi()
      .set(this.emailKey(email), JSON.stringify(state), "PX", FORGET_MS)
      .set(this.pairKey(email, ip), JSON.stringify(pair), "PX", FORGET_MS)
      .exec();
    return { blockStarted };
  }

  /** A correct password (or a reset) clears the email's delay and this IP's count. */
  async clear(email: string, ip?: string): Promise<void> {
    const keys = [this.emailKey(email), ...(ip ? [this.pairKey(email, ip)] : [])];
    await this.redis.del(...keys);
  }

  private async read<T>(key: string): Promise<T | null> {
    const raw = await this.redis.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }
}
