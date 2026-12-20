import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "@/infra/clock/clock";
import { REDIS } from "@/infra/redis/redis.module";
import { ORDERS_PER_CONTACT_DAY } from "./checkout-rules";

const DAY_MS = 24 * 60 * 60 * 1000;
const hash = (value: string) => createHash("sha256").update(value).digest("base64url");

/**
 * How many orders one phone and one email have placed in one store today (docs/features/commerce/checkout.md).
 * A fake order costs the merchant a look and never stock, so this only keeps the look small.
 * The counts sit in the Redis that never evicts, under hashes: never a phone or an email. The day
 * is the clock's UTC day; Redis expiry only cleans up.
 */
@Injectable()
export class OrderLimits {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  private keys(storeId: string, phone: string, email: string): string[] {
    const day = Math.floor(this.clock.now().getTime() / DAY_MS);
    return [`orders:phone:${hash(`${storeId}|${phone}`)}:${String(day)}`, `orders:email:${hash(`${storeId}|${email}`)}:${String(day)}`];
  }

  /** Whether this phone or this email has reached the day's orders in this store. */
  async reached(storeId: string, phone: string, email: string): Promise<boolean> {
    const counts = await this.redis.mget(this.keys(storeId, phone, email));
    return counts.some((count) => Number(count ?? 0) >= ORDERS_PER_CONTACT_DAY);
  }

  /** Counts a placed order for both. */
  async count(storeId: string, phone: string, email: string): Promise<void> {
    const multi = this.redis.multi();
    for (const key of this.keys(storeId, phone, email)) multi.incr(key).pexpire(key, 2 * DAY_MS);
    await multi.exec();
  }
}
