import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiServiceUnavailableResponse, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { SOCIAL_CHANNELS, type SocialChannel } from "@/infra/providers/social/social.port";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AnalyticsRequests } from "@/modules/core/social/social.module";
import {
  AnalyticsAudienceDto,
  AnalyticsAudienceQueryDto,
  AnalyticsCampaignDto,
  AnalyticsCampaignsDto,
  AnalyticsCommentsDto,
  AnalyticsCommentsQueryDto,
  AnalyticsOverviewDto,
  AnalyticsPatternsDto,
  AnalyticsPatternsQueryDto,
  AnalyticsPostDetailDto,
  AnalyticsPostDto,
  AnalyticsPostsPageDto,
  AnalyticsPostsQueryDto,
  AnalyticsRangeQueryDto,
  AnalyticsRefreshDto,
} from "./analytics.dto";
import { AnalyticsAudienceService } from "./analytics-audience.service";
import { AnalyticsCampaignsService } from "./analytics-campaigns.service";
import { AnalyticsOverviewService } from "./analytics-overview.service";
import { AnalyticsPostsService } from "./analytics-posts.service";
import { PostCommentsService } from "./post-comments.service";

const closed = ApiForbiddenResponse({ type: ErrorResponse, description: "`social_closed` (flag `social_publishing` off, or no provider configured), or the workspace refusals: `account_pending_deletion`, `account_suspended`." });
const closedOrMember = ApiForbiddenResponse({ type: ErrorResponse, description: "`social_closed`, `forbidden` (a member), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." });
const badRange = ApiBadRequestResponse({ type: ErrorResponse, description: "`analytics_range`: `from` and `to` are not two days in order, or are more than 366 days apart. `validation_failed`." });

/**
 * How a workspace's channels, posts and campaigns do (docs/features/social-analytics.md). Members
 * read; the owner and admins ask for a refresh or for a failed history again. Everything is read
 * from what the worker kept, except a post's comments, which are read from the channel.
 */
@ApiTags("analytics")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/analytics")
export class AnalyticsController {
  constructor(
    private readonly overviews: AnalyticsOverviewService,
    private readonly postsService: AnalyticsPostsService,
    private readonly campaignsService: AnalyticsCampaignsService,
    private readonly audiences: AnalyticsAudienceService,
    private readonly commentsService: PostCommentsService,
    private readonly requests: AnalyticsRequests,
  ) {}

  @Get("overview")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_overview", summary: "The channels' numbers over a period", description: "Each number with the same number over the period of the same length just before, the days of the period, followers per channel, and the best posts. A channel whose history is still coming in answers what is there so far." })
  @ApiDataResponse(AnalyticsOverviewDto)
  @badRange
  @closed
  overview(@CurrentMember() caller: Membership, @Query() query: AnalyticsRangeQueryDto): Promise<AnalyticsOverviewDto> {
    return this.overviews.overview(caller.workspaceId!, query);
  }

  @Get("patterns")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_patterns", summary: "When posts do best, and what kind", description: "Of the posts published in the period: the weekdays and hours they went out with their mean engagement rate, and the mean reach and rate of each kind of post." })
  @ApiDataResponse(AnalyticsPatternsDto)
  @badRange
  @closed
  patterns(@CurrentMember() caller: Membership, @Query() query: AnalyticsPatternsQueryDto): Promise<AnalyticsPatternsDto> {
    return this.overviews.patterns(caller.workspaceId!, query);
  }

  @Get("posts")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_posts", summary: "The posts published in a period", description: "Ours and those made elsewhere, with their numbers as they stand now, 30 a page." })
  @ApiDataResponse(AnalyticsPostsPageDto)
  @badRange
  @closed
  posts(@CurrentMember() caller: Membership, @Query() query: AnalyticsPostsQueryDto): Promise<AnalyticsPostsPageDto> {
    return this.postsService.list(caller.workspaceId!, query);
  }

