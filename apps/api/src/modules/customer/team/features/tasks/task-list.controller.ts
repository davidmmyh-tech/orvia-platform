import { Controller, Get, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { TaskListDto, TaskListQueryDto, Tasks, Team } from "@/modules/core/team/team.module";

/** Every task of the workspace in one list (docs/features/plan-and-tasks.md, Tasks). Everyone who can open the workspace. */
@ApiTags("team")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/team/tasks")
export class TaskListController {
  constructor(
    private readonly team: Team,
    private readonly tasks: Tasks,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_list", summary: "The team's tasks", description: "What needs you first, then what is being made, then the latest done; filtered by group, role, campaign or chat. Each opens its review (`task_get`)." })
  @ApiDataResponse(TaskListDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`team_closed` (flag `agents` off), or the workspace refusals." })
  async list(@CurrentMember() caller: Membership, @Query() query: TaskListQueryDto): Promise<TaskListDto> {
    await this.team.assertOpen();
    return this.tasks.list(caller.workspaceId!, query);
  }
}
