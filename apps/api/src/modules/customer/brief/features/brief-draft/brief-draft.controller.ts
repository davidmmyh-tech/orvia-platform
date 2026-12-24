import { Body, Controller, HttpCode, Post, Req } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { BriefDraftDto, Briefs, DraftBriefDto } from "@/modules/core/brief/brief.module";
import { BriefDraftService } from "./brief-draft.service";

/** The brief shortcut (docs/features/workspace-brief.md). The account's owner and admins. */
@ApiTags("brief")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/brief/draft")
export class BriefDraftController {
  constructor(
    private readonly briefs: Briefs,
    private readonly drafts: BriefDraftService,
  ) {}

  @Post()
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @Throttle({ default: { limit: 10, ttl: 60 * 60 * 1000 } })
  @ApiOperation({
    operationId: "brief_draft",
    summary: "Draft the brief from a description",
    description:
      "One AI action reads the description and fills the brief from it, within the brief's lists and caps. A section that comes back with everything its form asks for is saved at once where the brief is still empty (`filled`), and the products when the brief has none; nothing a person saved is replaced, unless `replace` is sent (fill again, after the person confirmed): then a whole section also takes the place of the saved one. The rest is returned as a draft to complete and save. It uses credits, also when nothing usable comes back.",
  })
  @ApiDataResponse(BriefDraftDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `text` needs 20 to 1,500 characters." })
  @ApiForbiddenResponse({
    type: ErrorResponse,
    description: "`brief_closed` (flag `workspace_brief` off), `plan_required`, `credits_exhausted`, `forbidden` (a member), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.",
  })
  @ApiUnprocessableEntityResponse({ type: ErrorResponse, description: "`brief_draft_failed`: nothing usable came back." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`" })
  async draft(@Req() req: Request, @CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: DraftBriefDto): Promise<BriefDraftDto> {
    await this.briefs.assertOpen();
    // A closed connection stops the action; what was written until then is still charged.
    const abort = new AbortController();
    req.on("close", () => {
      if (!req.complete || req.destroyed) abort.abort();
    });
    return this.drafts.draft(caller, user.id, body.text, body.replace === true, abort.signal);
  }
}
