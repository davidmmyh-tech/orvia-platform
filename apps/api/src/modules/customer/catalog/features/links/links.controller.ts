import { Controller, Get, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { StoreLinksDto, StoreLinksQueryDto, TrackedLinks } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { readRefusals } from "../../shared/refusals";

/** A store's links to copy, one per channel (docs/features/commerce/tracked-links.md). Everyone in the workspace. */
@ApiTags("sales")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/store-links")
export class LinksController {
  constructor(
    private readonly links: TrackedLinks,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "sales_storeLinks", summary: "The store's links to copy, one per channel", description: "Orders placed within 7 days of opening one are credited to its channel and campaign. A link is made the first time it is asked for and never changes after. No links while the store is not public." })
  @ApiDataResponse(StoreLinksDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the campaign is not this workspace's." })
  async list(@CurrentMember() caller: Membership, @Query() query: StoreLinksQueryDto): Promise<StoreLinksDto> {
    await this.stores.assertOpen();
    return this.links.forWorkspace(caller.workspaceId!, query.campaignId ?? null);
  }
}
