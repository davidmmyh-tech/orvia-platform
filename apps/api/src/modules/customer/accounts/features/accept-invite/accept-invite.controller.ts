import { Body, Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import { ApiBadRequestResponse, ApiForbiddenResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { Public } from "../../../../../common/security/public";
import { AppConfig } from "../../../../../config/app-config";
import { CUSTOMER_SESSION_COOKIE, setCustomerSessionCookie, UserSessionStore } from "../../../auth/auth.module";
import { AcceptedInviteDto, AcceptInviteDto, InvitePreviewDto, InviteTokenDto } from "./accept-invite.dto";
import { AcceptInviteService } from "./accept-invite.service";

/** Public: the invite link is the proof. The token travels in the body, never the URL. */
@ApiTags("invites")
@Public()
@Controller("invites")
export class AcceptInviteController {
  constructor(
    private readonly service: AcceptInviteService,
    private readonly sessions: UserSessionStore,
    private readonly config: AppConfig,
  ) {}

  @Post("preview")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 15 * 60 * 1000 } })
  @ApiOperation({ operationId: "invites_preview", summary: "Read an invite", description: "Who invited which email to which workspaces, and whether that email has a user." })
  @ApiDataResponse(InvitePreviewDto, { description: "The invite." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`token_invalid` (used, revoked, expired or unknown) or `validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`account_pending_deletion` (the account is being deleted) or `csrf_invalid`" })
  preview(@Body() body: InviteTokenDto): Promise<InvitePreviewDto> {
    return this.service.preview(body.token);
  }

  @Post("accept")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 15 * 60 * 1000 } })
  @ApiOperation({
    operationId: "invites_accept",
    summary: "Join from an invite",
    description:
      "New person: `name`, `password`, `locale`. Existing user: `password`, or nothing when already signed in as them. Signs in (sets orvia_customer_session) unless already signed in. Wrong passwords count toward the sign-in delay.",
  })
  @ApiDataResponse(AcceptedInviteDto, { description: "Joined." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`token_invalid` or `validation_failed` (`name`, `password`, `locale`)" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`invalid_credentials`: the existing user's password is wrong." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`invite_for_other_user` (signed in as someone else), `account_pending_deletion` (the account is being deleted) or `csrf_invalid`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`sign_in_delayed` (details `retryAfter`) or `rate_limited`" })
  async accept(@Body() body: AcceptInviteDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AcceptedInviteDto> {
    const cookie = req.cookies?.[CUSTOMER_SESSION_COOKIE];
    const session = typeof cookie === "string" ? await this.sessions.touch(cookie) : null;
    const { workspaceId, sessionToken } = await this.service.accept(body, session?.ownerId ?? null, req.ip ?? "unknown");
    if (sessionToken) setCustomerSessionCookie(res, sessionToken, this.config);
    return { workspaceId };
  }
}
