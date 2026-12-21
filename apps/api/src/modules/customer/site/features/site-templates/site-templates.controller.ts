import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ChooseTemplateDto, SiteTemplates, SiteTemplatesDto, Stores } from "@/modules/core/sites/sites.module";

/**
 * A store's template in the dashboard (docs/features/sites/templates.md, "Changing template"):
 * anyone who can open the workspace sees the store in each; the account's owner and admins choose.
 */
@ApiTags("store")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/store/site/templates")
export class SiteTemplatesController {
  constructor(
    private readonly stores: Stores,
    private readonly templates: SiteTemplates,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "store_siteTemplates",
    summary: "The templates the store may choose",
    description: "Each with the store's settings in it (its own there, or what it would start with) and the pictures its pages would show, so the preview can draw the store in it. Nothing changes.",
  })
  @ApiDataResponse(SiteTemplatesDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_set_up`: the store has no address yet." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed` (flag `sites` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`." })
  async list(@CurrentMember() caller: Membership): Promise<SiteTemplatesDto> {
    await this.stores.assertOpen();
    return { ...(await this.templates.list(caller.workspaceId!)), canEdit: manages(caller.role) };
  }

  @Put("current")
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "store_chooseTemplate",
    summary: "Change the store's template",
    description:
      "A published store shows it within seconds. The settings of the template it leaves are kept and found again on going back. The first time in a template, it starts with what the person wrote that has a place in both, and the template's defaults for the rest. Choosing the template it has changes nothing.",
  })
  @ApiDataResponse(SiteTemplatesDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: no such template to choose." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_set_up`, `site_fill_running` (the Web designer is writing the site), or `site_proposal_open` (a proposal waits for its answer: it is for the template the store has)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed` (flag `sites` off), `forbidden` (a member), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
  async choose(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: ChooseTemplateDto): Promise<SiteTemplatesDto> {
    await this.stores.assertOpen();
    return { ...(await this.templates.choose(caller.workspaceId!, body.template, user.id)), canEdit: true };
  }
}
