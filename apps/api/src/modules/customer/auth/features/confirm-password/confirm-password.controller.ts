import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { PasswordHasher } from "../../../../../common/security/password";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { CustomerAuthEvent } from "../../domain/auth.events";
import type { AuthenticatedUser } from "../../domain/authenticated-user";
import { CurrentUser } from "../../domain/decorators";
import { invalidCredentials } from "../../domain/errors";
import { CurrentPasswordField } from "../../domain/password-fields";
import { UserSessionStore } from "../../domain/user-session.store";

export class ConfirmPasswordDto {
  @CurrentPasswordField()
  password: string;
}

@ApiTags("auth")
@ApiCookieAuth("orvia_customer_session")
@Controller("auth")
export class ConfirmPasswordController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: UserSessionStore,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ConfirmPasswordController.name);
  }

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
  async confirm(@CurrentUser() user: AuthenticatedUser, @Body() body: ConfirmPasswordDto): Promise<void> {
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
    if (!(await this.passwords.verify(passwordHash, body.password))) throw invalidCredentials();
    await this.sessions.confirm(user.session.id);
    this.logger.info({ event: CustomerAuthEvent.passwordConfirmed, userId: user.id }, "Customer confirmed their password");
  }
}
