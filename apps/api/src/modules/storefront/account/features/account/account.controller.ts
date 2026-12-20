/** A shopper's account in a store, for the sites app (docs/features/commerce/shopper-accounts.md). */
import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiHeader, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiSecurity, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { Request } from "express";
import { Throttle } from "@nestjs/throttler";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CART_TOKEN_HEADER, INTERNAL_KEY_SCHEME, SHOPPER_SESSION_HEADER, STORE_ID_HEADER } from "@/common/security/internal-key";
import { AskCodeDto, SaveAddressDto, type Shopper, ShopperAccountDto, ShopperAccounts, SignedInDto, SignInDto } from "@/modules/core/commerce/commerce.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { CurrentShopper, CurrentStore } from "@/modules/storefront/access/access.module";



const signedOut = () => new AppException(ErrorCode.shopper_signed_out, HttpStatus.UNAUTHORIZED, "No shopper is signed in to this store");
const signedIn = (shopper: Shopper | null): Shopper => {
  if (!shopper) throw signedOut();
  return shopper;
};

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiHeader({ name: SHOPPER_SESSION_HEADER, required: false, description: "The token in the shopper's account cookie on the store's host. A session of another store's account is nobody here." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong. `shopper_signed_out`: the route needs a signed-in shopper of this store." })
@Controller("storefront/account")
export class AccountController {
  constructor(private readonly accounts: ShopperAccounts) {}

  @Post("code")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    operationId: "storefront_askSignInCode",
    summary: "Send a sign-in code to an email",
    description: "The sites app only. Sends a 6-digit code for 10 minutes, as the store's message, in `language`; a new one replaces the last. Answered the same whether the email has an account here or not. Counted per store and email, per shopper's address and per store, by the hour.",
  })
  @ApiNoContentResponse({ description: "The code is on its way." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `email` (`invalid`)." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_open`: the store is not public now." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`: too many codes asked; wait." })
  async askCode(@CurrentStore() scope: StoreScope, @Req() request: Request, @Body() body: AskCodeDto): Promise<void> {
    await this.accounts.askCode(scope, body, request.storefront?.shopperIp ?? null);
  }

  @Post("session")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiHeader({ name: CART_TOKEN_HEADER, required: false, description: "The shopper's guest cart: it joins the account's cart." })
  @ApiOperation({
    operationId: "storefront_signIn",
    summary: "Sign in with the code",
    description: "The sites app only. The code works once, for 10 minutes and 5 tries. Makes the account the first time. The guest cart joins the account's: the same lines add up, as far as the stock goes. Answers the session's token for the account's cookie.",
  })
  @ApiDataResponse(SignedInDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`shopper_code_invalid`: wrong, used, too old or never sent; details name `code`." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  signIn(@CurrentStore() scope: StoreScope, @Headers(CART_TOKEN_HEADER) cart: string | undefined, @Body() body: SignInDto): Promise<SignedInDto> {
    return this.accounts.signIn(scope, body, cart);
  }

  @Delete("session")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "storefront_signOut", summary: "Sign out", description: "The sites app only. Ends this session; answered the same with none." })
  @ApiNoContentResponse({ description: "Signed out." })
  async signOut(@Headers(SHOPPER_SESSION_HEADER) token: string | undefined): Promise<void> {
    await this.accounts.signOut(token);
  }

  @Get()
  @ApiOperation({ operationId: "storefront_account", summary: "The signed-in shopper's account", description: "The sites app only. The email, the saved addresses, and the store's orders placed with the email, as a guest too: the newest 50." })
  @ApiDataResponse(ShopperAccountDto)
  get(@CurrentStore() scope: StoreScope, @CurrentShopper() shopper: Shopper | null): Promise<ShopperAccountDto> {
    return this.accounts.view(scope, signedIn(shopper));
  }

  @Post("addresses")
  @ApiOperation({ operationId: "storefront_saveAddress", summary: "Save an address", description: "The sites app only. Checked as the checkout checks one. Up to 10." })
  @ApiDataResponse(ShopperAccountDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `address.{field}` (`required`, `unknown`, `too_long`) or `address` (`too_many`)." })
  saveAddress(@CurrentStore() scope: StoreScope, @CurrentShopper() shopper: Shopper | null, @Body() body: SaveAddressDto): Promise<ShopperAccountDto> {
    return this.accounts.saveAddress(scope, signedIn(shopper), body);
  }

  @Delete("addresses/:addressId")
  @ApiOperation({ operationId: "storefront_removeAddress", summary: "Remove a saved address", description: "The sites app only." })
  @ApiDataResponse(ShopperAccountDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such address in this account." })
  removeAddress(@CurrentStore() scope: StoreScope, @CurrentShopper() shopper: Shopper | null, @Param("addressId", ParseUUIDPipe) addressId: string): Promise<ShopperAccountDto> {
    return this.accounts.removeAddress(scope, signedIn(shopper), addressId);
  }

  @Get("export")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ operationId: "storefront_exportAccount", summary: "Everything the store keeps about the signed-in shopper", description: "The sites app only, to hand the shopper as a file: the account, its addresses and the store's orders placed with the email, as placed." })
  @ApiOkResponse({ description: "`{ data: { account, addresses, orders } }`." })
  exportOf(@CurrentStore() scope: StoreScope, @CurrentShopper() shopper: Shopper | null): Promise<Record<string, unknown>> {
    return this.accounts.exportOf(scope, signedIn(shopper));
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "storefront_deleteAccount", summary: "Delete the signed-in shopper's account", description: "The sites app only. The account, its addresses, its cart and every session go at once. The store's orders stay, as they were placed, under their own rule." })
  @ApiNoContentResponse({ description: "Deleted." })
  async remove(@CurrentStore() scope: StoreScope, @CurrentShopper() shopper: Shopper | null): Promise<void> {
    await this.accounts.remove(scope, signedIn(shopper));
  }
}
