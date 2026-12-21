/** A shopper's cart, for the stores app (docs/features/commerce/checkout.md). */
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiHeader, ApiNotFoundResponse, ApiOperation, ApiSecurity, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CART_TOKEN_HEADER, INTERNAL_KEY_SCHEME, STORE_ID_HEADER, TOUCH_HEADER } from "@/common/security/internal-key";
import { AddToCartDto, ApplyCodeDto, CART_CHANGES_PER_MINUTE, CartDto, type CartKey, CartQueryDto, Carts, ChangeCartLineDto } from "@/modules/core/commerce/commerce.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { CartKeyOf, CurrentStore, TouchOf } from "@/modules/storefront/access/access.module";

const notOpen = "`store_not_open`: the store is not public now (a draft, unavailable, suspended, or publishing closed).";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiHeader({ name: CART_TOKEN_HEADER, required: false, description: "The token in the shopper's cart cookie on the store's host. Left out, or of another store's cart: the empty cart. Not read while a shopper is signed in (`x-orvistra-shopper`): their account's cart is used." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
@Controller("storefront/cart")
export class CartController {
  constructor(private readonly carts: Carts) {}

  @Get()
  @ApiOperation({
    operationId: "storefront_cart",
    summary: "The shopper's cart, priced now",
    description: "The sites app only. Every line with what it counts for now, the ways that reach `zone` priced for this cart, the chosen one and the total. Nothing is made: no cart is the empty cart.",
  })
  @ApiDataResponse(CartDto)
  get(@CurrentStore() scope: StoreScope, @CartKeyOf() token: CartKey, @Query() query: CartQueryDto): Promise<CartDto> {
    return this.carts.view(scope, token, query);
  }

  @Post("lines")
  @ApiHeader({ name: TOUCH_HEADER, required: false, description: "Where the shopper came from, from the store host's cookie. Kept with the cart, for its order." })
  @Throttle({ default: { limit: CART_CHANGES_PER_MINUTE, ttl: 60_000 } })
  @ApiOperation({
    operationId: "storefront_addToCart",
    summary: "Add a variant to the shopper's cart",
    description: "The sites app only. Makes the cart on the first add and answers its `token` once. The same variant with the same answers adds to its line. Up to the variant's stock; reserves nothing.",
  })
  @ApiDataResponse(CartDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `answers.{fieldId}` (`required`, `too_long`), `quantity` (`too_many`) or `lines` (`too_many`)." })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`product_unavailable\` (not on the store, or none can be bought), \`not_enough_stock\`, ${notOpen}` })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  add(@CurrentStore() scope: StoreScope, @CartKeyOf() token: CartKey, @TouchOf() touch: string | undefined, @Body() body: AddToCartDto): Promise<CartDto> {
    return this.carts.add(scope, token, body, touch);
  }

  @Patch("lines/:lineId")
  @Throttle({ default: { limit: CART_CHANGES_PER_MINUTE, ttl: 60_000 } })
  @ApiOperation({ operationId: "storefront_changeCartLine", summary: "Change how many of a line, or remove it", description: "The sites app only. 0 removes the line. A larger number only as far as the stock goes." })
  @ApiDataResponse(CartDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such line in the shopper's cart." })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`product_unavailable\`, \`not_enough_stock\`, ${notOpen}` })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  change(@CurrentStore() scope: StoreScope, @CartKeyOf() token: CartKey, @Param("lineId", ParseUUIDPipe) lineId: string, @Body() body: ChangeCartLineDto, @Query() query: CartQueryDto): Promise<CartDto> {
    return this.carts.change(scope, token, lineId, body.quantity, query);
  }

  @Put("code")
  @Throttle({ default: { limit: CART_CHANGES_PER_MINUTE, ttl: 60_000 } })
  @ApiOperation({
    operationId: "storefront_applyCode",
    summary: "Put a discount code in the shopper's cart",
    description: "The sites app only. Kept upper case; it replaces the code there. Only a code a running discount has, with uses left. Whether it is the discount applied is the cart's `code.state`: only the one that saves the most applies.",
  })
  @ApiDataResponse(CartDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the shopper has no cart." })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`discount_code_unknown\` (no running discount has it), \`discount_used_up\`, ${notOpen}` })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  applyCode(@CurrentStore() scope: StoreScope, @CartKeyOf() token: CartKey, @Body() body: ApplyCodeDto, @Query() query: CartQueryDto): Promise<CartDto> {
    return this.carts.applyCode(scope, token, body.code, query);
  }

  @Delete("code")
  @ApiOperation({ operationId: "storefront_removeCode", summary: "Take the code out of the shopper's cart", description: "The sites app only." })
  @ApiDataResponse(CartDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the shopper has no cart." })
  removeCode(@CurrentStore() scope: StoreScope, @CartKeyOf() token: CartKey, @Query() query: CartQueryDto): Promise<CartDto> {
    return this.carts.removeCode(scope, token, query);
  }
}
