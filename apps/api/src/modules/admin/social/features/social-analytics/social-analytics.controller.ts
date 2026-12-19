import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { AnalyticsRequests, AnalyticsWatch, SocialAnalyticsDto } from "@/modules/core/social/social.module";

/** Social analytics, for staff (docs/features/social-analytics.md): numbers, and bringing a failed history in again. Never a post's text or an account's handle. */
@ApiTags("social", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors), `csrf_invalid`, or `social_closed` (importing again with the flag `social_publishing` off)" })
@StaffOnly("admin")
@Controller("social/analytics")
export class SocialAnalyticsController {
  constructor(
    private readonly watch: AnalyticsWatch,
    private readonly requests: AnalyticsRequests,
  ) {}

  @Get()
  @ApiOperation({ operationId: "socialAnalytics_get", summary: "Analytics numbers and the histories that failed", description: "Staff admins. Channel accounts by history state, accounts read late, reads and pictures over today and yesterday, what is stored, and the failed histories." })
  @ApiDataResponse(SocialAnalyticsDto)
  get(): Promise<SocialAnalyticsDto> {
    return this.watch.numbers();
  }

  @Post("accounts/:accountId/import")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "socialAnalytics_import", summary: "Bring a channel's history in again", description: "Staff admins. A failed history is put back to `waiting` and the worker starts it from the first try. One that did not fail is left as it is. Recorded as `analytics.import_retried`." })
  @ApiParam({ name: "accountId", format: "uuid", description: "The channel account (`socialAccountId`)." })
  @ApiDataResponse(SocialAnalyticsDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async importAgain(@Param("accountId", ParseUUIDPipe) accountId: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<SocialAnalyticsDto> {
    await this.requests.retryImport(accountId, staff.id);
    return this.watch.numbers();
  }
}
