import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { CustomerAccountDetailDto, CustomerAccountPageDto, CustomerAccountQueryDto, CustomerOverviewDto, SuspendAccountDto } from "../../domain/customer-account.dto";
import { AccountDeletions } from "@/modules/core/accounts/accounts.module";
import { CustomerAccounts } from "../../domain/customer-accounts";

/** Staff admins see customer accounts (admin-views-bounces-and-recovery.md). Editors cannot. */
@ApiTags("users", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("customer-accounts")
export class CustomerAccountsController {
  constructor(
    private readonly accounts: CustomerAccounts,
    private readonly deletions: AccountDeletions,
  ) {}

  @Get("overview")
  @ApiOperation({ operationId: "customerAccounts_overview", summary: "Customer numbers", description: "Staff admins. Per day for the last 30 days, and totals now." })
  @ApiDataResponse(CustomerOverviewDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: editors cannot." })
  overview(): Promise<CustomerOverviewDto> {
    return this.accounts.overview();
  }

  @Get()
  @ApiOperation({ operationId: "customerAccounts_list", summary: "Customer accounts", description: "Staff admins. Newest first, 25 a page; search by an owner's exact email, or part of a workspace or owner name." })
  @ApiDataResponse(CustomerAccountPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` or `bad_request` (invalid cursor)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: editors cannot." })
  list(@Query() query: CustomerAccountQueryDto): Promise<CustomerAccountPageDto> {
    return this.accounts.list(query.q, query.cursor);
  }

  @Get(":accountId")
  @ApiOperation({ operationId: "customerAccounts_get", summary: "One customer account", description: "Staff admins. Members, workspaces, open invites, deletions, suspensions and the last 50 audit events. Read-only." })
  @ApiDataResponse(CustomerAccountDetailDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: editors cannot." })
  get(@Param("accountId", new ParseUUIDPipe()) accountId: string): Promise<CustomerAccountDetailDto> {
    return this.accounts.detail(accountId);
  }

  @Delete(":accountId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "customerAccounts_delete",
    summary: "Delete an account at once",
    description:
      "Staff admins, by hand: a test account, or one whose owner asked. No grace period and no way back: the account, its workspaces and everything in them are deleted now, as a deletion that came due. The owner's user goes with it when they are in no other account. Its people are emailed. Recorded as `account.deleted` with the staff member as the actor.",
  })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  delete(@Param("accountId", new ParseUUIDPipe()) accountId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    return this.deletions.deleteNow(accountId, actor.id);
  }

  @Put(":accountId/suspension")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "customerAccounts_suspend",
    summary: "Suspend an account",
    description:
      "Staff admins, by hand. Nobody works in the account until it is lifted; its people see the reason (and the message, as written). Export, deletion and leaving still work. Emails the owner. Recorded as `account.suspended`.",
  })
  @ApiNoContentResponse({ description: "Suspended." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: already suspended." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  suspend(@Param("accountId", new ParseUUIDPipe()) accountId: string, @Body() body: SuspendAccountDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    return this.accounts.suspend(accountId, actor.id, body.reason, body.message ?? null);
  }

  @Delete(":accountId/suspension")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "customerAccounts_liftSuspension", summary: "Lift a suspension", description: "Staff admins. The account works again; the owner is emailed. Recorded as `account.suspension_lifted`." })
  @ApiNoContentResponse({ description: "Lifted." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: not suspended." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  lift(@Param("accountId", new ParseUUIDPipe()) accountId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    return this.accounts.lift(accountId, actor.id);
  }
}
