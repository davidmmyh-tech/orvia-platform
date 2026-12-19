import { Body, Controller, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiProperty, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsISO31661Alpha2, IsString, MaxLength, MinLength } from "class-validator";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { StartAccountService } from "./start-account.service";

export class StartAccountDto {
  @ApiProperty({ description: "The business name: the account's first workspace.", example: "Test Business 1", minLength: 1, maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  businessName: string;

  @ApiProperty({ description: "Billing country, ISO 3166-1 alpha-2. Fixed afterwards; EG pays in EGP, others in USD.", example: "EG" })
  @IsISO31661Alpha2()
  country: string;
}

export class StartedAccountDto {
  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" })
  accountId: string;

  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d", description: "The account's first workspace." })
  workspaceId: string;
}

/**
 * A signed-in user who owns no account starts their own (members-and-workspaces.md): someone who
 * joined by invite, left or was removed has no other way to one, since sign-up refuses their email.
 * The same as completing a sign-up: the account, its first workspace, the owner, and the trial.
 */
@ApiTags("users")
@ApiCookieAuth("orvistra_customer_session")
@Controller("me/account")
export class StartAccountController {
  constructor(private readonly service: StartAccountService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @ApiOperation({
    operationId: "users_startAccount",
    summary: "Start your own account",
    description: "Only for a user who owns no account; a user owns at most one. Creates the account with its first workspace and makes the caller its owner. The trial is decided as at sign-up.",
  })
  @ApiDataResponse(StartedAccountDto, { status: 201, description: "The new account and its first workspace." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`signup_closed` (flag `customer_signup` off) or `csrf_invalid`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`account_already_owned`" })
  start(@CurrentUser() user: AuthenticatedUser, @Body() body: StartAccountDto): Promise<StartedAccountDto> {
    return this.service.start(user.id, body);
  }
}
