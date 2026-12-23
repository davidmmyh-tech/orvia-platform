import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { InboxNumbers, InboxNumbersDto } from "@/modules/core/inbox/inbox.module";

/** Stores' messages and chats across every store, for staff (docs/features/sites/messages.md). Counts only: no message or chat is read here. Staff admins. */
@ApiTags("inbox", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin." })
@StaffOnly("admin")
@Controller("store-messages")
export class InboxNumbersController {
  constructor(private readonly inbox: InboxNumbers) {}

  @Get("numbers")
  @ApiOperation({ operationId: "storeMessages_numbers", summary: "Messages and chats across every store", description: "Messages and chats shoppers started in the last 30 days, chats waiting for an answer now, and stores with chat on. Counts only." })
  @ApiDataResponse(InboxNumbersDto)
  numbers(): Promise<InboxNumbersDto> {
    return this.inbox.numbers();
  }
}
