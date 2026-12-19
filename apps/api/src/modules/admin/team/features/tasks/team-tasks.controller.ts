import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { TeamTasks } from "../../domain/team-tasks";
import { TeamTasksDto } from "../../domain/team-tasks.dto";

/** The team's tasks, for staff (docs/features/plan-and-tasks.md): numbers, and recovery of failed and stuck tasks. Never a task's text. */
@ApiTags("team", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
@StaffOnly("admin")
@Controller("team-tasks")
export class TeamTasksController {
  constructor(private readonly tasks: TeamTasks) {}

  @Get()
  @ApiOperation({ operationId: "teamTasks_get", summary: "Task numbers and tasks that need someone", description: "Staff admins. Tasks in each status, how many are stuck, tasks and credits by role, and the failed, stuck and paused tasks." })
  @ApiDataResponse(TeamTasksDto)
  get(): Promise<TeamTasksDto> {
    return this.tasks.get();
  }

  @Post(":taskId/retry")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "teamTasks_retry", summary: "Run a task again", description: "Staff admins. A failed task, or one stuck working, goes back in the queue. Recorded as `task.retried`." })
  @ApiParam({ name: "taskId", format: "uuid" })
  @ApiDataResponse(TeamTasksDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`task_not_retryable`: it neither failed nor is stuck." })
  retry(@Param("taskId", ParseUUIDPipe) taskId: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<TeamTasksDto> {
    return this.tasks.retry(taskId, staff.id);
  }

  @Post(":taskId/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "teamTasks_cancel", summary: "Cancel a task", description: "Staff admins. A task that has not ended is cancelled, and so are the tasks waiting for it. Recorded as `task.cancelled`." })
  @ApiParam({ name: "taskId", format: "uuid" })
  @ApiDataResponse(TeamTasksDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`task_not_cancellable`: it is in review, approved or already cancelled." })
  cancel(@Param("taskId", ParseUUIDPipe) taskId: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<TeamTasksDto> {
    return this.tasks.cancel(taskId, staff.id);
  }
}
