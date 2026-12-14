import { Body, Controller, Param, ParseUUIDPipe, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "../../../accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "../../../auth/auth.module";
import { OutputFeedbacks } from "../../domain/output-feedback";
import { GiveOutputFeedbackDto, OutputFeedbackDto } from "../../domain/output-feedback.dto";

/** Feedback on outputs (docs/features/output-feedback.md). Everyone who can open the workspace. */
@ApiTags("feedback")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/chat/replies")
export class OutputFeedbackController {
  constructor(private readonly feedback: OutputFeedbacks) {}

  @Put(":messageId/feedback")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "feedback_rateChatReply",
    summary: "Rate or report a chat reply",
    description:
      "The caller's one feedback item on the reply: sending again replaces it. `rating` alone rates it; a `reportReason` (only with `not_good`) makes it a report, with optional `notes`. " +
      "It changes neither the reply nor any later reply. A failed reply cannot be rated (`not_found`).",
  })
  @ApiDataResponse(OutputFeedbackDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `reportReason` (`only_with_not_good`) or `notes` (`needs_reason`, `too_long`)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`ai_feedback_closed` (flag `ai_feedback` off), or the workspace refusals: `forbidden`, `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such reply in this workspace." })
  rate(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("messageId", ParseUUIDPipe) messageId: string, @Body() body: GiveOutputFeedbackDto): Promise<OutputFeedbackDto> {
    return this.feedback.rateChatReply(caller.workspaceId!, user.id, messageId, body);
  }
}
