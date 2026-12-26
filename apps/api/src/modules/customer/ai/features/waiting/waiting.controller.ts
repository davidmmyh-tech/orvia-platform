import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { WaitingListDto, WaitingWork } from "@/modules/core/ai/ai.module";

/** What waits for the person's answer in the whole workspace (docs/features/ai-and-chat.md, What's waiting for me): the list the chat opens, with no call to a model. */
@ApiTags("chat")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/chat/waiting")
export class WaitingController {
  constructor(private readonly waiting: WaitingWork) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "chat_waiting",
    summary: "What waits for the person's answer",
    description:
      "Everything in the workspace the caller can answer now, whichever chat or page it was asked from: the team's tasks that need a person, campaigns' plans not approved yet, drafted products, changes proposed for a public store, and pages the team wrote (the last two only for the owner and admins). " +
      "Each is a reference: read the thing itself, and answer it, through its own module's routes. Work of an area that is switched off is left out. The Team chat is told how many of each kind with every reply, from this same list.",
  })
  @ApiDataResponse(WaitingListDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "The workspace refusals: `account_pending_deletion`, `account_suspended`." })
  async list(@CurrentMember() caller: Membership): Promise<WaitingListDto> {
    return { items: await this.waiting.list(caller) };
  }
}
