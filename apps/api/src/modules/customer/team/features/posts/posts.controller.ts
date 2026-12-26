import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { PostPublisher } from "@/modules/core/social/social.module";
import { ListPostsDto, PostDto, Posts, PostsDto, SavePostDto, Team } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), `social_closed` (sending again, with the flag `social_publishing` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/**
 * A workspace's posts and their calendar (docs/features/posts-and-calendar.md): reading a
 * stretch of days, changing a post's text and date, removing one. Anyone who can open the workspace.
 */
@ApiTags("posts")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such post in this workspace, or a workspace the caller cannot open." })
@Controller("workspaces/:workspaceId/posts")
export class PostsController {
  constructor(
    private readonly team: Team,
    private readonly posts: Posts,
    private readonly publisher: PostPublisher,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "posts_list", summary: "The workspace's posts for a stretch of days", description: "The posts planned from `from` to `to` (at most 62 days), earliest first, each with its way out to its channel (`publish`). A picture is read from the workspace's files by `fileId`, and a post's video by `video.fileId`." })
  @ApiDataResponse(PostsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: a date is missing or not a date, or `to` is not after `from` or too far from it." })
  async list(@CurrentMember() caller: Membership, @Query() query: ListPostsDto): Promise<PostsDto> {
    await this.team.assertOpen();
    return this.posts.list(caller.workspaceId!, query.from, query.to);
  }

  @Put(":postId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "posts_save", summary: "Change a post's text and when it is planned", description: "A post starts on the day the Social manager planned; this moves it. It goes out at that time when publishing is on. A failed or missed post moved to a time still to come is scheduled again. `video` takes the campaign's video off the post, or puts it back on." })
  @ApiDataResponse(PostDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: a field is refused; under `video` (`exists`), the campaign has no video to put on the post." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`post_published`: it went out, or is going out, and can no longer be changed." })
  async save(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("postId", ParseUUIDPipe) postId: string, @Body() body: SavePostDto): Promise<PostDto> {
    await this.team.assertOpen();
    return this.posts.save(caller.workspaceId!, postId, user.id, body);
  }

  @Post(":postId/publish")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "posts_publish", summary: "Send a failed or missed post again, now", description: "The post is sent to its channel at once and answered as it stands after: `published`, still `publishing`, or `failed` with the reason. Recorded as `post.sent_again`." })
  @ApiDataResponse(PostDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`post_not_sendable`: it neither failed nor was missed." })
  async publish(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("postId", ParseUUIDPipe) postId: string): Promise<PostDto> {
    await this.team.assertOpen();
    await this.publisher.sendAgain(caller.workspaceId!, postId, user.id);
    return this.posts.get(caller.workspaceId!, postId);
  }

  @Delete(":postId")
  @HttpCode(204)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "posts_remove", summary: "Remove a post", description: "The draft it came from stays with its task." })
  @ApiNoContentResponse({ description: "Removed." })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("postId", ParseUUIDPipe) postId: string): Promise<void> {
    await this.team.assertOpen();
    await this.posts.remove(caller.workspaceId!, postId, user.id);
  }
}
