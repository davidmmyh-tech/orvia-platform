/**
 * Ends the staff session and clears its cookie (staff-login.md). Public, so an expired session can
 * still sign out.
 */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import { ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "@/common/errors/error-response";
import { Public } from "@/common/security/public";
import { AppConfig } from "@/config/app-config";
import { AuthEvent } from "../../domain/auth.events";
import { clearSessionCookie, SESSION_COOKIE } from "../../domain/session-cookie";
import { SessionStore } from "../../domain/session.store";

@ApiTags("auth", "admin")
@Public()
@Controller("auth/staff")
export class StaffLogoutController {
  constructor(
    private readonly sessions: SessionStore,
    private readonly config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StaffLogoutController.name);
  }

  /** Public so a stale cookie can always be cleared. */
  @Post("logout")
  @HttpCode(204)
  @ApiOperation({ operationId: "auth_staffLogout", summary: "Staff sign out", description: "Public. Ends the session everywhere and clears the cookie." })
  @ApiNoContentResponse({ description: "Signed out." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = req.cookies?.[SESSION_COOKIE];
    if (typeof token === "string") {
      await this.sessions.revoke(token);
      this.logger.info({ event: AuthEvent.loggedOut }, "Staff signed out");
    }
    clearSessionCookie(res, this.config);
  }
}
