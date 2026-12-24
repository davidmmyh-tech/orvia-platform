import { Controller, HttpCode, Post, Req } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { Files } from "@/modules/core/files/files.module";
import { LogoRedrawDto } from "./logo-redraw.dto";
import { LogoRedraws } from "./logo-redraw.service";

const refusals = "`files_closed` (flag `brand_assets` off), `forbidden` (a member: only the owner and admins change the brand), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`";

/** The Designer's redraw of the main logo (docs/features/brand-assets.md). The account's owner and admins. */
@ApiTags("brand")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/brand/logo/redraw")
export class LogoRedrawController {
  constructor(
    private readonly redraws: LogoRedraws,
    private readonly files: Files,
  ) {}

  @Post()
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @Throttle({ default: { limit: 30, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "brand_redrawLogo",
    summary: "Have the Designer redraw the main logo",
    description:
      "The logo the person uploaded is sent to the picture model, which draws the brand's two logos from it, one after the other (each holds credits while it is drawn; a version the credits left do not cover is skipped and said so): the main one, sharp, and the one for dark backgrounds. Each comes back as a transparent PNG and is the brand's logo in its place at once, counted in storage, taking the place of the version drawn before. The uploaded logo is a different file in its own place and is never replaced. It uses credits for what was drawn, also when a version did not come out. The request waits for the pictures.",
  })
  @ApiDataResponse(LogoRedrawDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`brand_logo_missing`: there is no logo to draw from." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`ai_media_closed\` (flag \`ai_media\` off), \`plan_required\`, \`credits_exhausted\`, ${refusals}.` })
  @ApiUnprocessableEntityResponse({ type: ErrorResponse, description: "`brand_logo_redraw_failed`: neither version could be made." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`: no picture model that changes a picture is set up, or the AI gate is closed (`redraw` on `brand_get` says so beforehand)." })
  async redraw(@Req() req: Request, @CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<LogoRedrawDto> {
    await this.files.assertOpen();
    // A closed connection stops the waiting; what was drawn until then is still charged.
    const abort = new AbortController();
    req.on("close", () => {
      if (!req.complete || req.destroyed) abort.abort();
    });
    return this.redraws.draw(caller, user.id, abort.signal);
  }
}
