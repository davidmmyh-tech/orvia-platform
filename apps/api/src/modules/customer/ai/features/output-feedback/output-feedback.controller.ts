import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { OutputKind } from "@/generated/prisma/enums";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { GiveOutputFeedbackDto, MineQueryDto, MyOutputFeedbackListDto, OutputFeedbackDto, OutputFeedbacks } from "@/modules/core/ai/ai.module";
import { OutputKindPipe } from "./kind.pipe";

/**
 * Feedback on outputs (docs/features/output-feedback.md): anything the team writes or makes, of
 * every kind. Everyone who can open the workspace.
 */
@ApiTags("feedback")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "The workspace refusals: `forbidden`, `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
@Controller("workspaces/:workspaceId/feedback")
export class OutputFeedbackController {
  constructor(private readonly feedback: OutputFeedbacks) {}

  @Put(":kind/:outputId")
  @ApiParam({ name: "kind", enum: OutputKind, enumName: "OutputKind" })
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "feedback_rate",
    summary: "Rate or report something the team wrote or made",
    description:
      "The caller's one feedback item on the output: sending again replaces it. `rating` alone rates it; a `reportReason` (only with `not_good`) makes it a report, with optional `notes`. " +
      "It changes neither the output nor anything made later. Only an output that came back can be rated: a failed reply or run is `not_found`.",
  })
  @ApiDataResponse(OutputFeedbackDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: an unknown kind or id, or details name `reportReason` (`only_with_not_good`) or `notes` (`needs_reason`, `too_long`)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`ai_feedback_closed` (flag `ai_feedback` off), or the workspace refusals." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such output in this workspace, or nothing in it to rate." })
  rate(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("kind", OutputKindPipe) kind: OutputKind, @Param("outputId", ParseUUIDPipe) outputId: string, @Body() body: GiveOutputFeedbackDto): Promise<OutputFeedbackDto> {
    return this.feedback.rate(caller.workspaceId!, user.id, kind, outputId, body);
  }

  @Get(":kind")
  @ApiParam({ name: "kind", enum: OutputKind, enumName: "OutputKind" })
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "feedback_mine", summary: "The caller's own feedback on outputs of one kind", description: "For a screen that shows several outputs: the caller's rating of each one they rated." })
  @ApiDataResponse(MyOutputFeedbackListDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: an unknown kind, or `ids` not a list of up to 100 ids." })
  async mine(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("kind", OutputKindPipe) kind: OutputKind, @Query() query: MineQueryDto): Promise<MyOutputFeedbackListDto> {
    const mine = await this.feedback.mine(caller.workspaceId!, user.id, kind, query.ids);
    return { items: [...mine.entries()].map(([outputId, feedback]) => ({ outputId, ...feedback })) };
  }
}
