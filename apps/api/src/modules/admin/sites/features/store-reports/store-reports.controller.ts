import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { ListStoreReportsQuery, StoreReportDto, StoreReports, StoreReportsPageDto } from "@/modules/core/sites/sites.module";

/** Visitors' reports about stores, for staff to read and close (docs/features/sites/abuse-controls.md). Staff admins. */
@ApiTags("store", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; or `csrf_invalid`." })
@StaffOnly("admin")
@Controller("store-reports")
export class StoreReportsController {
  constructor(private readonly reports: StoreReports) {}

  @Get()
  @ApiOperation({ operationId: "storeReports_list", summary: "Reports about stores", description: "Open ones the oldest first; closed ones the last closed first. 25 a page. A reporter's address is cleared 90 days after the report is closed." })
  @ApiDataResponse(StoreReportsPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`status`, `cursor`)" })
  list(@Query() query: ListStoreReportsQuery): Promise<StoreReportsPageDto> {
    return this.reports.list(query);
  }

  @Post(":reportId/close")
  @HttpCode(200)
  @ApiOperation({ operationId: "storeReports_close", summary: "Close a report", description: "Staff are done with it, whatever they did about the store. Audited. Closing a closed report changes nothing." })
  @ApiDataResponse(StoreReportDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  close(@CurrentStaff() staff: AuthenticatedStaff, @Param("reportId", ParseUUIDPipe) reportId: string): Promise<StoreReportDto> {
    return this.reports.close(reportId, staff.id);
  }
}
