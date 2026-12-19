import { Controller, type ExecutionContext, Get, HttpCode, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ApiNoContentResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import type { Request } from "express";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { CacheOutage } from "@/infra/cache/cache-outage";
import { CACHE_REDIS } from "@/infra/redis/redis.module";
import { AppConfig } from "@/config/app-config";
import { CsrfGuard } from "./csrf";
import { INTERNAL_KEY_HEADER, keyMatches, SHOPPER_IP_HEADER, shopperIpOf, STORE_ID_HEADER, storefrontTracker } from "./internal-key";
import { isStorefrontPath } from "./route-groups";
import { Public } from "./public";
import { RedisThrottlerStorage } from "./redis-throttler.storage";

@ApiTags("security")
@Public()
@Controller("csrf")
class CsrfController {
  /** Any response sets the CSRF cookie; the apps call this once before their first write. */
  @Get()
  @HttpCode(204)
  @ApiOperation({ operationId: "security_csrf", summary: "Set the CSRF cookie" })
  @ApiNoContentResponse({ description: "The orvistra_csrf cookie is set if it was missing." })
  issue(): void {}
}

/**
 * Rate limits and CSRF for every route. Default: 120 requests a minute per IP.
 * Tighten per route with @Throttle({ default: { limit, ttl } }), for example on login.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [CACHE_REDIS, PinoLogger, AppConfig],
      useFactory: (redis: Redis, logger: PinoLogger, config: AppConfig) => {
        /** A storefront call from the sites app, proved by the key: only then are its forwarded headers read. */
        const fromSites = (req: Request): boolean =>
          isStorefrontPath(req.originalUrl) && keyMatches(req.get(INTERNAL_KEY_HEADER), [config.get("STOREFRONT_INTERNAL_KEY"), config.get("STOREFRONT_INTERNAL_KEY_PREVIOUS")]);
        return {
          throttlers: [{ name: "default", ttl: 60_000, limit: 120 }],
          storage: new RedisThrottlerStorage(redis, new CacheOutage(logger)),
          // Storefront routes are limited per store and shopper: every such call arrives from the
          // sites app's one address, which says nothing about who is asking.
          getTracker: (record: Record<string, unknown>): string => {
            const req = record as unknown as Request;
            const shopperIp = fromSites(req) ? shopperIpOf(req.get(SHOPPER_IP_HEADER)) : null;
            return shopperIp ? storefrontTracker(req.get(STORE_ID_HEADER), shopperIp) : (req.ip ?? "");
          },
          // A page rendered for the cache is asked for by no shopper: the sites app sends no
          // address then, and a limit there would cache a broken page.
          skipIf: (context: ExecutionContext): boolean => {
            if (context.getType() !== "http") return false;
            const req = context.switchToHttp().getRequest<Request>();
            return fromSites(req) && shopperIpOf(req.get(SHOPPER_IP_HEADER)) === null;
          },
        };
      },
    }),
  ],
  controllers: [CsrfController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class SecurityModule {}
