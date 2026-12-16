/** What the staff's task routes answer (docs/features/plan-and-tasks.md). Never a task's or a draft's text. */
import { ApiProperty } from "@nestjs/swagger";
import { ROLE_IDS, type RoleId, TASK_ERRORS, TASK_STATUSES, type TaskError, type TaskStatusName } from "@/modules/core/team/team.module";

export class TaskStatusCountDto {
  @ApiProperty({ enum: TASK_STATUSES, enumName: "TaskStatus" })
  status: TaskStatusName;

  @ApiProperty({ example: 12 })
  tasks: number;
}

export class TaskRoleNumbersDto {
  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId" })
  role: RoleId;

  @ApiProperty({ description: "Tasks given to the role, in any status.", example: 30 })
  tasks: number;

  @ApiProperty({ description: "The AI credits its tasks used.", example: 240 })
  credits: number;
}

export class TeamTaskDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid" })
  accountId: string;

  @ApiProperty({ format: "uuid" })
  workspaceId: string;

  @ApiProperty({ example: "Tote House" })
  workspaceName: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Null for work a person asked of the Product designer directly: it belongs to no campaign." })
  campaignId: string | null;

  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId" })
  role: RoleId;

  @ApiProperty({ enum: TASK_STATUSES, enumName: "TaskStatus" })
  status: TaskStatusName;

  @ApiProperty({ enum: TASK_ERRORS, enumName: "TaskError", nullable: true, description: "Why it failed, or why it is paused in the queue." })
  error: TaskError | null;

  @ApiProperty({ description: "Working longer than the stuck limit: its worker died or lost it." })
  stuck: boolean;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When it last started working." })
  startedAt: Date | null;

  @ApiProperty({ type: String, format: "date-time" })
  updatedAt: Date;

  @ApiProperty({ example: 4 })
  credits: number;
}

export class TeamTasksDto {
  @ApiProperty({ type: [TaskStatusCountDto], description: "Every status, in the statuses' order." })
  byStatus: TaskStatusCountDto[];

  @ApiProperty({ description: "Tasks working longer than `stuckMinutes`.", example: 0 })
  stuck: number;

  @ApiProperty({ description: "How long a task may work before it counts as stuck.", example: 30 })
  stuckMinutes: number;

  @ApiProperty({ type: [TaskRoleNumbersDto], description: "In the roles' order." })
  byRole: TaskRoleNumbersDto[];

  @ApiProperty({ type: [TeamTaskDto], description: "Tasks that need someone: failed, stuck, or paused in the queue. The latest 100, newest first." })
  attention: TeamTaskDto[];
}
