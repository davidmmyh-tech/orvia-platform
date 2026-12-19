/** A person reads what deleting their user deletes, and deletes it (deleting-accounts-and-users.md). */
import { Controller, Delete, Get, HttpCode, Res } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { Response } from "express";
import { AppConfig } from "@/config/app-config";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Clock } from "@/infra/clock/clock";
import { assertRecentPassword, type AuthenticatedUser, clearCustomerSessionCookie, CurrentUser } from "@/modules/core/auth/auth.module";
import { AccountDeletions, UserDeletionDto, UserDeletionResultDto } from "@/modules/core/accounts/accounts.module";

@ApiTags("accounts")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("me")
export class DeleteMeController {
  constructor(
    private readonly deletions: AccountDeletions,
    private readonly config: AppConfig,
    private readonly clock: Clock,
  ) {}

  @Get("deletion")
  @ApiOperation({ operationId: "me_deletionPreview", summary: "What deleting my user deletes" })
  @ApiDataResponse(UserDeletionDto)
  preview(@CurrentUser() user: AuthenticatedUser): Promise<UserDeletionDto> {
    return this.deletions.previewUser(user.id);
  }

  @Delete()
  @HttpCode(200)
  @ApiOperation({
    operationId: "me_delete",
    summary: "Delete my user",
    description: "Needs the password typed in the last 10 minutes (`auth_confirmPassword`). Someone who owns no account is deleted and signed out at once. For an owner, their account is scheduled for deletion, and their user goes with it, leaving any other account.",
  })
  @ApiDataResponse(UserDeletionResultDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`reauth_required` or `csrf_invalid`" })
  async delete(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) res: Response): Promise<UserDeletionResultDto> {
    assertRecentPassword(user, this.clock.now());
    const result = await this.deletions.deleteUser(user);
    if (result === "deleted") clearCustomerSessionCookie(res, this.config);
    return { result };
  }
}
