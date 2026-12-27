import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { SiteFillAgainDto, SiteFillCostDto, SiteFillCostQuery, SiteFillDto, SiteFills, SiteFillStateDto, StartSiteFillDto, Stores } from "@/modules/core/sites/sites.module";

const closed = "`sites_closed` (flag `sites` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";

/**
 * The fill action in the dashboard's editor (docs/features/sites/fill.md): the account's owner
 * and admins ask for the store's texts to be written from its brief; anyone who can open the
 * workspace sees whether a run is going and how the last one ended.
 */
@ApiTags("store")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/store/site/fill")
export class SiteFillController {
  constructor(
    private readonly stores: Stores,
    private readonly fills: SiteFills,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "store_siteFill", summary: "The store's last run of the fill action", description: "Asked again while a run is `queued` or `working`. A run nobody is working on after 10 minutes reads as `failed`." })
  @ApiDataResponse(SiteFillStateDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  async latest(@CurrentMember() caller: Membership): Promise<SiteFillStateDto> {
    await this.stores.assertOpen();
    return { latest: await this.fills.latest(caller.workspaceId!) };
  }

  // Before `:fillId`, which would take it for an id.
  @Get("cost")
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "store_siteFillCost",
    summary: "What a run would take",
    description: "The most each part of a run asked for now may take, in credits: worked out from the calls it would make, at the price they are held at. What it really took is on the run once it has ended, and is usually less. Nothing is asked for or held.",
  })
  @ApiDataResponse(SiteFillCostDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`store_not_set_up`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${closed} \`forbidden\`: a member; only the owner and admins ask.` })
  async cost(@CurrentMember() caller: Membership, @Query() query: SiteFillCostQuery): Promise<SiteFillCostDto> {
    await this.stores.assertOpen();
    return this.fills.cost(caller.workspaceId!, query);
  }

  @Get(":fillId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "store_getSiteFill", summary: "One run of the fill action", description: "By its id, for the chat that asked for it: the store may have had others since." })
  @ApiDataResponse(SiteFillDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no run with this id in this workspace." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  async get(@CurrentMember() caller: Membership, @Param("fillId", ParseUUIDPipe) fillId: string): Promise<SiteFillDto> {
    await this.stores.assertOpen();
    return this.fills.byId(caller.workspaceId!, fillId);
  }

  @Post()
  @WorkspaceAccess("admin")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    operationId: "store_fillSite",
    summary: "Write the site's texts from the brief",
    description:
      "Starts one run: the Web designer writes every text the template takes from the brief, in the store's languages, and chooses the sections and layout; with `pictures` the Designer makes pictures at the same time. Or one group again, with a note. On a store that is a draft the run writes the site; on a public store it writes nothing and ends as a proposal (`proposal: open`). It uses AI credits; what it took is on the run once it has ended. The run is the worker's: read it with `store_siteFill`. What only the run can meet (`credits_exhausted`, `plan_required`, `ai_unavailable`) ends it as `failed` with that key.",
  })
  @ApiDataResponse(SiteFillDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `group` with `nothing_to_fill` (no such group, or none of its settings is a text written from the brief), or `note` too long; `videoPhotos` with `exists` (not pictures of this workspace)." })
  @ApiConflictResponse({
    type: ErrorResponse,
    description: "`store_not_set_up`; `site_proposal_open` (a proposal waits to be approved or discarded); `site_out_of_date` (the editor shows another template or version); `brief_incomplete`; `site_fill_running` (one run at a time per store).",
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed`, `forbidden` (a member: only the owner and admins), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async start(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: StartSiteFillDto): Promise<SiteFillDto> {
    await this.stores.assertOpen();
    return this.fills.start(caller.workspaceId!, user.id, body);
  }

  @Post(":fillId/again")
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    operationId: "store_fillAgain",
    summary: "Ask for changes to a proposal",
    description: "A new run takes the open proposal's place, with what to change: it starts from what was proposed, so what the note does not touch stays, and it ends as a proposal again. Its own charge. If it fails, the last proposal is open again as it was.",
  })
  @ApiDataResponse(SiteFillDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: the note." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no open proposal with this id in this workspace (already answered)." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`site_out_of_date`: the store's template changed since; `brief_incomplete`; `site_fill_running`." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed`, `forbidden` (a member), `workspace_locked`, or the workspace refusals, `csrf_invalid`." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async again(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("fillId", ParseUUIDPipe) fillId: string, @Body() body: SiteFillAgainDto): Promise<SiteFillDto> {
    await this.stores.assertOpen();
    return this.fills.again(caller.workspaceId!, user.id, fillId, body);
  }

  @Post(":fillId/approve")
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "store_approveProposal",
    summary: "Approve a proposal: the store shows it",
    description: "Applies everything an open proposal holds, over what the settings say now, the way `store_saveSite` saves: a public store shows it within seconds. A change the site no longer takes (its picture was deleted since) is left out.",
  })
  @ApiDataResponse(SiteFillDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no open proposal with this id in this workspace (already approved or discarded)." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`site_out_of_date`: the store's template changed since the proposal was made. It stays open: discard it." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed`, `forbidden` (a member), `workspace_locked`, or the workspace refusals, `csrf_invalid`." })
  async approve(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("fillId", ParseUUIDPipe) fillId: string): Promise<SiteFillDto> {
    await this.stores.assertOpen();
    return this.fills.approve(caller.workspaceId!, user.id, fillId);
  }

  @Post(":fillId/discard")
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "store_discardProposal", summary: "Discard a proposal: the store stays as it is", description: "Pictures made for it stay in the workspace's files." })
  @ApiDataResponse(SiteFillDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no open proposal with this id in this workspace." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`sites_closed`, `forbidden` (a member), `workspace_locked`, or the workspace refusals, `csrf_invalid`." })
  async discard(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("fillId", ParseUUIDPipe) fillId: string): Promise<SiteFillDto> {
    await this.stores.assertOpen();
    return this.fills.discard(caller.workspaceId!, user.id, fillId);
  }
}
