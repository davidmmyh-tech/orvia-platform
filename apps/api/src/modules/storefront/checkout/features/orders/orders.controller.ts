/** Placing an order and reading it back, for the stores app (docs/features/commerce/checkout.md). */
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiHeader, ApiNotFoundResponse, ApiOperation, ApiSecurity, ApiServiceUnavailableResponse, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CART_TOKEN_HEADER, INTERNAL_KEY_SCHEME, STORE_ID_HEADER, TOUCH_HEADER } from "@/common/security/internal-key";
import { type CartKey, OnlinePayments, Orders, ORDERS_PER_IP_HOUR, OrderSummaryDto, OrderTokenQueryDto, PlacedOrderDto, PlaceOrderDto } from "@/modules/core/commerce/commerce.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { CartKeyOf, CurrentStore, TouchOf } from "@/modules/storefront/access/access.module";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
@Controller("storefront/orders")
export class OrdersController {
  constructor(
    private readonly orders: Orders,
    private readonly payments: OnlinePayments,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: ORDERS_PER_IP_HOUR, ttl: 60 * 60 * 1000 } })
  @ApiHeader({ name: CART_TOKEN_HEADER, required: false, description: "The token in the shopper's cart cookie. Not read while a shopper is signed in: their account's cart is placed." })
  @ApiHeader({ name: TOUCH_HEADER, required: false, description: "Where the shopper came from, from the store host's cookie. The order is credited to it, else to what the cart was filled from, within 7 days." })
  @ApiOperation({
    operationId: "storefront_placeOrder",
    summary: "Place the shopper's cart as an order",
    description:
      "The sites app only. Prices the cart again: a total that is not `expectedTotal` places nothing. Lines that cannot be bought are left out; fewer left counts what is left. With cash: reserves nothing; the order starts as `received` and the cart is emptied. Paid online (`payment`): the order waits as `awaiting_payment` with its stock held for 30 minutes, the cart stays until it is paid, and `payUrl` is the gateway's page; when the gateway cannot start, the order ends at once and the answer is `store_payment_unavailable`. The same `key` within a day answers the same order. Limited per shopper and store (10 an hour), and per phone and per email in the store (5 a day).",
  })
  @ApiDataResponse(PlacedOrderDto)
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: "`validation_failed`: details name `shopper.name` (`required`), `shopper.phone` or `shopper.email` (`invalid`), `address.{field}` (`required`, `unknown`, `too_long`), `channel` (`not_offered`: the store has no number for chat), or `payment` (`not_offered`: no working gateway; `not_with_chat`).",
  })
  @ApiConflictResponse({
    type: ErrorResponse,
    description: "`order_total_changed` (read the cart again for the new total), `checkout_blocked` (details: `cart` with `empty` or `nothing_available`), `shipping_way_unavailable`, `discount_used_up` (the last use went to another order; read the cart again), `discount_already_used` (a code once per shopper this phone used: take it out), `store_not_open`, `not_enough_stock` (paying online holds the stock now, and there is not enough).",
  })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`store_payment_unavailable`: the gateway could not start the payment; the order ended and the cart is still there to pay another way." })
  place(@CurrentStore() scope: StoreScope, @CartKeyOf() token: CartKey, @TouchOf() touch: string | undefined, @Body() body: PlaceOrderDto): Promise<PlacedOrderDto> {
    return this.orders.place(scope, token, body, touch);
  }

  @Post(":reference/payment-check")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60 * 1000 } })
  @ApiOperation({
    operationId: "storefront_checkOrderPayment",
    summary: "Ask the gateway about an order's payment, then read the order",
    description: "The sites app only, when the shopper comes back from the gateway's page. Asks the store's gateway where the payment stands, as its message would say, and answers the order. The shopper's return itself marks nothing.",
  })
  @ApiDataResponse(OrderSummaryDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async checkPayment(@CurrentStore() scope: StoreScope, @Param("reference") reference: string, @Query() query: OrderTokenQueryDto): Promise<OrderSummaryDto> {
    await this.payments.check(scope.storeId, reference, query.token);
    return this.orders.summary(scope, reference, query.token);
  }

  @Get(":reference")
  @ApiOperation({ operationId: "storefront_order", summary: "An order, to whoever holds its link", description: "The sites app only, for the confirmation page. The secret from the order's link opens it; without it the order does not exist." })
  @ApiDataResponse(OrderSummaryDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  order(@CurrentStore() scope: StoreScope, @Param("reference") reference: string, @Query() query: OrderTokenQueryDto): Promise<OrderSummaryDto> {
    return this.orders.summary(scope, reference, query.token);
  }
}
