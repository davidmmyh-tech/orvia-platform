import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { StaffOnly } from "../../../auth/auth.module";
import { Retention } from "../../domain/retention";
import { RetentionOverviewDto, toRule } from "../../domain/retention.dto";

@ApiTags("retention", "admin")
@ApiCookieAuth("orvia_staff_session")
@StaffOnly("admin")
@Controller("retention")
export class GetRetentionController {
  constructor(private readonly retention: Retention) {}

  @Get()
  @ApiOperation({
    operationId: "retention_get",
    summary: "Every retention rule, with its last runs",
    description: "Admin role only. The rules are declared in code, in a fixed order; each carries its last live run and its last dry run.",
  })
  @ApiDataResponse(RetentionOverviewDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  async get(): Promise<RetentionOverviewDto> {
    const overview = await this.retention.overview();
    return { paused: overview.paused, nextRunAt: overview.nextRunAt?.toISOString() ?? null, rules: overview.rules.map(toRule) };
  }
}
