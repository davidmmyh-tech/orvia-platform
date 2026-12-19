/**
 * The signed-in person asks to change their email, and opens the link sent to the new address
 * (sign-up-and-sign-in.md).
 */
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsEmail, MaxLength } from "class-validator";
import { ErrorResponse } from "@/common/errors/error-response";
import { Public } from "@/common/security/public";
import { type AuthenticatedUser, CurrentPasswordField, CurrentUser, TokenField } from "@/modules/core/auth/auth.module";
import { EmailChangeService } from "./email-change.service";

export class RequestEmailChangeDto {
  @ApiProperty({ description: "The new address, any case.", example: "new-owner@example.test", maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  newEmail: string;

  @CurrentPasswordField()
  password: string;
}

export class ConfirmEmailChangeDto {
  @TokenField()
  token: string;
}

@ApiTags("users")
@Controller("me/email")
export class EmailChangeController {
  constructor(private readonly service: EmailChangeService) {}

  @Post()
  @HttpCode(204)
  @ApiCookieAuth("orvistra_customer_session")
  @Throttle({ default: { limit: 10, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "users_requestEmailChange",
    summary: "Change your email",
    description: "Needs the current password. Sends a link (1 hour) to the new address; the email changes when it is opened.",
  })
  @ApiNoContentResponse({ description: "A link is on its way to the new address." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`invalid_credentials` (password wrong) or `unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  request(@CurrentUser() user: AuthenticatedUser, @Body() body: RequestEmailChangeDto): Promise<void> {
    return this.service.request(user, body.newEmail, body.password);
  }

  @Post("confirm")
  @Public()
  @HttpCode(204)
  @ApiOperation({ operationId: "users_confirmEmailChange", summary: "Open the email-change link", description: "Public, with the link's token. The old address is told." })
  @ApiNoContentResponse({ description: "Email changed." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`token_invalid` or `validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`email_taken`: the address became another user's." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  confirm(@Body() body: ConfirmEmailChangeDto): Promise<void> {
    return this.service.confirm(body.token);
  }
}
