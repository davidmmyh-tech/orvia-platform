/** A staff member's ticket for the live connection (docs/features/realtime.md): the support inbox hears new lines at once. */
import { Controller, HttpCode, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { RealtimeTicketDto, RealtimeTickets, roomOf, TICKET_SECONDS } from "@/modules/core/realtime/realtime.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";

@ApiTags("realtime", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@StaffOnly("support", "admin")
@Controller("realtime")
export class StaffLiveController {
  constructor(private readonly tickets: RealtimeTickets) {}

  @Post("ticket")
  @HttpCode(200)
  @ApiOperation({ operationId: "realtime_staffTicket", summary: "A ticket to open the live connection", description: "Used once within 60 seconds, as `auth.ticket` when connecting to `/v1/realtime`. It joins the support inbox's room." })
  @ApiDataResponse(RealtimeTicketDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a `support` or `admin` staff member." })
  async ticket(@CurrentStaff() staff: AuthenticatedStaff): Promise<RealtimeTicketDto> {
    const ticket = await this.tickets.issue({ kind: "staff", staffId: staff.id, rooms: [roomOf.supportStaff()] });
    return { ticket, expiresInSeconds: TICKET_SECONDS };
  }
}
