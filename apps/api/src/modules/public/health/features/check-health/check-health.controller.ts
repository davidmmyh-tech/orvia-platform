import { Controller, Get, HttpStatus, Inject, ServiceUnavailableException } from "@nestjs/common";
import { ApiOperation, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { type HealthCheckResult, HealthCheckService, HealthIndicatorService } from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";
import type { Redis } from "ioredis";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { Public } from "../../../../../common/security/public";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { REDIS } from "../../../../../infra/redis/redis.module";
import { LivenessDto, ReadinessDto } from "./health.dto";

/** Liveness and readiness for the uptime check and the host (SETUP.md step 0.6). Not under /v1. */
@ApiTags("health")
@Public()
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
  @ApiDataResponse(LivenessDto, { description: "The process is running." })
  live(): LivenessDto {
    return { status: "ok" };
  }

  /** The API can serve traffic: database and Redis answer. */
  @Get("ready")
  @ApiOperation({ operationId: "health_ready", summary: "Readiness" })
  @ApiDataResponse(ReadinessDto, { description: "Every required service answers." })
  @ApiServiceUnavailableResponse({
    type: ErrorResponse,
    description: '`service_unavailable`: `details` lists each service that is down, as `{ field: "<service>", rule: "down" }`.',
  })
  async ready(): Promise<ReadinessDto> {
    let result: HealthCheckResult;
    try {
      result = await this.health.check([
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
    } catch (error) {
      // Terminus throws its own body; turn it into the ErrorResponse shape every client expects.
      if (!(error instanceof ServiceUnavailableException)) throw error;
      const down = Object.keys((error.getResponse() as HealthCheckResult).error ?? {});
      throw new AppException(
        ErrorCode.service_unavailable,
        HttpStatus.SERVICE_UNAVAILABLE,
        "A required service is down",
        down.map((name) => ({ field: name, rule: "down" })),
      );
    }
    return { services: Object.keys(result.details).map((name) => ({ name, up: true })) };
  }
}
