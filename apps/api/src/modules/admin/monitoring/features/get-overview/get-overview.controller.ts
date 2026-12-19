/** Staff admins read the server's health and performance now (server-monitoring.md). */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { MonitoringOverviewDto } from "../../domain/monitoring.dto";
import { MonitoringService } from "../../domain/monitoring.service";

@ApiTags("monitoring", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("monitoring")
export class GetOverviewController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Get("overview")
  @ApiOperation({
    operationId: "monitoring_overview",
    summary: "Server health and performance",
    description:
      "Admin role only. This API process, its host and the database: the newest sample, the last minute of requests, the slowest routes, the alert rules and up to 30 minutes of live history. In memory: a restart clears it.",
  })
  @ApiDataResponse(MonitoringOverviewDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  overview(): MonitoringOverviewDto {
    return this.monitoring.overview();
  }
}
