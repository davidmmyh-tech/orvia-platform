import { Controller, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { Retention } from "../../domain/retention";
import { RetentionRunDto, toRun } from "../../domain/retention.dto";

@ApiTags("retention", "admin")
@ApiCookieAuth("orvia_staff_session")
@StaffOnly("admin")
@Controller("retention/rules")
export class DryRunRuleController {
  constructor(private readonly retention: Retention) {}

  @Post(":ruleId/dry-run")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "retention_dryRun",
    summary: "Count what a rule would delete or clear now",
    description:
      "Admin role only. Runs the rule's own query as a count and changes nothing, so it also works while `retention_paused` is on. Answers when the count is done. Writes the audit event `retention.dry_run_requested` with the counts. A run that failed is returned with status `failed` and its `errorCode`.",
  })
  @ApiParam({ name: "ruleId", description: "The rule's id, from `retention_get`.", example: "retention.runs" })
  @ApiDataResponse(RetentionRunDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (not an admin) or `csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such rule." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: the rule is running now, or it is not one the daily run applies (`scheduled` false)." })
  async dryRun(@Param("ruleId") ruleId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<RetentionRunDto> {
    return toRun(await this.retention.dryRun(ruleId, actor.id));
  }
}
