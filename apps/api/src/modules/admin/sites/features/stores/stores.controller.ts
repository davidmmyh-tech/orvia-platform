import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { AdminStoreDto, AdminStoresPageDto, ListStoresQuery, SiteFills, StoreModeration, StoreNumbersDto, SuspendStoreDto, TakeBackAddressDto } from "@/modules/core/sites/sites.module";

/**
 * Every store, for staff (docs/features/sites/abuse-controls.md): the list with each store's
 * state, the numbers, suspending one and taking an address back. Staff admins.
 */
@ApiTags("store", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; or `csrf_invalid`." })
@StaffOnly("admin")
@Controller("stores")
export class StoresController {
  constructor(
    private readonly moderation: StoreModeration,
    private readonly fills: SiteFills,
  ) {}

  @Get()
  @ApiOperation({ operationId: "stores_list", summary: "Stores that have an address", description: "The last changed first, so a store just published or set up is at the top. 25 a page. Each with its state as a visitor meets it, and its open reports." })
  @ApiDataResponse(AdminStoresPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`filter`, `q`, `cursor`)" })
  list(@Query() query: ListStoresQuery): Promise<AdminStoresPageDto> {
    return this.moderation.list(query);
  }

  @Get("numbers")
  @ApiOperation({ operationId: "stores_numbers", summary: "Numbers across all stores", description: "Counted from what stores keep. A published store that is unavailable because of its workspace's plan counts as published here." })
  @ApiDataResponse(StoreNumbersDto)
  async numbers(): Promise<StoreNumbersDto> {
    const [stores, fills] = await Promise.all([this.moderation.numbers(), this.fills.numbers()]);
    return { ...stores, ...fills };
  }

  @Put(":storeId/suspension")
  @ApiOperation({
    operationId: "stores_suspend",
    summary: "Suspend a store, or lift its suspension",
    description: "Suspended: its address answers as if no store were there and its preview link stops, at once. What it was (published or a draft) is kept and comes back when the suspension is lifted. The owner is emailed, never with the reason. Audited with the reason. Nothing happens when it already is as asked.",
  })
  @ApiDataResponse(AdminStoreDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`suspended`, `reason`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`" })
  suspend(@CurrentStaff() staff: AuthenticatedStaff, @Param("storeId", ParseUUIDPipe) storeId: string, @Body() body: SuspendStoreDto): Promise<AdminStoreDto> {
    return this.moderation.suspend(storeId, body.suspended, body.reason, staff.id);
  }

  @Post(":storeId/address/take-back")
  @HttpCode(200)
  @ApiOperation({
    operationId: "stores_takeBackAddress",
    summary: "Take a store's address back",
    description: "For an address that imitates a name that is someone else's. The address is blocked for everyone with no time limit and leads nowhere; the store becomes a draft on a generated address until its owner chooses another and publishes again. The owner is emailed. Audited with the reason. Cannot be undone from here.",
  })
  @ApiDataResponse(AdminStoreDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_set_up`: the store has no address." })
  takeBack(@CurrentStaff() staff: AuthenticatedStaff, @Param("storeId", ParseUUIDPipe) storeId: string, @Body() body: TakeBackAddressDto): Promise<AdminStoreDto> {
    return this.moderation.takeBackAddress(storeId, body.reason, staff.id);
  }
}
