import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "@/infra/clock/clock";
import { REDIS } from "@/infra/redis/redis.module";
import { RedisSessionStore } from "@/infra/sessions/redis-session-store";

/** Shoppers' sessions (`session:shopper:*`, docs/features/commerce/shopper-accounts.md): the staff rules, in their own keys. The owner is the shopper's account. */
@Injectable()
export class ShopperSessionStore extends RedisSessionStore {
  constructor(@Inject(REDIS) redis: Redis, clock: Clock) {
    super(redis, clock, "shopper");
  }
}
