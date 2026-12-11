import { Body, Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { Public } from "../../../../../common/security/public";
import { AppConfig } from "../../../../../config/app-config";
import { CustomerAuthEvent } from "../../domain/auth.events";
import type { AuthenticatedUser } from "../../domain/authenticated-user";
import { CurrentUser } from "../../domain/decorators";
import { clearCustomerSessionCookie, CUSTOMER_SESSION_COOKIE, setCustomerSessionCookie } from "../../domain/session-cookie";
import { UserSessionStore } from "../../domain/user-session.store";
import { SignInDto } from "./sign-in.dto";
import { SignInService } from "./sign-in.service";

@ApiTags("auth")
@Controller("auth")
export class SignInController {
  constructor(
    private readonly service: SignInService,
    private readonly sessions: UserSessionStore,
    private readonly config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SignInController.name);
  }

  @Post("login")
  @Public()
  @HttpCode(204)
  @Throttle({ default: { limit: 30, ttl: 15 * 60 * 1000 } })
  @ApiOperation({
    operationId: "auth_login",
    summary: "Sign in",
    description:
      "Public. Sets the orvia_customer_session cookie. After 5 failures for one email each attempt waits longer (`sign_in_delayed`, with `Retry-After`); after 10 from one IP that IP waits 15 minutes.",
  })
  @ApiNoContentResponse({ description: "Signed in; the session cookie is set." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`invalid_credentials`: wrong email or password." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`email_not_verified`: the password matches a sign-up still waiting for its link. Or `csrf_invalid`." })
  @ApiTooManyRequestsResponse({
    type: ErrorResponse,
    description: "`sign_in_delayed` (details: `retryAfter` with the seconds to wait, also in `Retry-After`) or `rate_limited` (30 per 15 minutes per IP).",
  })
  async login(@Body() body: SignInDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = await this.service.login(body.email, body.password, req.ip ?? "unknown");
    setCustomerSessionCookie(res, token, this.config);
  }

  /** Public so a stale cookie can always be cleared. */
  @Post("logout")
  @Public()
  @HttpCode(204)
  @ApiOperation({ operationId: "auth_logout", summary: "Sign out", description: "Public. Ends this session and clears the cookie." })
  @ApiNoContentResponse({ description: "Signed out." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = req.cookies?.[CUSTOMER_SESSION_COOKIE];
    if (typeof token === "string") {
      await this.sessions.revoke(token);
      this.logger.info({ event: CustomerAuthEvent.loggedOut }, "Customer signed out");
    }
    clearCustomerSessionCookie(res, this.config);
  }

  @Post("logout-all")
  @HttpCode(204)
  @ApiCookieAuth("orvia_customer_session")
  @ApiOperation({ operationId: "auth_logoutAll", summary: "Sign out everywhere", description: "Ends every session of the signed-in user, this one included." })
  @ApiNoContentResponse({ description: "Every session ended." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  async logoutAll(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.sessions.revokeAll(user.id);
    this.logger.info({ event: CustomerAuthEvent.loggedOut, userId: user.id, everywhere: true }, "Customer signed out everywhere");
    clearCustomerSessionCookie(res, this.config);
  }
}
