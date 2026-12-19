import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiPaymentRequiredResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { AccountAccess, CurrentMember, DuringDeletion, type Membership } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { BuyLineDto, LinePurchaseDto, Lines, LinesDto, LineUses, SetRenewalListDto, SetWebsiteDto } from "@/modules/core/billing/billing.module";

/** Renewing lines (renewing-lines.md): paid slots for extra workspaces and for websites, renewed with the plan. */
@ApiTags("billing")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId")
export class LinesController {
  constructor(
    private readonly lines: Lines,
    private readonly uses: LineUses,
  ) {}

  @Get("lines")
  @AccountAccess("member")
  @DuringDeletion()
  @ApiOperation({
    operationId: "lines_list",
    summary: "Paid slots, and what one more costs",
    description: "Every member, read-only. Each slot with the workspace using it by name (or free), and each kind of line with its monthly price in the account's region and the charge for the days left of the paid period, or why it cannot be bought.",
  })
  @ApiDataResponse(LinesDto)
  list(@CurrentMember() caller: Membership): Promise<LinesDto> {
    return this.lines.list(caller.accountId);
  }

  @Post("lines")
  @AccountAccess("owner")
  @ApiOperation({
    operationId: "lines_buy",
    summary: "Buy one slot",
    description:
      "The owner only. One slot, charged for the days left of the paid period at the region's monthly price now (rounded up); it then renews with the plan. Price, currency and payment slot come from the account, never the request. With the simulator the payment is confirmed in this request and the slot counts at once. The same `purchaseKey` again answers the same purchase.",
  })
  @ApiDataResponse(LinePurchaseDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`add_ons_closed` (flag add_ons off); `forbidden` (not the owner)." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`line_unavailable`: no paying subscription (a trial buys nothing), a renewal is failing, the subscription is set to end, the plan has no bound on workspaces, or no price in the region." })
  @ApiPaymentRequiredResponse({ type: ErrorResponse, description: "`payment_failed` or `card_region_mismatch`: nothing was charged or added; try again with a new `purchaseKey`." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`payments_unavailable`: the region's payment slot is off, or its provider is down." })
  buy(@CurrentMember() caller: Membership, @Body() body: BuyLineDto): Promise<LinePurchaseDto> {
    return this.lines.buy(caller.accountId, body);
  }

  @Put("renewal-list")
  @AccountAccess("owner")
  @ApiOperation({
    operationId: "lines_setRenewalList",
    summary: "Choose what renews",
    description: "The owner only. Which workspaces stay at the next renewal, which keep their website, and how many free slots renew. Nothing changes until the renewal: then a workspace let go is locked and its slot is not charged. Workspaces left out keep their tick. Answers the list with the renewal as it now stands.",
  })
  @ApiDataResponse(LinesDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (not the owner)." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no live subscription, or a workspace that is not in use in this account." })
  async setRenewalList(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SetRenewalListDto): Promise<LinesDto> {
    await this.uses.setRenewalList(caller.accountId, body, user.id);
    return this.lines.list(caller.accountId);
  }

  @Put("workspaces/:workspaceId/website")
  @AccountAccess("owner")
  @ApiOperation({
    operationId: "lines_setWebsite",
    summary: "Switch a workspace's website on or off",
    description: "The owner only. On takes a free website place: one the plan covers, or a paid slot. Off frees the place at once. Until stores exist the switch only holds the place. Answers the list.",
  })
  @ApiDataResponse(LinesDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`website_not_paid`: no website place is free; `plan_required`: no paying subscription (a trial builds, it does not publish); `workspace_locked`; `forbidden` (not the owner)." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such workspace in this account." })
  async setWebsite(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("workspaceId", ParseUUIDPipe) workspaceId: string, @Body() body: SetWebsiteDto): Promise<LinesDto> {
    await this.uses.setWebsite(caller.accountId, workspaceId, body.on, user.id);
    return this.lines.list(caller.accountId);
  }

  @Post("workspaces/:workspaceId/unlock")
  @HttpCode(HttpStatus.OK)
  @AccountAccess("owner")
  @ApiOperation({
    operationId: "lines_unlockWorkspace",
    summary: "Unlock a workspace",
    description: "The owner only. Takes a free workspace place: one the plan covers, or a paid slot. A workspace that is not locked is left as it is. Answers the list.",
  })
  @ApiDataResponse(LinesDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`limit_reached`: no workspace place is free (buy a slot first); `plan_required`; `forbidden` (not the owner)." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such workspace in this account." })
  async unlock(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("workspaceId", ParseUUIDPipe) workspaceId: string): Promise<LinesDto> {
    await this.uses.unlock(caller.accountId, workspaceId, user.id);
    return this.lines.list(caller.accountId);
  }
}
