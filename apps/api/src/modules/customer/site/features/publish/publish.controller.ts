import { Controller, Delete, HttpCode, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { StoreDto, Stores } from "@/modules/core/sites/sites.module";

const workspaceRefusals = "`sites_closed` (flag `sites` off), `forbidden` (a member: only the owner and admins publish), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/**
 * Publishing a workspace's store, and taking it back to a draft (docs/features/sites/publishing.md).
 * The account's owner and admins only.
 */
@ApiTags("store")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/store/publish")
export class PublishController {
  constructor(private readonly stores: Stores) {}

  @Post()
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "store_publish",
    summary: "Publish the store",
    description: "Public at once on its address, with no review. Refused with the first thing in the way as the `errorCode`; the same key the store's `publish.refusal` shows beforehand. Publishing a published store changes nothing. Audited.",
  })
  @ApiDataResponse(StoreDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_set_up`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`store_suspended\`, \`publishing_closed\` (flag \`storefront\` off), \`workspace_locked\`, \`plan_required\` (no paying plan: building and previewing are free), \`website_not_paid\`; ${workspaceRefusals}` })
  async publish(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<StoreDto> {
    await this.stores.assertOpen();
    return { ...(await this.stores.publish(caller.workspaceId!, user.id)), canEdit: true };
  }

  @Delete()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "store_unpublish", summary: "Take the store back to a draft", description: "Its address leads nowhere at once. Nothing is deleted, and the address stays the store's. Unpublishing a draft changes nothing. Audited." })
  @ApiDataResponse(StoreDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`workspace_locked\`; ${workspaceRefusals}` })
  async unpublish(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<StoreDto> {
    await this.stores.assertOpen();
    return { ...(await this.stores.unpublish(caller.workspaceId!, user.id)), canEdit: true };
  }
}
