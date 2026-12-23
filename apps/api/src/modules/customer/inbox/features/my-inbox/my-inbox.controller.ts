/** The top bar's messages: new ones across every workspace the person can open (sites/messages.md). */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { MyInboxDto } from "@/modules/core/inbox/inbox.module";
import { MyInboxService } from "./my-inbox.service";

@ApiTags("store-messages")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("me")
export class MyInboxController {
  constructor(private readonly service: MyInboxService) {}

  @Get("inbox")
  @ApiOperation({ operationId: "storeMessages_myInbox", summary: "New messages across my workspaces", description: "Every workspace the person can open and use now, with its store's new messages, and their sum: the top bar's count. Asked again when the live connection says `inbox.changed`." })
  @ApiDataResponse(MyInboxDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`store_messages_closed` (flag `store_messages` off)." })
  inbox(@CurrentUser() user: AuthenticatedUser): Promise<MyInboxDto> {
    return this.service.of(user.id);
  }
}
