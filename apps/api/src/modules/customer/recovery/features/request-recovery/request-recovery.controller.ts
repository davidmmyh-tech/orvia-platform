/**
 * Someone who lost the owner's email asks to recover the account, and confirms the new address
 * (admin-views-bounces-and-recovery.md). Public, and rate limited.
 */
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiProperty, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Type } from "class-transformer";
import { IsDefined, IsEmail, IsIn, IsString, MaxLength, MinLength, ValidateIf, ValidateNested } from "class-validator";
import { ErrorResponse } from "@/common/errors/error-response";
import { Public } from "@/common/security/public";
import { Locale } from "@/generated/prisma/enums";
import { TokenField } from "@/modules/core/auth/auth.module";
import { AccountRecoveries, RecoveryAnswersDto } from "@/modules/core/recovery/recovery.module";

const DAY_MS = 24 * 60 * 60 * 1000;

export class RequestRecoveryDto {
  @ApiProperty({ description: "Your name.", example: "Test Owner", minLength: 1, maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @ApiProperty({ description: "The address to sign in with from now on. Any case; stored lowercase.", example: "new-owner@example.test", maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  newEmail: string;

  @ApiProperty({ type: String, nullable: true, description: "The email they signed up with. Null: they don't remember it (the main case).", example: "owner@example.test", maxLength: 254 })
  @ValidateIf((_: unknown, value: unknown) => value !== null)
  @IsEmail()
  @MaxLength(254)
  oldEmail: string | null;

  @ApiProperty({ description: "The language the page is in; the emails to the new address use it.", enum: Locale, enumName: "Locale", example: "en" })
  @IsIn(Object.values(Locale))
  locale: Locale;

  @ApiProperty({ type: RecoveryAnswersDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => RecoveryAnswersDto)
  answers: RecoveryAnswersDto;
}

export class ConfirmRecoveryDto {
  @TokenField()
  token: string;
}

@ApiTags("auth")
@Public()
@Controller("auth/account-recovery")
export class RequestRecoveryController {
  constructor(private readonly recoveries: AccountRecoveries) {}

  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: DAY_MS } })
  @ApiOperation({
    operationId: "auth_requestRecovery",
    summary: "Ask to recover an account",
    description:
      "Public. For an owner who lost both their email and password. Stores the questionnaire and emails a confirm link (24 hours) to the new address; staff review it once confirmed. Answers the same whether or not any account matches.",
  })
  @ApiNoContentResponse({ description: "Received; a confirm link is on its way to the new address." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: every question needs an answer, or null for \"I don't remember\"." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`recovery_closed` (flag `account_recovery` off) or `csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`: 5 a day per IP." })
  request(@Body() body: RequestRecoveryDto): Promise<void> {
    return this.recoveries.request({ name: body.name, newEmail: body.newEmail, oldEmail: body.oldEmail, locale: body.locale, answers: { ...body.answers } });
  }

  @Post("confirm")
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "auth_confirmRecovery",
    summary: "Confirm the new address of a recovery request",
    description: "Public, with the link's token. The request then waits for staff; when its old email is an owner's, it is linked to that account and the owner's address is warned.",
  })
  @ApiNoContentResponse({ description: "Confirmed." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`token_invalid` or `validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  confirm(@Body() body: ConfirmRecoveryDto): Promise<void> {
    return this.recoveries.confirm(body.token);
  }
}
