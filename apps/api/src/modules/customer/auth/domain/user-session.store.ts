import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "../../../../infra/clock/clock";
import { REDIS } from "../../../../infra/redis/redis.module";
import { RedisSessionStore } from "../../../../infra/sessions/redis-session-store";

/** Customer sessions (`session:user:*`): the staff rules, in their own keys. */
@Injectable()
export class UserSessionStore extends RedisSessionStore {
  constructor(@Inject(REDIS) redis: Redis, clock: Clock) {
    super(redis, clock, "user");
  }
}
