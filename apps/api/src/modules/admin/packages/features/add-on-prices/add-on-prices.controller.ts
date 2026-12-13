import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { AddOnPricesStateDto, SetAddOnPricesDto } from "../../domain/add-on-prices.dto";
import { AddOnPrices } from "../../domain/add-on-prices";

/** Add-on prices shared by all packages (billing/add-ons-and-credits.md). */
@ApiTags("billing", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
@StaffOnly("admin")
@Controller("add-on-prices")
export class AddOnPricesController {
  constructor(private readonly prices: AddOnPrices) {}

  @Get()
  @ApiOperation({ operationId: "addOnPrices_get", summary: "Add-on prices", description: "Staff admins. The prices (null until first saved: nothing can be bought) and the numbers to watch: sales, totals per currency, credits spent and refused per day, accounts at 0 credits." })
  @ApiDataResponse(AddOnPricesStateDto)
  get(): Promise<AddOnPricesStateDto> {
    return this.prices.state();
  }

  @Put()
  @ApiOperation({
    operationId: "addOnPrices_update",
    summary: "Change the add-on prices",
    description: "Staff admins. Applies to purchases from now; add-ons bought keep what they were bought at. Recorded as `add_on_prices.updated` with the fields changed.",
  })
  @ApiDataResponse(AddOnPricesStateDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`prices.users.egypt`, `creditPackSize`: `required` when a pack has a price)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: saved by someone else since `revision`." })
  update(@Body() body: SetAddOnPricesDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<AddOnPricesStateDto> {
    return this.prices.save(body, actor.id);
  }
}
