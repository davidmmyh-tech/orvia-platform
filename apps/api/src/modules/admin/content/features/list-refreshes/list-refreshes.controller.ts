import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse } from "../../../../../common/responses/api-data-response";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { refreshInclude, LandingRefreshDto, toLandingRefresh } from "../../domain/landing-refresh.dto";

const LIST_LIMIT = 20;

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/refreshes")
export class ListRefreshesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    operationId: "content_listRefreshes",
    summary: "Recent landing refreshs",
    description: `Any signed-in staff member. Newest first, the latest ${LIST_LIMIT}.`,
  })
  @ApiDataListResponse(LandingRefreshDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  async list(): Promise<LandingRefreshDto[]> {
    const refreshes = await this.prisma.landingRefresh.findMany({ include: refreshInclude, orderBy: { requestedAt: "desc" }, take: LIST_LIMIT });
    return refreshes.map(toLandingRefresh);
  }
}
