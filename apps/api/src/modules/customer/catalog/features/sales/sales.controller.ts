import { Controller, Get, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { ListShoppersDto, MerchantOrders, Sales, SalesDto, SalesQueryDto, ShoppersPageDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals } from "../../shared/refusals";

/**
 * A store's sales page and its shoppers (docs/features/commerce/sales.md). Everyone in the workspace
 * reads the sales page; money is in it only for the owner and admins. The shoppers are theirs alone.
 */
@ApiTags("sales")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
@Controller("workspaces/:workspaceId")
export class SalesController {
  constructor(
    private readonly sales: Sales,
    private readonly orders: MerchantOrders,
    private readonly stores: Stores,
  ) {}

  @Get("sales")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "sales_get", summary: "The store's numbers for a period, beside the period before", description: "In the store's time zone (its country's). For a member every money number is null." })
  @ApiDataResponse(SalesDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `last` (`invalid_range`: a range that ends before it starts, or longer than 366 days)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership, @Query() query: SalesQueryDto): Promise<SalesDto> {
    await this.stores.assertOpen();
    return this.sales.read(caller.workspaceId!, query, manages(caller.role));
  }

  @Get("shoppers")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "sales_shoppers", summary: "The store's shoppers, from its orders", description: "One per phone, the latest first, with what their orders that did not end badly came to. Thirty a page." })
  @ApiDataResponse(ShoppersPageDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`forbidden\` (a member: only the owner and admins), ${readRefusals}` })
  async shoppers(@CurrentMember() caller: Membership, @Query() query: ListShoppersDto): Promise<ShoppersPageDto> {
    await this.stores.assertOpen();
    return this.orders.shoppers(caller.workspaceId!, query);
  }
}
