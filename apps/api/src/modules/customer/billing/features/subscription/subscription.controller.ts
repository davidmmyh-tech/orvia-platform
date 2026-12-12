import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiOperation, ApiPaymentRequiredResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { AccountAccess, CurrentMember, DuringDeletion, type Membership, WhenSuspended } from "../../../accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "../../../auth/auth.module";
import { ScheduleChangeDto, StartSubscriptionDto, SubscriptionDto, SubscriptionStateDto } from "../../domain/billing.dto";
import { Subscriptions } from "../../domain/subscriptions";

const stateInvalid = "`subscription_state_invalid`: not allowed in the subscription's state.";

/** The account's plan (subscriptions-and-payments.md). Everyone in the account sees it; the owner, who pays, changes it. */
@ApiTags("billing")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId/subscription")
export class SubscriptionController {
  constructor(private readonly subscriptions: Subscriptions) {}

  @Get()
  @AccountAccess("member")
  @DuringDeletion()
  @ApiOperation({ operationId: "subscriptions_get", summary: "The account's plan", description: "Every member, read-only; also while the account is suspended or being deleted. The live subscription, else the last that ended, with the account's region and whether new subscriptions are open." })
  @ApiDataResponse(SubscriptionStateDto)
  get(@CurrentMember() caller: Membership): Promise<SubscriptionStateDto> {
    return this.subscriptions.state(caller.accountId);
  }

  @Post()
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({
    operationId: "subscriptions_start",
    summary: "Subscribe and pay",
    description:
      "The owner only. Price, currency and payment slot come from the account's billing country, never the request. With the simulator the payment is confirmed in this request and the answer is `active`, labelled `simulated`. The same `startKey` again answers the same subscription.",
  })
  @ApiDataResponse(SubscriptionDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`subscription_exists` (one live per account), `package_unavailable` (not active, or the period is not sold in the region)." })
  @ApiPaymentRequiredResponse({ type: ErrorResponse, description: "`payment_failed` or `card_region_mismatch`: nothing was charged and the subscription ended; start again with a new `startKey`." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`payments_unavailable`: the region's payment slot is off, or its provider is down." })
  start(@CurrentMember() caller: Membership, @Body() body: StartSubscriptionDto): Promise<SubscriptionDto> {
    return this.subscriptions.start(caller.accountId, body);
  }

  @Put("scheduled-change")
  @AccountAccess("owner")
  @WhenSuspended()
  @ApiOperation({ operationId: "subscriptions_scheduleChange", summary: "Change the plan from the next renewal", description: "The owner only, while active and not ending. Replaces an earlier change; choosing the current package and period clears it. No proration." })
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
  @ApiOperation({ operationId: "subscriptions_cancel", summary: "End the plan when its paid period ends", description: "The owner only, while active. It stays active until then; clears any scheduled change. Nothing is refunded." })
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
}
