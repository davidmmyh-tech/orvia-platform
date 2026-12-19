/**
 * The signed-in owner says a recovery request for their account was not them, which stops it
 * (admin-views-bounces-and-recovery.md).
 */
import { Controller, Delete, HttpCode, HttpStatus } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AccountRecoveries } from "@/modules/core/recovery/recovery.module";

@ApiTags("auth")
@ApiCookieAuth("orvistra_customer_session")
@Controller("me/account-recovery")
export class CancelRecoveryController {
  constructor(private readonly recoveries: AccountRecoveries) {}

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "me_cancelRecovery",
    summary: "This wasn't me",
    description: "The signed-in owner cancels every recovery request linked to them (`auth_me` `recoveryRequestWaiting`). Recorded as `account_recovery.canceled`.",
  })
  @ApiNoContentResponse({ description: "Canceled." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no request is linked to you." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  async cancel(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    if (!(await this.recoveries.cancelByOwner(user.id))) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No recovery request linked to you");
  }
}
