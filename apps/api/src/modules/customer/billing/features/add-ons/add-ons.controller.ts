import { Body, Controller, Get, HttpStatus, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiPaymentRequiredResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { AccountAccess, CurrentMember, DuringDeletion, type Membership } from "../../../accounts/accounts.module";
import { AddOnPurchaseDto, AddOnsDto, BuyAddOnDto } from "../../domain/billing.dto";
import { AddOns } from "../../domain/add-ons";

/** Add-ons (add-ons-and-credits.md): more people, workspaces or AI credits, on top of the plan, for good. */
@ApiTags("billing")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId/add-ons")
export class AddOnsController {
  constructor(private readonly addOns: AddOns) {}

  @Get()
  @AccountAccess("member")
  @DuringDeletion()
  @ApiOperation({ operationId: "addOns_list", summary: "Add-ons bought, and what can be bought", description: "Every member, read-only. Each add-on with its price in the account's region now, or why it cannot be bought (no plan, unlimited, not sold)." })
  @ApiDataResponse(AddOnsDto)
  list(@CurrentMember() caller: Membership): Promise<AddOnsDto> {
    return this.addOns.list(caller.accountId);
  }

  @Post()
  @AccountAccess("owner")
  @ApiOperation({
    operationId: "addOns_buy",
    summary: "Buy an add-on",
    description:
      "The owner only. Price, currency and payment slot come from the account's billing country, never the request; the total is quantity × the unit price now. With the simulator the payment is confirmed in this request and the add-on counts at once. The same `purchaseKey` again answers the same purchase.",
  })
  @ApiDataResponse(AddOnPurchaseDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`add_ons_closed` (flag add_ons off); `forbidden` (not the owner)." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`add_on_unavailable`: no plan, the feature is unlimited for the account, or no price (or pack size) in its region." })
  @ApiPaymentRequiredResponse({ type: ErrorResponse, description: "`payment_failed` or `card_region_mismatch`: nothing was charged or added; try again with a new `purchaseKey`." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`payments_unavailable`: the region's payment slot is off, or its provider is down." })
  buy(@CurrentMember() caller: Membership, @Body() body: BuyAddOnDto): Promise<AddOnPurchaseDto> {
    return this.addOns.buy(caller.accountId, body);
  }
}
