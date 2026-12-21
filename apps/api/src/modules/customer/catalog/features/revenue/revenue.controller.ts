import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { Revenue, RevenueDto, SalesQueryDto, SetCampaignCostDto } from "@/modules/core/commerce/commerce.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals } from "../../shared/refusals";

const refusals = `\`forbidden\` (a member: only the owner and admins), ${readRefusals}`;

/** A store's revenue per campaign and channel (docs/features/commerce/revenue.md): the owner's and admins' alone. */
@ApiTags("sales")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
@Controller("workspaces/:workspaceId/revenue")
export class RevenueController {
  constructor(
    private readonly revenue: Revenue,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "sales_revenue", summary: "The store's money per campaign and channel, for a period", description: "In the store's time zone. Every order is in one line, so the campaigns' lines and `others` add up to `totals`. Visits are estimates." })
  @ApiDataResponse(RevenueDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `last` (`invalid_range`: a range that ends before it starts, or longer than 366 days)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  async get(@CurrentMember() caller: Membership, @Query() query: SalesQueryDto): Promise<RevenueDto> {
    await this.stores.assertOpen();
    return this.revenue.read(caller.workspaceId!, query);
  }

  @Put("campaigns/:campaignId/cost")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "sales_setCampaignCost", summary: "Say what a campaign cost, or take it away", description: "For the whole campaign: the report gives its return since it started. Audited." })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the campaign is not this workspace's." })
  async setCost(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string, @Body() body: SetCampaignCostDto): Promise<void> {
    await this.stores.assertOpen();
    await this.revenue.setCost(caller.workspaceId!, campaignId, body.cost, user.id);
  }
}
