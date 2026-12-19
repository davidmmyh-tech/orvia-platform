/**
 * Staff admins read the audit trail, newest first, filtered by target or actor
 * (feature-flags-and-audit.md).
 */
import { Controller, Get, Query } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { AuditEventPageDto, ListAuditEventsQueryDto } from "../../domain/audit-event.dto";
import { AuditEvents } from "../../domain/audit-events";

@ApiTags("audit", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("audit-events")
export class ListAuditEventsController {
  constructor(private readonly events: AuditEvents) {}

  @Get()
  @ApiOperation({
    operationId: "audit_list",
    summary: "Audit events, newest first",
    description: "Admin role only. Who changed what, with optional filters by target and actor. Pass nextCursor as cursor for older events.",
  })
  @ApiDataResponse(AuditEventPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (bad filter or limit) or `bad_request` (invalid cursor)." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  list(@Query() query: ListAuditEventsQueryDto): Promise<AuditEventPageDto> {
    return this.events.list(query);
  }
}
