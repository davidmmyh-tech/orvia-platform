/** Any staff member reads the latest landing refreshes and how each ended (landing-cms.md). */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse } from "@/common/responses/api-data-response";
import { LandingRefreshDto, LandingRefreshes, REFRESH_LIST_LIMIT } from "@/modules/core/content/content.module";


@ApiTags("content", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("content/refreshes")
export class ListRefreshesController {
  constructor(private readonly refreshes: LandingRefreshes) {}

  @Get()
  @ApiOperation({
    operationId: "content_listRefreshes",
    summary: "Recent landing refreshs",
    description: `Any signed-in staff member. Newest first, the latest ${REFRESH_LIST_LIMIT}.`,
  })
  @ApiDataListResponse(LandingRefreshDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  list(): Promise<LandingRefreshDto[]> {
    return this.refreshes.latest();
  }
}
