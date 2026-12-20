import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { CheckoutSettingsDto, SaveOrderChatDto, SaveShippingDto, Shipping } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";

const manageRefusals = `\`forbidden\` (a member: only the owner and admins), ${writeRefusals}`;

/**
 * How a store's orders reach shoppers, and its number for orders through chat
 * (docs/features/commerce/checkout.md). Anyone in the workspace reads them; the owner and admins
 * change them.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
@Controller("workspaces/:workspaceId/catalog/shipping")
export class ShippingController {
  constructor(
    private readonly shipping: Shipping,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_getShipping", summary: "The store's shipping and its number for orders through chat", description: "The ways in the merchant's order, the store's country and currency, and the number. With no way, the store takes no orders." })
  @ApiDataResponse(CheckoutSettingsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership): Promise<CheckoutSettingsDto> {
    await this.stores.assertOpen();
    return { ...(await this.shipping.get(caller.workspaceId!)), canManage: manages(caller.role) };
  }

  @Put()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "catalog_saveShipping", summary: "Save the store's shipping ways", description: "The whole list, in order: a way left out is removed (orders keep their own copy). Writes an audit event." })
  @ApiDataResponse(CheckoutSettingsDto)
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: "`validation_failed`: details name `ways` (`no_currency`: the store has no currency yet), or `ways.{n}.name` (`required`), `ways.{n}.zones` (`unknown`; `not_taken`: a pick-up, or a country with no place list), `ways.{n}.pickupAddress` (`required`), `ways.{n}.id` (`unknown`).",
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: manageRefusals })
  async save(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveShippingDto): Promise<CheckoutSettingsDto> {
    await this.stores.assertOpen();
    return { ...(await this.shipping.save(caller.workspaceId!, body, user.id)), canManage: true };
  }

  @Put("order-chat")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "catalog_saveOrderChat", summary: "Set the number shoppers reach about an order", description: "A phone the store's country takes, kept as `+` and digits; null takes \"Order on WhatsApp\" away. Writes an audit event." })
  @ApiDataResponse(CheckoutSettingsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `phone` (`invalid`)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: manageRefusals })
  async saveOrderChat(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveOrderChatDto): Promise<CheckoutSettingsDto> {
    await this.stores.assertOpen();
    return { ...(await this.shipping.saveOrderChat(caller.workspaceId!, body, user.id)), canManage: true };
  }
}
