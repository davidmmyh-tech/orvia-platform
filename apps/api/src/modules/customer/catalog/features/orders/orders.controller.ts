import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import {
  EditOrderDto,
  ListOrdersDto,
  MerchantOrderDto,
  MerchantOrders,
  MoveOrderDto,
  OrderCountsDto,
  OrderEdits,
  OrderFlow,
  OrdersPageDto,
  SetCourierDto,
  SetMerchantNoteDto,
  SetPaymentDto,
  TypedOrderDto,
  TypeOrderDto,
} from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";

const notFound = "`not_found`: no such order in this store.";

/**
 * A store's orders in the dashboard (docs/features/commerce/orders.md). Anyone in the workspace runs
 * them: approves, ships, edits, types one in. What making a line cost is shown only to the owner and
 * admins.
 */
@ApiTags("orders")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/orders")
export class OrdersController {
  constructor(
    private readonly orders: MerchantOrders,
    private readonly flow: OrderFlow,
    private readonly edits: OrderEdits,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "orders_list", summary: "The store's orders, the newest first", description: "Thirty a page. `q` finds a reference, a phone (four digits or more) or part of a name. With the counts of what waits." })
  @ApiDataResponse(OrdersPageDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async list(@CurrentMember() caller: Membership, @Query() query: ListOrdersDto): Promise<OrdersPageDto> {
    await this.stores.assertOpen();
    return this.orders.list(caller.workspaceId!, query);
  }

  @Get("counts")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "orders_counts", summary: "What waits on the store", description: "Orders received and not approved, approved and not shipped, shipped and not delivered; and since when the oldest received has waited. For the dashboard's menu." })
  @ApiDataResponse(OrderCountsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async counts(@CurrentMember() caller: Membership): Promise<OrderCountsDto> {
    await this.stores.assertOpen();
    return this.orders.countsOf(caller.workspaceId!);
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "orders_type", summary: "Type an order in for a shopper", description: "For a shopper who called or wrote. Priced from the catalog now; it is received and waits to be approved like any other, and the shopper is emailed when an address is given. Writes an audit event." })
  @ApiDataResponse(TypedOrderDto, { status: 201 })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: "`validation_failed`: details name `shopper.{field}` (`required`, `invalid`), `way` (`unknown`), `address.{field}`, `lines.{n}.variantId` (`unknown`, `unavailable`), `lines.{n}.quantity` (`not_enough_stock`), or `lines` (`no_currency`).",
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async type(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: TypeOrderDto): Promise<TypedOrderDto> {
    await this.stores.assertOpen();
    return this.edits.type(caller.workspaceId!, body, user.id);
  }

  @Get(":orderId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "orders_get", summary: "One order, with what it can do next and its history" })
  @ApiDataResponse(MerchantOrderDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async get(@CurrentMember() caller: Membership, @Param("orderId", ParseUUIDPipe) orderId: string): Promise<MerchantOrderDto> {
    await this.stores.assertOpen();
    return this.orders.get(caller.workspaceId!, orderId, manages(caller.role));
  }

  @Post(":orderId/move")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "orders_move",
    summary: "Move an order to its next status",
    description: "Only to a status in the order's `next`. Approving takes its lines from stock; cancelling an approved order gives them back; a refusal at delivery or a return gives them back when `restock` is true. Delivering marks a cash order paid. The shopper is emailed. Writes an audit event.",
  })
  @ApiNoContentResponse()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `restock` (`required`: a refusal or a return)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`order_move_not_allowed\`: not a move from where it is (details name \`to\`, with the status it is in); \`not_enough_stock\`: approving needs more than is left (details name \`variants.{id}\`); ${notSetUp}` })
  async move(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("orderId", ParseUUIDPipe) orderId: string, @Body() body: MoveOrderDto): Promise<void> {
    await this.stores.assertOpen();
    await this.flow.move(caller.workspaceId!, orderId, body, user.id);
  }

  @Put(":orderId/payment")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "orders_setPayment", summary: "Mark what was paid", description: "Unpaid to paid; paid back to unpaid, or to refunded; refunded back to paid. Writes an audit event." })
  @ApiNoContentResponse()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`order_payment_not_allowed\`: not a change from where it is; ${notSetUp}` })
  async setPayment(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("orderId", ParseUUIDPipe) orderId: string, @Body() body: SetPaymentDto): Promise<void> {
    await this.stores.assertOpen();
    await this.flow.setPayment(caller.workspaceId!, orderId, body, user.id);
  }

  @Put(":orderId/courier")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "orders_setCourier", summary: "Say who carries it, and its number", description: "Shown on the shopper's page once it ships. Empty takes one away. Writes an audit event." })
  @ApiNoContentResponse()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async setCourier(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("orderId", ParseUUIDPipe) orderId: string, @Body() body: SetCourierDto): Promise<void> {
    await this.stores.assertOpen();
    await this.flow.setCourier(caller.workspaceId!, orderId, body, user.id);
  }

  @Put(":orderId/note")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "orders_setNote", summary: "The store's own note on the order", description: "The shopper never sees it." })
  @ApiNoContentResponse()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async setNote(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("orderId", ParseUUIDPipe) orderId: string, @Body() body: SetMerchantNoteDto): Promise<void> {
    await this.stores.assertOpen();
    await this.flow.setNote(caller.workspaceId!, orderId, body, user.id);
  }

  @Put(":orderId")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "orders_edit",
    summary: "Change an order's quantities or address",
    description: "Until it ships. A quantity of 0 takes the line away; at least one line stays. Totals are worked out again from the order's own prices, and an approved order's stock follows. The shopper is emailed. Writes an audit event.",
  })
  @ApiNoContentResponse()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `lines` (`empty`), `lines.{n}.id` (`unknown`), `address` (`not_taken`: a pick-up), or `address.{field}`." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`order_not_editable\`: it shipped or ended; \`not_enough_stock\`: an approved order needs more than is left; ${notSetUp}` })
  async edit(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("orderId", ParseUUIDPipe) orderId: string, @Body() body: EditOrderDto): Promise<void> {
    await this.stores.assertOpen();
    await this.edits.edit(caller.workspaceId!, orderId, body, user.id);
  }
}
