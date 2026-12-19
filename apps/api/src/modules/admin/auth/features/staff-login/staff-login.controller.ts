/**
 * Staff sign in with a username and password and get the session cookie (staff-login.md). Public, and
 * rate limited.
 */
import { Body, Controller, HttpCode, Post, Res } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { Public } from "@/common/security/public";
import { AppConfig } from "@/config/app-config";
import { setSessionCookie } from "../../domain/session-cookie";
import { StaffLoginDto } from "./staff-login.dto";
import { StaffLoginService } from "./staff-login.service";

@ApiTags("auth", "admin")
@Public()
@Controller("auth/staff")
export class StaffLoginController {
  constructor(
    private readonly service: StaffLoginService,
    private readonly config: AppConfig,
  ) {}

  @Post("login")
  @HttpCode(204)
  // 10 attempts per IP per 15 minutes (docs/features/staff-login.md).
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @ApiOperation({
    operationId: "auth_staffLogin",
    summary: "Staff sign in",
    description: "Public. Sets the orvistra_staff_session cookie. A wrong username and a wrong password return the same error.",
  })
  @ApiNoContentResponse({ description: "Signed in; the session cookie is set." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`invalid_credentials`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async login(@Body() body: StaffLoginDto, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = await this.service.login(body.username, body.password);
    setSessionCookie(res, token, this.config);
  }
}
