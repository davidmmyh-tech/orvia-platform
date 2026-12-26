import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiPaymentRequiredResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { AccountAccess, CurrentMember, DuringDeletion, type Membership, WhenSuspended } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ChangeChoiceDto, ChangeQuoteDto, ChangeQuotes, ScheduleChangeDto, StartSubscriptionDto, SubscriptionChoiceDto, SubscriptionDto, SubscriptionQuoteDto, Subscriptions, SubscriptionStateDto } from "@/modules/core/billing/billing.module";

const stateInvalid = "`subscription_state_invalid`: not allowed in the subscription's state.";

/** The account's plan (subscriptions-and-payments.md). Everyone in the account sees it; the owner, who pays, changes it. */
@ApiTags("billing")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId/subscription")
export class SubscriptionController {
  constructor(
    private readonly subscriptions: Subscriptions,
    private readonly changes: ChangeQuotes,
  ) {}

  @Get()
  @AccountAccess("member")
  @DuringDeletion()
  @ApiOperation({ operationId: "subscriptions_get", summary: "The account's plan", description: "Every member, read-only; also while the account is suspended or being deleted. The live subscription, else the last that ended, with whether new subscriptions are open." })
  @ApiDataResponse(SubscriptionStateDto)
  get(@CurrentMember() caller: Membership): Promise<SubscriptionStateDto> {
    return this.subscriptions.state(caller.accountId);
  }

