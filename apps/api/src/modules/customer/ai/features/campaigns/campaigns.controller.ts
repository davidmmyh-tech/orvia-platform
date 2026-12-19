import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { CampaignDto, CampaignListDto, Campaigns, CorrectSummaryDto, StartCampaignDto } from "@/modules/core/ai/ai.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";

/** A workspace's campaigns (docs/features/ai-and-chat.md, Campaigns). Everyone who can open the workspace. */
@ApiTags("campaigns")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/campaigns")
export class CampaignsController {
  constructor(private readonly campaigns: Campaigns) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "campaigns_list", summary: "The workspace's campaigns", description: "Newest first, with whether the team can reply now, whether the brief is complete and whether pictures can be sent." })
  @ApiDataResponse(CampaignListDto)
  list(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<CampaignListDto> {
    return this.campaigns.list({ caller, userId: user.id });
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "campaigns_start",
    summary: "Start a campaign",
    description: "From a goal the person writes; its chat starts empty (`chat_send`, then `chat_reply`). Refused: `ai_chat_closed` (flag `ai_chat` off), `brief_incomplete` (409), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.",
  })
  @ApiDataResponse(CampaignDto, { status: HttpStatus.CREATED })
  @ApiConflictResponse({ type: ErrorResponse, description: "`brief_incomplete`: the workspace is not prepared yet." })
  start(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: StartCampaignDto): Promise<CampaignDto> {
    return this.campaigns.start(caller, user.id, body.goal);
  }

  @Get(":campaignId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "campaigns_get", summary: "A campaign", description: "With its working summary, the credits it used and its chat's id." })
  @ApiDataResponse(CampaignDto)
  get(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string): Promise<CampaignDto> {
    return this.campaigns.get({ caller, userId: user.id }, campaignId);
  }

  @Put(":campaignId/summary")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "campaigns_correctSummary", summary: "Correct the working summary", description: "The team reads the summary as the person left it. Refused: `validation_failed` (over 300 words: `maxWords`), `not_found`." })
  @ApiDataResponse(CampaignDto)
  correctSummary(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string, @Body() body: CorrectSummaryDto): Promise<CampaignDto> {
    return this.campaigns.correctSummary({ caller, userId: user.id }, campaignId, body.summary);
  }

  @Delete(":campaignId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "campaigns_delete", summary: "Delete a campaign", description: "By who started it, or the owner and admins (`forbidden` otherwise). Its chat goes with it; the files its messages pointed to stay." })
  @ApiNoContentResponse({ description: "Deleted." })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string): Promise<void> {
    await this.campaigns.remove(caller, user.id, campaignId);
  }
}
