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
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { RequestId } from "../../../../../common/responses/request-id.middleware";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { type AuthenticatedStaff, CurrentStaff } from "../../../auth/auth.module";
import { LandingRefreshDto } from "../../domain/landing-refresh.dto";
import { LandingRefreshes } from "../../domain/landing-refreshes";

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/refreshes")
export class RetryRefreshController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshes: LandingRefreshes,
  ) {}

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
  async retry(
    @Param("refreshId", new ParseUUIDPipe()) refreshId: string,
    @CurrentStaff() actor: AuthenticatedStaff,
    @RequestId() requestId: string,
  ): Promise<LandingRefreshDto> {
    const retried = await this.refreshes.retry(refreshId, actor.id, requestId);
    if (retried) return retried;
    const exists = await this.prisma.landingRefresh.count({ where: { id: refreshId } });
    if (!exists) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Refresh not found");
    throw new AppException(ErrorCode.content_refresh_not_failed, HttpStatus.CONFLICT, "Only a failed refresh can be retried");
  }
}
