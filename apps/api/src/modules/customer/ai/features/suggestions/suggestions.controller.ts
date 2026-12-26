import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { SuggestionListDto, Suggestions } from "@/modules/core/ai/ai.module";

/** What a new chat suggests before it is asked (docs/features/ai-and-chat.md, Suggestions). */
@ApiTags("chat")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/chat/suggestions")
export class SuggestionsController {
  constructor(private readonly suggestions: Suggestions) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "chat_suggestions",
    summary: "What the business may want to do next",
    description: "Facts of the business worth a message, worked out from its store and calendar with no call to a model and no charge: keys the app turns into words. Nothing is started by it.",
  })
  @ApiDataResponse(SuggestionListDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "The workspace refusals: `account_pending_deletion`, `account_suspended`." })
  async list(@CurrentMember() caller: Membership): Promise<SuggestionListDto> {
    return { items: await this.suggestions.list(caller.workspaceId!) };
  }
}
