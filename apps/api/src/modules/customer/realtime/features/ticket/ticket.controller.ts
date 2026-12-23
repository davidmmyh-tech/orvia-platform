/** A signed-in person asks for a ticket to open the live connection (docs/features/realtime.md). */
import { Controller, HttpCode, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { RealtimeTicketDto } from "@/modules/core/realtime/realtime.module";
import { RealtimeTicketService } from "./ticket.service";

@ApiTags("realtime")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("me")
export class RealtimeTicketController {
  constructor(private readonly service: RealtimeTicketService) {}

  @Post("realtime-ticket")
  @HttpCode(200)
  @ApiOperation({
    operationId: "realtime_ticket",
    summary: "A ticket to open the live connection",
    description: "Used once within 60 seconds, as `auth.ticket` when connecting to `/v1/realtime` (socket.io). It joins the person's own room and those of the workspaces they can open now.",
  })
  @ApiDataResponse(RealtimeTicketDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  ticket(@CurrentUser() user: AuthenticatedUser): Promise<RealtimeTicketDto> {
    return this.service.issue(user.id);
  }
}
