import { Controller, Get, Param, ParseUUIDPipe } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { AccountBillingDto, BillingRecords, Lines, LinesDto } from "@/modules/core/billing/billing.module";
import { StaffOnly } from "@/modules/admin/auth/auth.module";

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
  @ApiOperation({ operationId: "customerAccounts_getBilling", summary: "An account's billing", description: "Read-only: subscription, paid periods with their locked terms, payments and refund requests." })
  @ApiDataResponse(AccountBillingDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  get(@Param("accountId", ParseUUIDPipe) accountId: string): Promise<AccountBillingDto> {
    return this.records.account(accountId);
  }
}
