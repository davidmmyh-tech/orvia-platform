import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { AppConfig } from "../../config/app-config";

/** Shared Redis connection for sessions, rate limits and health checks. BullMQ and the cache open their own. */
export const REDIS = Symbol("REDIS");

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [AppConfig],
      // lazyConnect: no connection until the first command, so scripts like openapi:generate need no Redis.
      // Fail fast when Redis is down: a command errors after one retry instead of hanging the request.
      useFactory: (config: AppConfig) =>
        new Redis(config.get("REDIS_URL"), { lazyConnect: true, connectTimeout: 2_000, maxRetriesPerRequest: 1 }),
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.status === "ready") await this.redis.quit();
    else this.redis.disconnect();
  }
}
