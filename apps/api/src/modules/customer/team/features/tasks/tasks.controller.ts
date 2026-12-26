import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ApproveTaskDto, AskChangesDto, PreviewAgainDto, TaskApprovalDto, TaskApprovalQueryDto, TaskApprovals, Tasks, TaskWorkDto, Team } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";
const notInReview = "`task_not_in_review`: its draft is not waiting for review (someone decided already, or it is being made).";

/**
 * Reviewing a task's draft (docs/features/plan-and-tasks.md, Reviewing a draft): reading it,
 * approving it, or sending it back with what to change. Anyone who can open the workspace.
 */
@ApiTags("plan")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such task in this workspace, or a workspace the caller cannot open." })
@Controller("workspaces/:workspaceId/team/tasks/:taskId")
export class TasksController {
  constructor(
    private readonly team: Team,
    private readonly tasks: Tasks,
    private readonly approvals: TaskApprovals,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_get", summary: "A task and its latest draft", description: "What a person reads before approving. A picture is read from the workspace's files by `draft.fileId`." })
  @ApiDataResponse(TaskWorkDto)
  async get(@CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.work(caller.workspaceId!, taskId);
  }

  @Get("approval")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_approval", summary: "What approving a draft would do", description: "Read before approving, by the rules `task_approve` follows: whether the caller may, what it starts or keeps, and when it is the campaign's last work, the posts it puts on the calendar with their days and times. Changes nothing." })
  @ApiDataResponse(TaskApprovalDto)
  @ApiConflictResponse({ type: ErrorResponse, description: notInReview })
  async approval(@CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string, @Query() query: TaskApprovalQueryDto): Promise<TaskApprovalDto> {
    await this.team.assertOpen();
    return this.approvals.of({ workspaceId: caller.workspaceId!, managesFiles: manages(caller.role) }, taskId, query.utcOffsetMinutes);
  }

  @Post("approve")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_approve", summary: "Approve a task's draft", description: "The task is `approved`. A task that waited for it starts, from this draft. When it was the campaign's last open task the campaign is created, and its posts are stored on the days the Social manager planned (posts-and-calendar.md). Work asked of the Product designer: approving a 3D model's preview (`draft.preview`) queues the full model, which comes back to review; approving anything else keeps it, saving its files to the workspace's files, which only the account's owner and admins may do." })
  @ApiDataResponse(TaskWorkDto)
  @ApiConflictResponse({ type: ErrorResponse, description: `${notInReview} Keeping work: \`storage_full\` (it does not fit the account's storage; the draft stays in review).` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${refusals} Keeping work asked of the Product designer: \`forbidden\` for a member, and \`plan_required\` with no plan.` })
  async approve(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string, @Body() body: ApproveTaskDto): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.approve({ workspaceId: caller.workspaceId!, accountId: caller.accountId, managesFiles: manages(caller.role) }, taskId, user.id, body.utcOffsetMinutes);
  }

  @Post("changes")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "task_askChanges",
    summary: "Ask for changes to a task's draft",
    description: "The task is `changes_requested` and its role writes the draft again from its last draft and the note: a new version, charged like the first. The note stays on the task until that draft is made. For a Designer's set, `picture` makes only that picture again, with the note: the others are kept, and only the one picture is charged.",
  })
  @ApiDataResponse(TaskWorkDto)
  @ApiConflictResponse({ type: ErrorResponse, description: notInReview })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: the note, or a `picture` the draft does not hold (`max`)." })
  async askChanges(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string, @Body() body: AskChangesDto): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.askChanges(caller.workspaceId!, taskId, user.id, body.note, body.picture);
  }

  @Post("again")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_previewAgain", summary: "Ask for another preview of a 3D model", description: "In place of the preview in review: made again from the same photos, as a new version, charged like the first. With a note, the product is first drawn again from the photos with that change. Only for a 3D model whose preview waits for review." })
  @ApiDataResponse(TaskWorkDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`task_not_in_review`: not a 3D model's preview waiting for review." })
  async again(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string, @Body() body: PreviewAgainDto): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.again(caller.workspaceId!, taskId, user.id, body.note);
  }

  @Post("retry")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_retryOwn", summary: "Run again work asked for directly that failed", description: "Only for a task of no campaign (asked of the Product designer) that failed: it is queued again. A campaign's task is run again from its plan (`plan_retryTask`)." })
  @ApiDataResponse(TaskWorkDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`task_not_retryable`: it did not fail, or it is a campaign's task." })
  async retry(@CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.retryOwn(caller.workspaceId!, taskId);
  }

  @Post("discard")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "task_discard", summary: "Discard work asked for directly", description: "Only for a task of no campaign (asked of the Product designer) that has not ended: it is `cancelled`, whatever it made. Files it made that nobody saved are deleted on their day." })
  @ApiDataResponse(TaskWorkDto)
  @ApiConflictResponse({ type: ErrorResponse, description: "`task_not_cancellable`: it already ended, or it is a campaign's task." })
  async discard(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.tasks.discard(caller.workspaceId!, taskId, user.id);
  }
}
