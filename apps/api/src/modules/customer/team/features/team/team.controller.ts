import { Controller, Delete, Get, Param, Put } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ROLE_IDS, roleIdOf, Team, TeamDto } from "@/modules/core/team/team.module";

const readRefusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const writeRefusals = "`team_closed` (flag `agents` off), `forbidden` (a member: only the owner and admins hire), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/**
 * A workspace's team (docs/features/team-roles.md). Anyone who can open the workspace sees it;
 * the account's owner and admins hire and let go.
 */
@ApiTags("team")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/team")
export class TeamController {
  constructor(private readonly team: Team) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "team_get", summary: "The workspace's team", description: "Every role with whether the workspace hired it, and whether the caller may hire." })
  @ApiDataResponse(TeamDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership): Promise<TeamDto> {
    await this.team.assertOpen();
    return { canHire: manages(caller.role), roles: await this.team.roles(caller.workspaceId!) };
  }

  @Put("roles/:roleId")
  @WorkspaceAccess("admin")
  @ApiParam({ name: "roleId", enum: ROLE_IDS })
  @ApiOperation({ operationId: "team_hire", summary: "Hire a role", description: "Costs nothing and no plan limits it; a role's work is charged when it runs. Hiring a role already hired changes nothing." })
  @ApiDataResponse(TeamDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such role, or a workspace the caller cannot open." })
  async hire(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("roleId") roleId: string): Promise<TeamDto> {
    await this.team.assertOpen();
    await this.team.hire(caller.accountId, caller.workspaceId!, user.id, roleIdOf(roleId));
    return this.get(caller);
  }

  @Delete("roles/:roleId")
  @WorkspaceAccess("admin")
  @ApiParam({ name: "roleId", enum: ROLE_IDS })
  @ApiOperation({ operationId: "team_letGo", summary: "Let a role go", description: "Every workspace starts with every role. A role let go gets no new work and can be hired back at any time. Letting go a role already let go changes nothing." })
  @ApiDataResponse(TeamDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such role, or a workspace the caller cannot open." })
  async letGo(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("roleId") roleId: string): Promise<TeamDto> {
    await this.team.assertOpen();
    await this.team.letGo(caller.accountId, caller.workspaceId!, user.id, roleIdOf(roleId));
    return this.get(caller);
  }
}
