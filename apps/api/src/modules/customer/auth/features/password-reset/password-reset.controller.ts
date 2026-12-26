/**
 * Forgot password: asking for the link, and setting the new password with it (sign-up-and-sign-in.md).
 * Public, and rate limited.
 */
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Type } from "class-transformer";
import { IsEmail, IsOptional, MaxLength, ValidateNested } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { Public } from "@/common/security/public";
import { NewPasswordField, TokenField } from "@/modules/core/auth/auth.module";
import { PlanChoiceDto } from "@/modules/core/packages/packages.module";
import { PasswordResetService } from "./password-reset.service";

export class RequestPasswordResetDto {
  @ApiProperty({ description: "Any case.", example: "owner@example.test", maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiPropertyOptional({ type: PlanChoiceDto, description: "The plan the person was signing in to pay for: the link carries it, so they go on with it after. Not checked against what is on sale." })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlanChoiceDto)
  plan?: PlanChoiceDto;
}

export class ResetPasswordDto {
  @TokenField()
  token: string;

  @NewPasswordField("The new password: 12 to 128 characters.")
  password: string;
}

@ApiTags("auth")
@Public()
@Controller("auth/password-reset")
export class PasswordResetController {
  constructor(private readonly service: PasswordResetService) {}

  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "auth_requestPasswordReset",
    summary: "Forgot password",
    description: "Public. Emails a link (1 hour) when the email has a user; answers the same either way. At most 3 an hour per email.",
  })
  @ApiNoContentResponse({ description: "If an account exists, an email is on its way." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`: 10 an hour per IP." })
  request(@Body() body: RequestPasswordResetDto): Promise<void> {
    return this.service.request(body.email, body.plan);
  }

  @Post("confirm")
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "auth_resetPassword",
    summary: "Set a new password",
    description: "Public, with the link's token. Ends every session and emails \"password changed\". Does not sign in.",
  })
  @ApiNoContentResponse({ description: "Password changed." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`token_invalid` or `validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  reset(@Body() body: ResetPasswordDto): Promise<void> {
    return this.service.reset(body.token, body.password);
  }
}
