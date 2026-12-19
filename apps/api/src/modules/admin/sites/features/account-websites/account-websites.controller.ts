import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { AccountWebsitesDto, GiveWebsiteDto, Stores } from "@/modules/core/sites/sites.module";

/**
 * One account's workspaces with their websites and stores, on its admin page
 * (docs/features/sites/store.md): staff see each store's state, and give one workspace a website
 * beyond what its plan covers or take it back. Staff admins.
 */
@ApiTags("store", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; or `csrf_invalid`." })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
@StaffOnly("admin")
@Controller("customer-accounts/:accountId/websites")
export class AccountWebsitesController {
  constructor(
    private readonly stores: Stores,
    private readonly entitlements: Entitlements,
  ) {}

  @Get()
  @ApiOperation({ operationId: "customerAccounts_listWebsites", summary: "An account's workspaces, their websites and stores", description: "Read-only: for each workspace, whether its website is switched on or given by staff, whether its store may be public, the store's address and its state." })
  @ApiDataResponse(AccountWebsitesDto)
  list(@Param("accountId", ParseUUIDPipe) accountId: string): Promise<AccountWebsitesDto> {
    return this.stores.forAccount(accountId);
  }

  @Put(":workspaceId")
  @ApiOperation({
    operationId: "customerAccounts_giveWebsite",
    summary: "Give one workspace a website, or take it back",
    description: "Beyond what the plan covers or a slot pays for: it uses no place and is charged to no one, and counts only while the account pays for a plan. Audited with the reason. Taking it back makes a published store unavailable at once unless the workspace's own website is switched on.",
  })
  @ApiDataResponse(AccountWebsitesDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`given`, `reason`)" })
  async give(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Param("workspaceId", ParseUUIDPipe) workspaceId: string, @Body() body: GiveWebsiteDto): Promise<AccountWebsitesDto> {
    await this.entitlements.giveWebsite(accountId, workspaceId, body.given, body.reason, staff.id);
    return this.stores.forAccount(accountId);
  }
}
