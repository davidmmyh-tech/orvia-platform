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
import { LandingDeployDto } from "../../domain/landing-deploy.dto";
import { LandingDeploys } from "../../domain/landing-deploys";

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/deploys")
export class RetryDeployController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deploys: LandingDeploys,
  ) {}

  @Post(":deployId/retry")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "content_retryDeploy",
    summary: "Retry a failed landing refresh",
    description: "Any signed-in staff member. Only a failed deploy; it is queued again with a fresh set of attempts.",
  })
  @ApiDataResponse(LandingDeployDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`content_deploy_not_failed`: it is queued, running or done." })
  async retry(
    @Param("deployId", new ParseUUIDPipe()) deployId: string,
    @CurrentStaff() actor: AuthenticatedStaff,
    @RequestId() requestId: string,
  ): Promise<LandingDeployDto> {
    const retried = await this.deploys.retry(deployId, actor.id, requestId);
    if (retried) return retried;
    const exists = await this.prisma.landingDeploy.count({ where: { id: deployId } });
    if (!exists) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Deploy not found");
    throw new AppException(ErrorCode.content_deploy_not_failed, HttpStatus.CONFLICT, "Only a failed deploy can be retried");
  }
}
