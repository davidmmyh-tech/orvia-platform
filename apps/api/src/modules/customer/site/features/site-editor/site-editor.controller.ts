import { Body, Controller, Get, Patch } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { SaveStoreSiteDto, StoreSiteEditorDto, StoreSites, Stores } from "@/modules/core/sites/sites.module";

const readRefusals = "`sites_closed` (flag `sites` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const writeRefusals = "`sites_closed` (flag `sites` off), `forbidden` (a member: only the owner and admins change the site), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/**
 * A store's site in the dashboard's editor (docs/features/sites/editor.md): anyone who can open
 * the workspace reads it; the account's owner and admins change it, a setting at a time. There
 * is no draft: a change is the store's at once.
 */
@ApiTags("store")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/store/site")
export class SiteEditorController {
  constructor(
    private readonly stores: Stores,
    private readonly sites: StoreSites,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "store_site",
    summary: "The store's site, for the editor",
    description: "Its template, that template's settings (saved ones, or its defaults), the store's facts as the brief and the brand kit have them now, and the pictures its pages show.",
  })
  @ApiDataResponse(StoreSiteEditorDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_set_up`: the store has no address yet." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership): Promise<StoreSiteEditorDto> {
    await this.stores.assertOpen();
    return { ...(await this.sites.forEditor(caller.workspaceId!)), canEdit: manages(caller.role) };
  }

  @Patch()
  @WorkspaceAccess("admin")
  // Sent as the person edits, a little after each pause; the limit only stops a runaway client.
  @Throttle({ default: { limit: 240, ttl: 60_000 } })
  @ApiOperation({
    operationId: "store_saveSite",
    summary: "Change some of the site's settings",
    description:
      "Applies the named settings and checks the whole against the template's schema; nothing is applied when any is refused. There is no draft: a published store shows the change within seconds. Answers the site as it is after the change.",
  })
  @ApiDataResponse(StoreSiteEditorDto)
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: "`validation_failed`: details name the setting's path with `unknown_setting`, `too_long`, `too_many`, `invalid`, `not_a_picture` (a picture setting must name a ready picture of this workspace), `not_a_model` (a model setting, a ready 3D model) or `not_a_video` (a video setting, a ready video the team made).",
  })
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_set_up`, or `site_out_of_date`: the editor shows another template or an older version of it than the store's; it reads the site again." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async save(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveStoreSiteDto): Promise<StoreSiteEditorDto> {
    await this.stores.assertOpen();
    return { ...(await this.sites.save(caller.workspaceId!, body, user.id)), canEdit: true };
  }
}
