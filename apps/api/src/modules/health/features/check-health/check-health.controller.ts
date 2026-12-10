import { Controller, Get, Inject } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { HealthCheck, HealthCheckService, HealthIndicatorService } from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";
import type { Redis } from "ioredis";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { REDIS } from "../../../../infra/redis/redis.module";

/** Liveness and readiness for the uptime check and the host (SETUP.md step 0.6). Not under /v1. */
@ApiTags("health")
@SkipThrottle()
@Controller("health")
export class CheckHealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicator: HealthIndicatorService,
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** The process is up. Checks no dependency, so a database outage never restarts the API. */
  @Get()
  @ApiOperation({ operationId: "health_live", summary: "Liveness" })
  @ApiOkResponse({ description: "The process is running." })
  live(): { status: "ok" } {
    return { status: "ok" };
  }

  /** The API can serve traffic: database and Redis answer. */
  @Get("ready")
  @HealthCheck()
  @ApiOperation({ operationId: "health_ready", summary: "Readiness" })
  @ApiOkResponse({ description: "Every required service answers." })
  @ApiServiceUnavailableResponse({ description: "At least one required service is down." })
  ready() {
    return this.health.check([
      () =>
        this.indicator
          .check("database")
          .attempt(async () => {
            await this.prisma.$queryRaw`SELECT 1`;
          })
          .withTimeout(1_500),
      () =>
        this.indicator
          .check("redis")
          .attempt(async () => {
            await this.redis.ping();
          })
          .withTimeout(1_000),
    ]);
  }
}
