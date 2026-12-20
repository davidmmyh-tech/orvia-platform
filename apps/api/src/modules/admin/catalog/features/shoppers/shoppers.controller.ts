import { Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { FindShopperDto, ShopperAccounts, StaffShopperDto } from "@/modules/core/commerce/commerce.module";

/**
 * A shopper's request about their data, answered by Orvistra's staff (owner, 2026-12-20;
 * docs/features/commerce/shopper-accounts.md): find the account by store and email, hand over
 * what is kept, delete it. Audited. Staff admins.
 */
@ApiTags("catalog", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; or `csrf_invalid`." })
@StaffOnly("admin")
@Controller("stores/:storeId/shoppers")
export class ShoppersController {
  constructor(private readonly accounts: ShopperAccounts) {}

  @Get()
  @ApiOperation({ operationId: "shoppers_find", summary: "Find a shopper's account in a store by email", description: "The account, how many addresses it keeps, and how many of the store's orders were placed with the email." })
  @ApiDataResponse(StaffShopperDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`email`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no account with that email in that store." })
  async find(@Param("storeId", ParseUUIDPipe) storeId: string, @Query() query: FindShopperDto): Promise<StaffShopperDto> {
    const found = await this.accounts.findForStaff(storeId, query.email);
    if (!found) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Shopper not found");
    return found;
  }

  @Get(":shopperId/export")
  @ApiOperation({ operationId: "shoppers_export", summary: "Everything a store keeps about a shopper", description: "The account, its addresses and the store's orders placed with the email, as placed. Audited." })
  @ApiOkResponse({ description: "`{ data: { account, addresses, orders } }`." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  exportOf(@CurrentStaff() staff: AuthenticatedStaff, @Param("storeId", ParseUUIDPipe) storeId: string, @Param("shopperId", ParseUUIDPipe) shopperId: string): Promise<Record<string, unknown>> {
    return this.accounts.exportForStaff(storeId, shopperId, staff.id);
  }

  @Delete(":shopperId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "shoppers_delete", summary: "Delete a shopper's account", description: "The account, its addresses, its cart and every session go at once. The store's orders stay, as placed, under their own rule. Audited." })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async remove(@CurrentStaff() staff: AuthenticatedStaff, @Param("storeId", ParseUUIDPipe) storeId: string, @Param("shopperId", ParseUUIDPipe) shopperId: string): Promise<void> {
    await this.accounts.removeForStaff(storeId, shopperId, staff.id);
  }
}
