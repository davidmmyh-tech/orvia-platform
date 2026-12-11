import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse } from "../../../../../common/responses/api-data-response";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { deployInclude, LandingDeployDto, toLandingDeploy } from "../../domain/landing-deploy.dto";

const LIST_LIMIT = 20;

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/deploys")
export class ListDeploysController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    operationId: "content_listDeploys",
    summary: "Recent landing refreshs",
    description: `Any signed-in staff member. Newest first, the latest ${LIST_LIMIT}.`,
  })
  @ApiDataListResponse(LandingDeployDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  async list(): Promise<LandingDeployDto[]> {
    const deploys = await this.prisma.landingDeploy.findMany({ include: deployInclude, orderBy: { requestedAt: "desc" }, take: LIST_LIMIT });
    return deploys.map(toLandingDeploy);
  }
}
