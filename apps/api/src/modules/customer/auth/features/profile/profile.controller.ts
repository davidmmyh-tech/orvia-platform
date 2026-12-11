import { Body, Controller, HttpCode, Patch, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiPropertyOptional, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { PasswordHasher } from "../../../../../common/security/password";
import { Locale } from "../../../../../generated/prisma/enums";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { Notifications } from "../../../notifications/notifications.module";
import { CustomerAuthEvent } from "../../domain/auth.events";
import type { AuthenticatedUser } from "../../domain/authenticated-user";
import { CurrentUser } from "../../domain/decorators";
import { invalidCredentials } from "../../domain/errors";
import { MeUserDto } from "../../domain/me.dto";
import { CurrentPasswordField, NewPasswordField } from "../../domain/password-fields";
import { UserSessionStore } from "../../domain/user-session.store";

export class UpdateMeDto {
  @ApiPropertyOptional({ example: "Test Owner", minLength: 1, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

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
@ApiCookieAuth("orvia_customer_session")
@Controller("me")
export class ProfileController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: UserSessionStore,
    private readonly notifications: Notifications,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProfileController.name);
  }

  @Patch()
  @ApiOperation({ operationId: "users_updateMe", summary: "Change your name or language" })
  @ApiDataResponse(MeUserDto, { description: "The profile as saved." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  async update(@CurrentUser() user: AuthenticatedUser, @Body() body: UpdateMeDto): Promise<MeUserDto> {
    const saved = await this.prisma.user.update({
      where: { id: user.id },
      data: { ...(body.name !== undefined ? { name: body.name.trim() } : {}), ...(body.locale ? { locale: body.locale } : {}) },
      select: { id: true, email: true, name: true, locale: true },
    });
    this.logger.info({ event: CustomerAuthEvent.profileUpdated, userId: user.id, fields: Object.keys(body) }, "Profile updated");
    return saved;
  }

  @Post("password")
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @ApiOperation({ operationId: "users_changePassword", summary: "Change your password", description: "Needs the current password. Ends every other session and emails \"password changed\"." })
  @ApiNoContentResponse({ description: "Changed." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`invalid_credentials` (current password wrong) or `unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  async changePassword(@CurrentUser() user: AuthenticatedUser, @Body() body: ChangePasswordDto): Promise<void> {
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
    if (!(await this.passwords.verify(passwordHash, body.currentPassword))) throw invalidCredentials();

    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await this.passwords.hash(body.newPassword) } });
    await this.sessions.revokeAll(user.id, user.session.id);
    await this.sessions.confirm(user.session.id);
    await this.notifications.send(
      { template: "password_changed", to: user.email, locale: user.locale, params: { name: user.name } },
      `password-changed-${user.id}-${this.clock.now().getTime()}`,
    );
    this.logger.info({ event: CustomerAuthEvent.passwordChanged, userId: user.id }, "Password changed");
  }
}
