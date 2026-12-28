import { Body, Controller, HttpCode, HttpStatus, Param, ParseIntPipe, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ChatProposalDto, EditProposalDto, Proposals } from "@/modules/core/ai/ai.module";

/**
 * The work the Team chat proposed in a chat (docs/features/ai-and-chat.md, Proposals): the person
 * confirms it and each item is done by the module whose work it is, or dismisses it.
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
    summary: "Confirm a proposal: each role starts its part of the work",
    description:
      "Every item that has not started is done in the work's order, each by the module whose work it is, with all its own rules: a campaign is started from this chat with its tasks, products are drafted, product shots or a 3D model are asked for, a video is asked for, the site is drafted, a page is written. " +
      "An item's refusal (no credits, a flag off, no store yet…) is never this request's error and stops no other item: the answer is 200 with each item's `state`, `started` (with `target` and `targetId`) or `refused` (with its module's `errorCode`). " +
      "The proposal is then `confirmed` (every item started), `partial` (some did) or `failed` (none did). Confirming a `partial` or `failed` one again tries only the items that did not start: nothing starts twice. Nothing is estimated beforehand. " +
      "Only what still stands in its chat is confirmed (`standing`): not one a newer proposal took the place of, nor any while something written after it is being answered.",
  })
  @ApiDataResponse(ChatProposalDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (a work that holds the site's or a page's item is the owner's and admins'), or the workspace refusals." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`proposal_decided`: already confirmed or dismissed, or being confirmed right now. `proposal_outdated`: a newer proposal took its place. `proposal_held`: something was written after it and the team is answering that now." })
  confirm(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("proposalId", ParseUUIDPipe) proposalId: string): Promise<ChatProposalDto> {
    return this.proposals.confirm(caller, user.id, proposalId);
  }

  @Put(":proposalId/items/:index")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "chat_editProposalItem",
    summary: "Change one item of a proposal before it starts",
    description: "What the item holds, in its kind's shape, checked as the Team chat's own was. Only while the proposal is `open`, `failed` or `partial` and the item has not started, by whoever may confirm the work. An item that was refused waits again. An item is not added or removed here: the person asks in the Team chat, which proposes the work again.",
  })
  @ApiParam({ name: "index", type: Number, description: "The item's place in `items`, from 0." })
  @ApiDataResponse(ChatProposalDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name the field." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: a work that holds the site's or a page's item is the owner's and admins'." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such proposal, or no item at that place." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`proposal_decided`: the proposal is decided, or the item already started. `proposal_outdated`, `proposal_held`: as when it is confirmed." })
  editItem(@CurrentMember() caller: Membership, @Param("proposalId", ParseUUIDPipe) proposalId: string, @Param("index", ParseIntPipe) index: number, @Body() body: EditProposalDto): Promise<ChatProposalDto> {
    return this.proposals.editItem(caller, proposalId, index, body.payload);
  }

  @Post(":proposalId/dismiss")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_dismissProposal", summary: "Not now: nothing more is made", description: "Anyone in the workspace. An `open` or `failed` proposal becomes `dismissed`. A `partial` one becomes `confirmed`: what started stays, and the items that were refused are left." })
  @ApiDataResponse(ChatProposalDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`proposal_decided`" })
  dismiss(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("proposalId", ParseUUIDPipe) proposalId: string): Promise<ChatProposalDto> {
    return this.proposals.dismiss(caller, user.id, proposalId);
  }
}
