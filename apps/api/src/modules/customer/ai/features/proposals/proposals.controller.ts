import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ChatProposalDto, EditProposalDto, Proposals } from "@/modules/core/ai/ai.module";

/**
 * Work the Team lead proposed in a chat (docs/features/ai-and-chat.md, Proposals): the person
 * confirms it, and the module whose work it is does it, or dismisses it.
 */
@ApiTags("chat")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/chat/proposals")
export class ProposalsController {
  constructor(private readonly proposals: Proposals) {}

  @Post(":proposalId/confirm")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "chat_confirmProposal",
    summary: "Confirm a proposal: the team does the work",
    description:
      "Done by the module whose work it is, with all its own rules: a campaign is started from this chat with its tasks, products are drafted, a product shot or 3D model is asked for, the site is drafted, a page is written. " +
      "A refusal from that work (no credits, a flag off, no store yet…) comes back as its own error, and the proposal shows as `failed` with that code: it can be confirmed again. Nothing is estimated beforehand.",
  })
  @ApiDataResponse(ChatProposalDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: the proposal no longer reads as its kind." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (the site and pages are the owner's and admins' work), the work's own refusals, or the workspace refusals." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`proposal_decided`: already confirmed or dismissed; or the work's own conflicts." })
  confirm(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("proposalId", ParseUUIDPipe) proposalId: string): Promise<ChatProposalDto> {
    return this.proposals.confirm(caller, user.id, proposalId);
  }

  @Put(":proposalId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_editProposal", summary: "Change a proposal before confirming it", description: "What it holds, in its kind's shape, checked as the Team lead's own was. Only an open or failed proposal, by whoever may confirm it." })
  @ApiDataResponse(ChatProposalDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name the field." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: the site and pages are the owner's and admins' work." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`proposal_decided`" })
  edit(@CurrentMember() caller: Membership, @Param("proposalId", ParseUUIDPipe) proposalId: string, @Body() body: EditProposalDto): Promise<ChatProposalDto> {
    return this.proposals.edit(caller, proposalId, body.payload);
  }

  @Post(":proposalId/dismiss")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_dismissProposal", summary: "Not now: nothing is made", description: "Anyone in the workspace." })
  @ApiDataResponse(ChatProposalDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`proposal_decided`" })
  dismiss(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("proposalId", ParseUUIDPipe) proposalId: string): Promise<ChatProposalDto> {
    return this.proposals.dismiss(caller, user.id, proposalId);
  }
}
