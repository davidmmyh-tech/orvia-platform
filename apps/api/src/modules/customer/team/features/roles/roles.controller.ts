import { Body, Controller, Get, Param, ParseEnumPipe, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ROLE_IDS, roleIdOf, RoleOutputsDto, SetAutoApproveDto, TASK_STATUSES, Tasks, type TaskStatusName, Team, TeamRoleDto } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const notFound = "`not_found`: no such role, or a workspace the caller cannot open.";

/**
 * One role of the team (docs/features/team-roles.md): its work, and its auto-approve. The role is
 * talked to through the Team lead in the chat (plan 15); anyone in the workspace reads its work.
 */
@ApiTags("team")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
@ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
@ApiParam({ name: "roleId", enum: ROLE_IDS })
@Controller("workspaces/:workspaceId/team/roles/:roleId")
export class RolesController {
  constructor(
    private readonly team: Team,
    private readonly tasks: Tasks,
  ) {}

  @Put("auto-approve")
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "team_setAutoApprove",
    summary: "Approve a role's drafts as soon as they are ready",
    description:
      "The owner and admins. On: each draft the role makes is approved by the same approval a person makes, in the name of who switched it on, and marked as automatic. For the Social manager its posts go on the calendar and out at their time. For the Store manager a product is made as a draft, never published. Audited. The Product designer and the Team lead cannot have it (`not_found`).",
  })
  @ApiDataResponse(TeamRoleDto)
  async setAutoApprove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("roleId") roleId: string, @Body() body: SetAutoApproveDto): Promise<TeamRoleDto> {
    await this.team.assertOpen();
    return this.team.setAutoApprove(caller.workspaceId!, caller.accountId, user.id, roleIdOf(roleId), body.on);
  }

  @Get("outputs")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "roleOutputs_list", summary: "A role's work", description: "The role's tasks across the workspace's campaigns, each with its latest draft once there is one: the ones to review first, then the latest changed. Cancelled tasks are left out. A picture is read through the files routes." })
  @ApiDataResponse(RoleOutputsDto)
  @ApiQuery({ name: "status", required: false, enum: TASK_STATUSES, enumName: "TaskStatus", description: "Only the tasks in this status, for example `in_review`: what waits for a person. Left out: every task but the cancelled ones." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `status` is not a task status." })
  async outputs(@CurrentMember() caller: Membership, @Param("roleId") roleId: string, @Query("status", new ParseEnumPipe(TASK_STATUSES, { optional: true })) status?: TaskStatusName): Promise<RoleOutputsDto> {
    await this.team.assertOpen();
    return this.tasks.ofRole(caller.workspaceId!, roleIdOf(roleId), status);
  }
}
