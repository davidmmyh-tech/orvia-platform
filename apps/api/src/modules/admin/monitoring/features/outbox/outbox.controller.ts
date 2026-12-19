/** Staff admins watch the outbox and act on rows that stopped being tried (docs/features/outbox.md). */
import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { Outbox, OutboxPageDto } from "@/modules/core/outbox/outbox.module";

@ApiTags("monitoring", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("monitoring/outbox")
export class OutboxController {
  constructor(private readonly outbox: Outbox) {}

  @Get()
  @ApiOperation({
    operationId: "monitoring_outbox",
    summary: "The outbox: what is waiting, and what stopped being tried",
    description: "Admin role only. How many rows wait, how many stopped being tried, when the oldest waiting one was written, and the rows that stopped (newest first, at most 100).",
  })
  @ApiDataResponse(OutboxPageDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  page(): Promise<OutboxPageDto> {
    return this.outbox.page();
  }

  @Post(":id/retry")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "monitoring_retryOutbox", summary: "Try a row that stopped again", description: "Admin role only. It is tried at once, then like a new row. Audited." })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin. `csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`outbox_not_failed`: it is still being tried, or was sent." })
  retry(@Param("id", new ParseUUIDPipe()) id: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<void> {
    return this.outbox.retry(id, staff.id);
  }

  @Post(":id/discard")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "monitoring_discardOutbox", summary: "Give up on a row that stopped", description: "Admin role only. The row is deleted and never sent. Audited." })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin. `csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`outbox_not_failed`: it is still being tried, or was sent." })
  discard(@Param("id", new ParseUUIDPipe()) id: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<void> {
    return this.outbox.discard(id, staff.id);
  }
}