  @Get("posts/:channelPostId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_post", summary: "One post", description: "Its numbers, how they grew day by day since we started keeping it, and how it stands against its channel's posts of the last 90 days." })
  @ApiDataResponse(AnalyticsPostDetailDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such post in this workspace (its channel may have been disconnected)." })
  @closed
  post(@CurrentMember() caller: Membership, @Param("channelPostId", ParseUUIDPipe) channelPostId: string): Promise<AnalyticsPostDetailDto> {
    return this.postsService.one(caller.workspaceId!, channelPostId);
  }

  @Get("own-posts/:postId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_ownPost", summary: "How a post we published stands", description: "By our own post's id, for the calendar: its numbers on its channel as they stand now, and the id its analytics page is opened by." })
  @ApiDataResponse(AnalyticsPostDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the post did not go out, or its channel has not been read since." })
  @closed
  ownPost(@CurrentMember() caller: Membership, @Param("postId", ParseUUIDPipe) postId: string): Promise<AnalyticsPostDto> {
    return this.postsService.own(caller.workspaceId!, postId);
  }

  @Get("posts/:channelPostId/comments")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_comments", summary: "A post's comments", description: "Read from the channel when asked, newest first, and not kept: an answer is held for 10 minutes. `not_given`: the channel gives none for this post or this kind of account." })
  @ApiDataResponse(AnalyticsCommentsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such post in this workspace." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`comments_unavailable`: the channel or the provider did not answer, or the hourly limit of comment reads is reached. The rest of the post's page stands." })
  @closed
  comments(@CurrentMember() caller: Membership, @Param("channelPostId", ParseUUIDPipe) channelPostId: string, @Query() query: AnalyticsCommentsQueryDto): Promise<AnalyticsCommentsDto> {
    return this.commentsService.of(caller.workspaceId!, channelPostId, query.cursor ?? null);
  }

  @Get("audience")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_audience", summary: "Who follows a channel", description: "The latest weekly reading: shares by age, gender, country and city. Never a person." })
  @ApiDataResponse(AnalyticsAudienceDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @closed
  audience(@CurrentMember() caller: Membership, @Query() query: AnalyticsAudienceQueryDto): Promise<AnalyticsAudienceDto> {
    return this.audiences.of(caller.workspaceId!, query.channel);
  }

  @Get("campaigns")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_campaigns", summary: "How campaigns do over a period", description: "Each campaign that has posts: those planned, those published in the period, and the sum of the published ones' numbers." })
  @ApiDataResponse(AnalyticsCampaignsDto)
  @badRange
  @closed
  campaigns(@CurrentMember() caller: Membership, @Query() query: AnalyticsRangeQueryDto): Promise<AnalyticsCampaignsDto> {
    return this.campaignsService.list(caller.workspaceId!, query);
  }

  @Get("campaigns/:campaignId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "analytics_campaign", summary: "One campaign", description: "Over all its time: its numbers, the same by channel and by day, and its posts ranked." })
  @ApiDataResponse(AnalyticsCampaignDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such campaign in this workspace." })
  @closed
  campaign(@CurrentMember() caller: Membership, @Param("campaignId", ParseUUIDPipe) campaignId: string): Promise<AnalyticsCampaignDto> {
    return this.campaignsService.one(caller.workspaceId!, campaignId);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "analytics_refresh", summary: "Read the channels now", description: "The worker reads the workspace's connected channels within a minute. Once every 15 minutes per workspace. Recorded as `analytics.refreshed`." })
  @ApiDataResponse(AnalyticsRefreshDto)
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`analytics_refreshed_recently` (details `retryAfter`, in seconds)." })
  @closedOrMember
  async refresh(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<AnalyticsRefreshDto> {
    return { refreshAt: await this.requests.refresh(caller.workspaceId!, user.id) };
  }

  @Post("channels/:channel/import")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("admin")
  @ApiParam({ name: "channel", enum: SOCIAL_CHANNELS, enumName: "PostChannel" })
  @ApiOperation({ operationId: "analytics_import", summary: "Bring a channel's history in again", description: "After it failed: the worker starts over from the first try. A history that did not fail is left as it is. Recorded as `analytics.import_requested`." })
  @ApiNoContentResponse({ description: "Asked for, or nothing to do." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the channel has no account." })
  @closedOrMember
  importAgain(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("channel") channel: string): Promise<void> {
    if (!(SOCIAL_CHANNELS as readonly string[]).includes(channel)) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such channel");
    return this.requests.importAgain(caller.workspaceId!, channel as SocialChannel, user.id);
  }
}
