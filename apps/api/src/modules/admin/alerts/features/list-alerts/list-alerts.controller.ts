/** Staff admins read the open alerts, for the banner on every admin page (staff-alerts.md). */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { StaffAlertListDto, toAlert } from "../../domain/alert.dto";
import { Alerts } from "../../domain/alerts";

@ApiTags("alerts", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
@StaffOnly("admin")
@Controller("alerts")
export class ListAlertsController {
  constructor(private readonly alerts: Alerts) {}

  @Get()
  @ApiOperation({
    operationId: "alerts_list",
    summary: "Open staff alerts",
    description: "Staff admins. Things staff must know about (the daily AI cap reached, the AI provider's balance low, empty or unreadable), until dismissed. Newest first, at most 50. Each was also emailed once to `ALERT_EMAIL` when that is set.",
  })
  @ApiDataResponse(StaffAlertListDto)
  async list(): Promise<StaffAlertListDto> {
    return { alerts: (await this.alerts.open()).map(toAlert) };
  }
}
