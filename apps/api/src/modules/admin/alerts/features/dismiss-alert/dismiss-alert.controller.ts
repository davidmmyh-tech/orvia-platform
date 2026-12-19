/** Staff admins dismiss an alert; it comes back if the problem is raised again (staff-alerts.md). */
import { Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { Alerts } from "../../domain/alerts";

@ApiTags("alerts", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
@StaffOnly("admin")
@Controller("alerts")
export class DismissAlertController {
  constructor(private readonly alerts: Alerts) {}

  @Post(":alertId/dismiss")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "alerts_dismiss",
    summary: "Dismiss a staff alert",
    description: "Staff admins. Hides the alert for every admin; it changes nothing else (a reached cap still refuses AI actions). Recorded as `alert.dismissed`. Dismissing one already dismissed answers 204 and records nothing.",
  })
  @ApiParam({ name: "alertId", format: "uuid" })
  @ApiNoContentResponse({ description: "Dismissed." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async dismiss(@Param("alertId", ParseUUIDPipe) alertId: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<void> {
    await this.alerts.dismiss(alertId, staff.id);
  }
}
