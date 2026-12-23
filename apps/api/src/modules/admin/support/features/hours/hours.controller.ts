/** Support's hours and numbers in the admin (docs/features/support-chat.md): support staff read them; only an admin changes the hours. */
import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { SaveSupportHoursDto, SupportHours, SupportHoursDto, SupportNumbers, SupportNumbersDto } from "@/modules/core/support/support.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";

@ApiTags("support", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@StaffOnly("support", "admin")
@Controller("support")
export class SupportHoursController {
  constructor(
    private readonly hours: SupportHours,
    private readonly numbers: SupportNumbers,
  ) {}

  @Get("hours")
  @ApiOperation({ operationId: "supportStaff_hours", summary: "Support's hours", description: "Per weekday in Cairo's time; outside them the Help panel says when answers come." })
  @ApiDataResponse(SupportHoursDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`" })
  read(): Promise<SupportHoursDto> {
    return this.hours.read();
  }

  @Put("hours")
  @StaffOnly("admin")
  @ApiOperation({ operationId: "supportStaff_saveHours", summary: "Change support's hours", description: "Staff admins only. Audited (`support.hours_changed`)." })
  @ApiDataResponse(SupportHoursDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`hours`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin." })
  save(@CurrentStaff() staff: AuthenticatedStaff, @Body() body: SaveSupportHoursDto): Promise<SupportHoursDto> {
    return this.hours.save(body, staff.id);
  }

  @Get("summary")
  @ApiOperation({ operationId: "supportStaff_summary", summary: "The support inbox's numbers", description: "Waiting on staff (and of those, unassigned), waiting on the merchant, the oldest wait, and the median minutes to a first reply over the last 7 days." })
  @ApiDataResponse(SupportNumbersDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`" })
  summary(): Promise<SupportNumbersDto> {
    return this.numbers.numbers();
  }
}
