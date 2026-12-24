import { Controller, HttpCode, Post, Req } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { Files } from "@/modules/core/files/files.module";
import { LogoIdentityDto } from "./logo-identity.dto";
import { LogoIdentity } from "./logo-identity.service";

/** The brand's colours and fonts from its main logo, in one call (docs/features/brand-assets.md). The account's owner and admins. */
@ApiTags("brand")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/brand/identity/from-logo")
export class LogoIdentityController {
  constructor(
    private readonly identity: LogoIdentity,
    private readonly files: Files,
  ) {}

  @Post()
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @Throttle({ default: { limit: 20, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "brand_identityFromLogo",
    summary: "Set the colours and fonts from the main logo",
    description:
      "One call. The colours are read from the logo's pixels (no model, no credits), as `brand_colorsFromLogo` does. At the same time one AI action looks at the logo and names a heading and a body font from `fontChoices`: saved when the brand had no font chosen, returned as a suggestion otherwise (`brand_saveFonts` keeps it). The fonts never stop the colours: with no credits, AI closed or no font found, the colours are still set and `fonts` says why. The fonts use credits, also when none of the list comes back.",
  })
  @ApiDataResponse(LogoIdentityDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`brand_logo_missing`: there is no main logo." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`files_closed` (flag `brand_assets` off), `forbidden` (a member), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
  async fill(@Req() req: Request, @CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<LogoIdentityDto> {
    await this.files.assertOpen();
    // A closed connection stops the AI action; what was written until then is still charged.
    const abort = new AbortController();
    req.on("close", () => {
      if (!req.complete || req.destroyed) abort.abort();
    });
    return this.identity.fill(caller, user.id, abort.signal);
  }
}
