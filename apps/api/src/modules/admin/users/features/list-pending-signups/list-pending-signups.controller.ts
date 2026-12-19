/** Staff admins look up the sign-ups still waiting for one email address (sign-up-and-sign-in.md). */
import { Controller, Get, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { PendingSignupDto, PendingSignupQueryDto } from "../../domain/pending-signup.dto";
import { PendingSignups } from "../../domain/pending-signups";

@ApiTags("users", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("pending-signups")
export class ListPendingSignupsController {
  constructor(private readonly signups: PendingSignups) {}

  @Get()
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "pendingSignups_list",
    summary: "Pending sign-ups for one email",
    description: "Staff admins. The sign-ups still waiting for their link, newest first. Exact email only.",
  })
  @ApiDataListResponse(PendingSignupDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: editors cannot." })
  list(@Query() query: PendingSignupQueryDto): Promise<PendingSignupDto[]> {
    return this.signups.list(query.email);
  }
}
