import { createKeyv } from "@keyv/redis";
import { CACHE_MANAGER, CacheModule as NestCacheModule } from "@nestjs/cache-manager";
import { Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import type { Cache } from "cache-manager";
import { AppConfig } from "../../config/app-config";

/**
 * Read cache on Redis (SETUP.md step 0.7). Inject with `@Inject(CACHE_MANAGER)`.
 * Keys are `<module>:<key>`, every entry has a TTL, and the database stays the
 * source of truth: losing the cache must never lose data.
 */
@Module({
  imports: [
    NestCacheModule.registerAsync({
      isGlobal: true,
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        stores: [createKeyv(config.get("REDIS_URL"), { namespace: "cache" })],
        ttl: 60_000,
      }),
    }),
  ],
})
export class CacheModule implements OnApplicationShutdown {
  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

  async onApplicationShutdown(): Promise<void> {
    await this.cache.disconnect().catch(() => undefined);
  }
}
