import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ApproveTaskDto, AskChangesDto, Tasks, TaskWorkDto, Team } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";
const notInReview = "`task_not_in_review`: its draft is not waiting for review (someone decided already, or it is being made).";

/**
 * Reviewing a task's draft (docs/features/plan-and-tasks.md, Reviewing a draft): reading it,
 * approving it, or sending it back with what to change. Anyone who can open the workspace.
 */
@ApiTags("plan")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such task in this workspace, or a workspace the caller cannot open." })
@Controller("workspaces/:workspaceId/team/tasks/:taskId")
export class TasksController {
  constructor(
    private readonly team: Team,
    private readonly tasks: Tasks,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_get", summary: "A task and its latest draft", description: "What a person reads before approving. A picture is read from the workspace's files by `draft.fileId`." })
  @ApiDataResponse(TaskWorkDto)
  async get(@CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.work(caller.workspaceId!, taskId);
  }

  @Post("approve")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_approve", summary: "Approve a task's draft", description: "The task is `approved`. A task that waited for it starts, from this draft. When it was the campaign's last open task the campaign is created, and its posts are stored on the days the Social manager planned (posts-and-calendar.md)." })
  @ApiDataResponse(TaskWorkDto)
  @ApiConflictResponse({ type: ErrorResponse, description: notInReview })
  async approve(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string, @Body() body: ApproveTaskDto): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.approve(caller.workspaceId!, taskId, user.id, body.utcOffsetMinutes);
  }

  @Post("changes")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "task_askChanges",
    summary: "Ask for changes to a task's draft",
    description: "The task is `changes_requested` and its role writes the draft again from its last draft and the note: a new version, charged like the first. The note stays on the task until that draft is made.",
  })
  @ApiDataResponse(TaskWorkDto)
  @ApiConflictResponse({ type: ErrorResponse, description: notInReview })
  async askChanges(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string, @Body() body: AskChangesDto): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.askChanges(caller.workspaceId!, taskId, user.id, body.note);
  }
}
