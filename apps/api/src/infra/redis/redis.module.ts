import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { AppConfig } from "@/config/app-config";

/**
 * The Redis that never evicts (docs/architecture.md, Redis): sessions, sign-in limits, quotas, counters
 * and health checks share this connection. BullMQ opens its own on the same instance.
 */
export const REDIS = Symbol("REDIS");

/**
 * The cache Redis, which may drop any key: request rate-limit windows use this connection, and the
 * read cache opens its own on the same instance. Put a key here only if losing it at any moment is harmless.
 */
export const CACHE_REDIS = Symbol("CACHE_REDIS");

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
    {
      provide: CACHE_REDIS,
      inject: [AppConfig],
      // The same fail-fast settings: its callers go on without it rather than wait for it.
      useFactory: (config: AppConfig) =>
        new Redis(config.get("CACHE_REDIS_URL"), { lazyConnect: true, connectTimeout: 2_000, maxRetriesPerRequest: 1 }),
    },
  ],
  exports: [REDIS, CACHE_REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CACHE_REDIS) private readonly cacheRedis: Redis,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    for (const client of [this.redis, this.cacheRedis]) {
      if (client.status === "ready") await client.quit();
      else client.disconnect();
    }
  }
}
