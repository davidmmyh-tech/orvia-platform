import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Public } from "@/common/security/public";
import { LivenessDto, ReadinessDto } from "./health.dto";
import { ReadinessService } from "./readiness.service";

/** Liveness and readiness for the uptime check and the host (SETUP.md step 0.6). Not under /v1. */
@ApiTags("health")
@Public()
@SkipThrottle()
@Controller("health")
export class CheckHealthController {
  constructor(private readonly readiness: ReadinessService) {}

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
  ready(): Promise<ReadinessDto> {
    return this.readiness.check();
  }
}
