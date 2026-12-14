import { createKeyv } from "@keyv/redis";
import { CACHE_MANAGER, CacheModule as NestCacheModule } from "@nestjs/cache-manager";
import { Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import type { Cache } from "cache-manager";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "@/config/app-config";
import { CacheOutage } from "./cache-outage";

/** A cache read or write gives up after this long when its Redis does not answer. */
const CACHE_CONNECT_MS = 2_000;

/**
 * Read cache on the cache Redis (docs/architecture.md, Redis). Inject with `@Inject(CACHE_MANAGER)`.
 * Keys are `<module>:<key>`, every entry has a TTL, and the database stays the
 * source of truth: losing the cache must never lose data.
 *
 * The cache is never required: when its Redis is down a read answers "not cached" and a write is
 * skipped, each within CACHE_CONNECT_MS, so the caller reads the database instead of waiting.
 */
@Module({
  imports: [
    NestCacheModule.registerAsync({
      isGlobal: true,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        const outage = new CacheOutage(logger);
        const store = createKeyv(config.get("CACHE_REDIS_URL"), {
          namespace: "cache",
          throwOnConnectError: false,
          throwOnErrors: false,
          connectionTimeout: CACHE_CONNECT_MS,
        });
        store.on("error", (err: unknown) => outage.report("read_cache", err));
        return { stores: [store], ttl: 60_000 };
      },
    }),
  ],
})
export class CacheModule implements OnApplicationShutdown {
  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

  async onApplicationShutdown(): Promise<void> {
    await this.cache.disconnect().catch(() => undefined);
  }
}
