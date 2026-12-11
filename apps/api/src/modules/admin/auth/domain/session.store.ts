import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "../../../../infra/clock/clock";
import { REDIS } from "../../../../infra/redis/redis.module";
import { RedisSessionStore } from "../../../../infra/sessions/redis-session-store";

export { SESSION_IDLE_MS, SESSION_MAX_MS } from "../../../../infra/sessions/redis-session-store";

/** Staff sessions (`session:staff:*`). Customers have their own store and cookie. */
@Injectable()
export class SessionStore extends RedisSessionStore {
  constructor(@Inject(REDIS) redis: Redis, clock: Clock) {
    super(redis, clock, "staff");
  }
}
