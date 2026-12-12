import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { PricingTextDto, SetPricingTextDto } from "../../domain/package.dto";
import { Packages } from "../../domain/packages";

/** The landing pricing section's own text: its title, switches, period names and saving line. */
@ApiTags("packages", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("pricing-text")
export class PricingTextController {
  constructor(private readonly packages: Packages) {}

  @Get()
  @ApiOperation({ operationId: "pricingText_get", summary: "Pricing section text", description: "Any staff member. Null until first saved." })
  @ApiDataResponse(PricingTextDto)
  get(): Promise<PricingTextDto> {
    return this.packages.pricingText();
  }

  @Put()
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "pricingText_update",
    summary: "Change the pricing section text",
    description: "Staff admins. The whole text at once, every string filled in both languages; live at once, and the landing refreshes. Recorded as `pricing_text.updated` with the fields changed.",
  })
  @ApiDataResponse(PricingTextDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`text.badge.ar`: `required`, `tooLong`, `unknownField` or `invalid`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  update(@Body() body: SetPricingTextDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<PricingTextDto> {
    return this.packages.setPricingText(body, actor.id);
  }
}