  @Post("quote")
  @HttpCode(HttpStatus.OK)
  @AccountAccess("member")
  @WhenSuspended()
  @ApiOperation({
    operationId: "subscriptions_quote",
    summary: "What a first purchase would charge",
    description:
      "Every member; nothing is charged or changed. The plan and the slots asked for as one total, each slot with the workspace it is for, what one slot of each kind costs for the period, and which workspaces in use keep their place: with fewer places than workspaces, those in `keepWorkspaceIds` first, then the oldest.",
  })
  @ApiDataResponse(SubscriptionQuoteDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`package_unavailable`; `line_unavailable`: a slot was asked for that is not sold, or that a package with no bound on workspaces has no use for." })
  quote(@CurrentMember() caller: Membership, @Body() body: SubscriptionChoiceDto): Promise<SubscriptionQuoteDto> {
    return this.subscriptions.quote(caller.accountId, body);
  }

  @Post("change-quote")
  @HttpCode(HttpStatus.OK)
  @AccountAccess("member")
  @WhenSuspended()
  @ApiOperation({
    operationId: "subscriptions_quoteChange",
    summary: "What changing a live plan would come to",
    description:
      "Every member; nothing is charged or changed. Extra workspaces and websites are paid today for the days left; the package, the period and the extra credits count from the next period, whose payment is quoted with everything in it. The owner makes the changes with `lines_buy`, `subscriptions_scheduleChange` and `lines_setNextCredits`.",
  })
  @ApiDataResponse(ChangeQuoteDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`add_ons_closed`, `sites_closed`: more was asked for while they are off." })
  @ApiConflictResponse({ type: ErrorResponse, description: `${stateInvalid} No paid period, set to end, or the next period's payment is opened. \`package_unavailable\`; \`line_unavailable\`: a slot that cannot be bought now.` })
  quoteChange(@CurrentMember() caller: Membership, @Body() body: ChangeChoiceDto): Promise<ChangeQuoteDto> {
    return this.changes.quote(caller.accountId, body);
  }

  @Post()
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({
    operationId: "subscriptions_start",
    summary: "Subscribe and pay",
    description:
      "The owner only. Price and currency come from the price list, never the request. With the simulator the payment is confirmed in this request and the answer is `active`, labelled `simulated`. The same `startKey` again answers the same subscription. `lines` adds slots to the same payment (`subscriptions_quote` says what it comes to); when the payment is confirmed, workspaces beyond what the plan and the slots make room for are locked, and nothing is deleted.",
  })
  @ApiDataResponse(SubscriptionDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`subscription_exists` (one live per account), `package_unavailable` (not active, or the period is not sold), `line_unavailable` (a slot asked for that cannot be bought)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`add_ons_closed`: slots were asked for while lines are off; `forbidden` (not the owner)." })
  @ApiPaymentRequiredResponse({ type: ErrorResponse, description: "`payment_failed`: nothing was charged and the subscription ended; start again with a new `startKey`." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`payments_unavailable`: the payments provider is off, or down." })
  start(@CurrentMember() caller: Membership, @Body() body: StartSubscriptionDto): Promise<SubscriptionDto> {
    return this.subscriptions.start(caller.accountId, body);
  }

  @Post("cancel-payment")
  @HttpCode(200)
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({
    operationId: "subscriptions_cancelPayment",
    summary: "Give up on a first payment still waiting",
    description:
      "The owner only, while the subscription is `pending_payment`. Closes the provider's page first, so nothing can be paid on it, then ends the subscription (`canceled`, `payment_failed`) and nothing is charged; the owner can subscribe again at once. Paid just before, the payment is kept and the answer is the subscription `active`.",
  })
  @ApiDataResponse(SubscriptionDto)
  @ApiConflictResponse({ type: ErrorResponse, description: `${stateInvalid} No first payment is waiting, or its provider is still completing it.` })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`payments_unavailable`: the provider could not be reached, or is no longer configured; nothing changed." })
  cancelPayment(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<SubscriptionDto> {
    return this.subscriptions.cancelFirstPayment(caller.accountId, user.id);
  }

  @Put("scheduled-change")
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({ operationId: "subscriptions_scheduleChange", summary: "Change the plan from the next renewal", description: "The owner only, while active, not ending, and before the next period is paid. Replaces an earlier change; choosing the current package and period clears it. No proration." })
  @ApiDataResponse(SubscriptionDto)
  @ApiConflictResponse({ type: ErrorResponse, description: `\`package_unavailable\`, ${stateInvalid}` })
  scheduleChange(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: ScheduleChangeDto): Promise<SubscriptionDto> {
    return this.subscriptions.scheduleChange(caller.accountId, user.id, body);
  }

  @Delete("scheduled-change")
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({ operationId: "subscriptions_clearScheduledChange", summary: "Keep the current plan at renewal", description: "The owner only." })
  @ApiDataResponse(SubscriptionDto)
  @ApiConflictResponse({ type: ErrorResponse, description: stateInvalid })
  clearScheduledChange(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<SubscriptionDto> {
    return this.subscriptions.clearScheduledChange(caller.accountId, user.id);
  }

  @Post("cancel")
  @HttpCode(200)
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({ operationId: "subscriptions_cancel", summary: "End the plan when its paid period ends", description: "The owner only, while active and before the next period is paid. It stays active until then; clears any scheduled change. Nothing is refunded." })
  @ApiDataResponse(SubscriptionDto)
  @ApiConflictResponse({ type: ErrorResponse, description: stateInvalid })
  cancel(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<SubscriptionDto> {
    return this.subscriptions.cancel(caller.accountId, user.id);
  }

  @Post("resume")
  @HttpCode(200)
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({ operationId: "subscriptions_resume", summary: "Keep renewing", description: "The owner only, before the period ends: undoes cancel." })
  @ApiDataResponse(SubscriptionDto)
  @ApiConflictResponse({ type: ErrorResponse, description: stateInvalid })
  resume(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<SubscriptionDto> {
    return this.subscriptions.resume(caller.accountId, user.id);
  }

  @Post("next-period")
  @HttpCode(200)
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({
    operationId: "subscriptions_payNext",
    summary: "Pay for the next period",
    description:
      "The owner only, at any time while active and not ending. Nothing renews by itself: unpaid when the period ends, the plan ends. Charges the renewal as `lines_get` shows it (the plan to renew into and every slot that renews); paid, it starts when the current period ends, and `nextPeriod` is `paid`. With the simulator the payment is confirmed in this request; a real provider answers `nextPeriod: pending` with a `checkoutUrl`. While one is pending, calling again answers it again rather than paying twice.",
  })
  @ApiDataResponse(SubscriptionDto)
  @ApiConflictResponse({ type: ErrorResponse, description: `\`package_unavailable\`: the plan is no longer offered and has no replacement, so it ends with its period; ${stateInvalid} The next period may already be paid.` })
  @ApiPaymentRequiredResponse({ type: ErrorResponse, description: "`payment_failed`: nothing was charged; try again." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`payments_unavailable`: the payments provider is off, or down." })
  payNext(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<SubscriptionDto> {
    return this.subscriptions.payNext(caller.accountId, user.id);
  }
}
