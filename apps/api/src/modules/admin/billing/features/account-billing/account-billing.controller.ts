import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { AccountBillingDto, BillingRecords, Lines, LinesDto, SetBillingCountryDto } from "@/modules/core/billing/billing.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";

/** One account's billing, on its admin page (subscriptions-and-payments.md, Routes). Staff admins. */
@ApiTags("billing", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin." })
@StaffOnly("admin")
@Controller("customer-accounts/:accountId")
export class AccountBillingController {
  constructor(
    private readonly records: BillingRecords,
    private readonly lines: Lines,
  ) {}

  @Get("lines")
  @ApiOperation({
    operationId: "customerAccounts_getLines",
    summary: "An account's slots and next renewal",
    description: "Read-only, as the owner sees it (renewing-lines.md): the paid slots and the workspace that uses each, what the plan covers, the next renewal line by line, and the locked workspaces.",
  })
  @ApiDataResponse(LinesDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async getLines(@Param("accountId", ParseUUIDPipe) accountId: string): Promise<LinesDto> {
    await this.records.account(accountId);
    return this.lines.list(accountId);
  }

  @Get("billing")
  @ApiOperation({ operationId: "customerAccounts_getBilling", summary: "An account's billing", description: "Read-only: subscription, paid periods with their locked terms, payments, saved cards (brand and last digits only) and refund requests." })
  @ApiDataResponse(AccountBillingDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  get(@Param("accountId", ParseUUIDPipe) accountId: string): Promise<AccountBillingDto> {
    return this.records.account(accountId);
  }

  @Put("billing-country")
  @ApiOperation({
    operationId: "customerAccounts_setBillingCountry",
    summary: "Change the billing country",
    description: "With a reason. The paid period keeps its region; the next renewal uses the new one (currency, price, payment slot, and a saved card from that slot). Recorded as `account.billing_country_changed`.",
  })
  @ApiDataResponse(AccountBillingDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`country`, `reason`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  setBillingCountry(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Body() body: SetBillingCountryDto): Promise<AccountBillingDto> {
    return this.records.setBillingCountry(accountId, staff.id, body.country, body.reason);
  }
}
