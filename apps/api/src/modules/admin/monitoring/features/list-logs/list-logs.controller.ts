/** Staff admins read the API's recent log lines (server-monitoring.md). */
import { Controller, Get, Inject, Query } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { RECENT_LOGS } from "@/infra/logger/logger.module";
import type { RecentLogBuffer } from "@/infra/logger/recent-logs";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { ListLogsQueryDto, LogPageDto } from "../../domain/monitoring.dto";

@ApiTags("monitoring", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("monitoring/logs")
export class ListLogsController {
  constructor(@Inject(RECENT_LOGS) private readonly logs: RecentLogBuffer) {}

  @Get()
  @ApiOperation({
    operationId: "monitoring_logs",
    summary: "Recent log lines of the API",
    description:
      "Admin role only. One page of the last 500 lines this API process wrote, newest first, redacted as written. Pass nextCursor as before for older lines. A restart clears them.",
  })
  @ApiDataResponse(LogPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: unknown level, search over 200 characters, before under 1, or limit outside 1–200." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  list(@Query() query: ListLogsQueryDto): LogPageDto {
    return this.logs.page({ minLevel: query.level ?? "info", search: query.q, before: query.before, limit: query.limit ?? 50 });
  }
}
