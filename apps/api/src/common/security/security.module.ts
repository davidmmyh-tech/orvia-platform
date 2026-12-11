import { Controller, Get, HttpCode, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ApiNoContentResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import type { Redis } from "ioredis";
import { REDIS } from "../../infra/redis/redis.module";
import { CsrfGuard } from "./csrf";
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
  @ApiNoContentResponse({ description: "The orvia_csrf cookie is set if it was missing." })
  issue(): void {}
}

/**
 * Rate limits and CSRF for every route. Default: 120 requests a minute per IP.
 * Tighten per route with @Throttle({ default: { limit, ttl } }), for example on login.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [REDIS],
      useFactory: (redis: Redis) => ({
        throttlers: [{ name: "default", ttl: 60_000, limit: 120 }],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
  ],
  controllers: [CsrfController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class SecurityModule {}
