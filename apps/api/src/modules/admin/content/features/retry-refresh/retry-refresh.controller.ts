/** Staff put a failed landing refresh back in the queue (landing-cms.md). */
import { Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { RequestId } from "@/common/responses/request-id.middleware";
import { type AuthenticatedStaff, CurrentStaff } from "@/modules/admin/auth/auth.module";
import { LandingRefreshDto, LandingRefreshes } from "@/modules/core/content/content.module";

@ApiTags("content", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("content/refreshes")
export class RetryRefreshController {
  constructor(private readonly refreshes: LandingRefreshes) {}

  @Post(":refreshId/retry")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "content_retryRefresh",
    summary: "Retry a failed landing refresh",
    description: "Any signed-in staff member. Only a failed refresh; it is queued again with a fresh set of attempts.",
  })
  @ApiDataResponse(LandingRefreshDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`content_refresh_not_failed`: it is queued, running or done." })
  retry(
    @Param("refreshId", new ParseUUIDPipe()) refreshId: string,
    @CurrentStaff() actor: AuthenticatedStaff,
    @RequestId() requestId: string,
  ): Promise<LandingRefreshDto> {
    return this.refreshes.retry(refreshId, actor.id, requestId);
  }
}
