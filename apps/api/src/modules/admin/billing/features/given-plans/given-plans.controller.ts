import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { AccountBillingDto, BillingRecords, EndGivenPlanDto, GivenPlans, GivePlanDto, SubscriptionChoiceDto, SubscriptionQuoteDto } from "@/modules/core/billing/billing.module";

/** A plan staff give an account, free, from its admin page (given-plans.md). Staff admins. */
@ApiTags("billing", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
@StaffOnly("admin")
@Controller("customer-accounts/:accountId/given-plan")
export class GivenPlansController {
  constructor(
    private readonly plans: GivenPlans,
    private readonly records: BillingRecords,
  ) {}

  @Post("quote")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "customerAccounts_quoteGivenPlan",
    summary: "What a plan would cost the owner",
    description: "Nothing is given or changed. The same answer the owner gets before buying (`subscriptions_quote`): the normal price line by line, what can be added, and which workspaces in use keep their place.",
  })
  @ApiDataResponse(SubscriptionQuoteDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; `csrf_invalid`; `sites_closed`: websites were asked for while they are off." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`package_unavailable`; `line_unavailable`: something was added that is not sold with this package." })
  quote(@Param("accountId", ParseUUIDPipe) accountId: string, @Body() body: SubscriptionChoiceDto): Promise<SubscriptionQuoteDto> {
    return this.plans.quote(accountId, body);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "customerAccounts_givePlan",
    summary: "Give the account a plan",
    description:
      "Free, and running at once: a package on sale, for a period it sells, with the extra workspaces, websites and monthly credits an owner could add. Nothing is charged, no receipt is made and no payment is listed. When the period ends the owner pays the normal price to keep it, reminded as always, or it ends. The owner is told by email, with `message` if given. Recorded as `account.plan_given` with the reason. The same `startKey` again gives nothing more.",
  })
  @ApiDataResponse(AccountBillingDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; `csrf_invalid`; `account_pending_deletion`; `add_ons_closed`, `sites_closed`: something was added that is off." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`subscription_exists`: the account has a live plan, or one waiting for its first payment; `package_unavailable`; `line_unavailable`." })
  async give(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Body() body: GivePlanDto): Promise<AccountBillingDto> {
    await this.plans.give(accountId, body, staff.id);
    return this.records.account(accountId);
  }

  @Post("end")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "customerAccounts_endGivenPlan",
    summary: "End a plan staff gave",
    description: "At once, before its period is over: the account is as when any plan ends, and nothing is deleted. The owner is told by email that it ended, never the reason. Recorded as `account.plan_ended` with the reason.",
  })
  @ApiDataResponse(AccountBillingDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; or `csrf_invalid`." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`subscription_state_invalid`: no given period is running, or the owner has paid, or opened a payment, for the next one." })
  async end(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Body() body: EndGivenPlanDto): Promise<AccountBillingDto> {
    await this.plans.end(accountId, body.reason, staff.id);
    return this.records.account(accountId);
  }
}
