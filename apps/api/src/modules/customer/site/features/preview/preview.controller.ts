import { Controller, Delete, Get, HttpCode } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { PreviewLinkDto, Stores } from "@/modules/core/sites/sites.module";

/**
 * A store's preview link in the dashboard (docs/features/sites/preview.md). Anyone who can open
 * the workspace gets it, on any plan and in a locked workspace; the owner and admins reset it.
 */
@ApiTags("store")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/store/preview")
export class PreviewController {
  constructor(private readonly stores: Stores) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "store_previewLink",
    summary: "The store's preview link",
    description: "The same link every time, until it is reset; made at the first ask. Whoever holds it can look at the draft store, signed in or not, and can do nothing through it. It has no time limit.",
  })
  @ApiDataResponse(PreviewLinkDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_set_up`: the store has no address yet." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed` (flag `sites` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`preview_unavailable`: the API is not told where previews are served." })
  async link(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<PreviewLinkDto> {
    await this.stores.assertOpen();
    return this.stores.previewLink(caller.workspaceId!, user.id);
  }

  @Delete()
  @WorkspaceAccess("admin")
  @HttpCode(204)
  @ApiOperation({ operationId: "store_resetPreviewLink", summary: "Reset the store's preview link", description: "The old link stops at once, for everyone who has it. The next ask makes a new one. Nothing happens when there is none." })
  @ApiNoContentResponse({ description: "Reset." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed`, `forbidden` (a member), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
  async reset(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    await this.stores.assertOpen();
    await this.stores.resetPreviewLink(caller.workspaceId!, user.id);
  }
}
