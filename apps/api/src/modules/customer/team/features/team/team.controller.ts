import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { Team, TeamDto } from "@/modules/core/team/team.module";

const readRefusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";

/**
 * A workspace's team (docs/features/team-roles.md). Anyone who can open the workspace sees it.
 */
@ApiTags("team")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/team")
export class TeamController {
  constructor(private readonly team: Team) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "team_get", summary: "The workspace's team", description: "Every role, with where its tasks are." })
  @ApiDataResponse(TeamDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership): Promise<TeamDto> {
    await this.team.assertOpen();
    return { roles: await this.team.roles(caller.workspaceId!) };
  }
}
