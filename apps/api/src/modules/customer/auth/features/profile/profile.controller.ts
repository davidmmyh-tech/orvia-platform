/** The signed-in person changes their name, mobile, language or password (sign-up-and-sign-in.md). */
import { Body, Controller, HttpCode, Patch, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiPropertyOptional, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Locale } from "@/generated/prisma/enums";
import { ProfileService } from "../../domain/profile.service";
import { type AuthenticatedUser, CurrentPasswordField, CurrentUser, MeUserDto, NewPasswordField, PersonPhoneField } from "@/modules/core/auth/auth.module";

export class UpdateMeDto {
  @ApiPropertyOptional({ example: "Test Owner", minLength: 1, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @PersonPhoneField()
  phone?: string | null;

  @ApiPropertyOptional({ description: "The dashboard's and emails' language.", enum: Locale, enumName: "Locale", example: "ar" })
  @IsOptional()
  @IsIn(Object.values(Locale))
  locale?: Locale;
}

export class ChangePasswordDto {
  @CurrentPasswordField()
  currentPassword: string;

  @NewPasswordField("The new password: 12 to 128 characters.")
  newPassword: string;
}

@ApiTags("users")
@ApiCookieAuth("orvistra_customer_session")
@Controller("me")
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Patch()
  @ApiOperation({ operationId: "users_updateMe", summary: "Change your name, mobile or language" })
  @ApiDataResponse(MeUserDto, { description: "The profile as saved." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  update(@CurrentUser() user: AuthenticatedUser, @Body() body: UpdateMeDto): Promise<MeUserDto> {
    return this.profile.update(user.id, body);
  }

  @Post("password")
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @ApiOperation({ operationId: "users_changePassword", summary: "Change your password", description: "Needs the current password. Ends every other session and emails \"password changed\"." })
  @ApiNoContentResponse({ description: "Changed." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`invalid_credentials` (current password wrong) or `unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  changePassword(@CurrentUser() user: AuthenticatedUser, @Body() body: ChangePasswordDto): Promise<void> {
    return this.profile.changePassword(user, body.currentPassword, body.newPassword);
  }
}
