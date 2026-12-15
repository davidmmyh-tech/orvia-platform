import { HttpStatus, Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { type HealthCheckResult, HealthCheckService, HealthIndicatorService } from "@nestjs/terminus";
import type { Redis } from "ioredis";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import type { ReadinessDto } from "./health.dto";

/** Whether the API can serve traffic: the database and Redis answer, each within its own time. */
@Injectable()
export class ReadinessService {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicator: HealthIndicatorService,
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async check(): Promise<ReadinessDto> {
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
