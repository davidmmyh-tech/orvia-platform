import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { PutOn, PutOnOptionsDto, Team } from "@/modules/core/team/team.module";

/**
 * What can be put on a picture or a video in a workspace now (docs/features/ai-media.md, What
 * goes on): read by every form that chooses it (a plan's line, the Team chat's card, the video
 * studio). Anyone who can open the workspace.
 */
@ApiTags("team")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: a workspace the caller cannot open." })
@Controller("workspaces/:workspaceId/team/put-on")
export class PutOnController {
  constructor(
    private readonly team: Team,
    private readonly putOn: PutOn,
  ) {}

  @Get("options")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "putOn_options",
    summary: "What can be put on a picture or a video now",
    description:
      "A brief's `on` (a picture's in the Designer's brief, a video's in its storyboard) chooses, from a closed list, what is written on the piece after it is made, by plain image and video work and never by a model. Each item has one source, read again each time a piece is made: `logo` the brand kit's logo; `productName` and `price` the store's product named by `productId` (the price its page shows now, with the old one crossed out where the store shows one); `offer` the store's discount named by `discountId`, worded by the API; `storeAddress` the store's address while it is public, else the brief's link when it is a web address; `whatsapp` the number the store takes orders on; `text` the one free line. This answers what this workspace has for each now, so a form offers only that; what is not there when the piece is made is left off and said on its draft (`leftOff`), never made up. No phone number other than the store's order number is kept anywhere, so there is no other phone item.",
  })
  @ApiDataResponse(PutOnOptionsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
  async options(@CurrentMember() caller: Membership): Promise<PutOnOptionsDto> {
    await this.team.assertOpen();
    return this.putOn.options(caller.workspaceId!);
  }
}
