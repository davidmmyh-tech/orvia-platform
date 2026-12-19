/**
 * The signed-in person gives their password again before something that cannot be undone
 * (sign-up-and-sign-in.md). Rate limited.
 */
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { type AuthenticatedUser, CurrentPasswordField, CurrentUser } from "@/modules/core/auth/auth.module";
import { ProfileService } from "../../domain/profile.service";

export class ConfirmPasswordDto {
  @CurrentPasswordField()
  password: string;
}

@ApiTags("auth")
@ApiCookieAuth("orvistra_customer_session")
@Controller("auth")
export class ConfirmPasswordController {
  constructor(private readonly profile: ProfileService) {}

  @Post("password-confirmation")
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @ApiOperation({
    operationId: "auth_confirmPassword",
    summary: "Confirm your password",
    description: "For an action that answered `reauth_required`: after this, such actions work for 10 minutes in this session.",
  })
  @ApiNoContentResponse({ description: "Confirmed." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`invalid_credentials` or `unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  confirm(@CurrentUser() user: AuthenticatedUser, @Body() body: ConfirmPasswordDto): Promise<void> {
    return this.profile.confirmPassword(user, body.password);
  }
}
