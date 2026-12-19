import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { PostPublisher, SocialNumbersDto } from "@/modules/core/social/social.module";

/** Social publishing, for staff (docs/features/social-publishing.md): numbers, and sending a failed post again. Never a post's text or an account's handle. */
@ApiTags("social", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors), `csrf_invalid`, or `social_closed` (retrying with the flag `social_publishing` off)" })
@StaffOnly("admin")
@Controller("social")
export class SocialNumbersController {
  constructor(private readonly publisher: PostPublisher) {}

  @Get()
  @ApiOperation({ operationId: "socialNumbers_get", summary: "Publishing numbers and posts that need someone", description: "Staff admins. Posts in each state, failed and missed posts by reason, posts stuck publishing, connected accounts by channel, and the failed, missed and stuck posts." })
  @ApiDataResponse(SocialNumbersDto)
  get(): Promise<SocialNumbersDto> {
    return this.publisher.numbers();
  }

  @Post("posts/:postId/retry")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "socialNumbers_retry", summary: "Send a post again", description: "Staff admins. A failed or missed post is sent to its channel at once. Recorded as `post.retried`." })
  @ApiParam({ name: "postId", format: "uuid" })
  @ApiDataResponse(SocialNumbersDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`post_not_sendable`: it neither failed nor was missed." })
  async retry(@Param("postId", ParseUUIDPipe) postId: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<SocialNumbersDto> {
    await this.publisher.retry(postId, staff.id);
    return this.publisher.numbers();
  }
}
