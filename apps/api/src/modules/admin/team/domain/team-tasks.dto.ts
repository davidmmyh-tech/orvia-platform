/** What the staff's task routes answer (docs/features/plan-and-tasks.md). Never a task's or a draft's text. */
import { ApiProperty } from "@nestjs/swagger";
import { ROLE_IDS, ROLE_TEAMS, type RoleId, type RoleTeam, TASK_ERRORS, TASK_STATUSES, type TaskError, type TaskStatusName } from "@/modules/core/team/team.module";

export class TaskStatusCountDto {
  @ApiProperty({ enum: TASK_STATUSES, enumName: "TaskStatus" })
  status: TaskStatusName;

  @ApiProperty({ example: 12 })
  tasks: number;
}

export class TaskRoleNumbersDto {
  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId" })
  role: RoleId;

  @ApiProperty({ enum: ROLE_TEAMS, enumName: "RoleTeam", description: "The team the role belongs to." })
  team: RoleTeam;

  @ApiProperty({ description: "Tasks given to the role in the period, in any status.", example: 30 })
  tasks: number;

  @ApiProperty({ description: "AI calls made for the role in the period: text, pictures and 3D models.", example: 120 })
  calls: number;

  @ApiProperty({ description: "The AI credits those calls used, in all.", example: 240 })
  credits: number;

  @ApiProperty({ description: "Of them, a campaign's chat and its summaries (the role that leads the chat).", example: 90 })
  chatCredits: number;

  @ApiProperty({ description: "Of them, writing plans.", example: 30 })
  planCredits: number;

  @ApiProperty({ description: "Of them, talks with the role alone.", example: 20 })
  talkCredits: number;

  @ApiProperty({ description: "Of them, its tasks: drafts, pictures and 3D models.", example: 100 })
  taskCredits: number;

  @ApiProperty({ description: "Of them, drafting a store's site: the Web designer's draft and the Designer's pictures for it.", example: 0 })
  siteCredits: number;

  @ApiProperty({ description: "Of them, preparing products for a store: the Store manager's drafts.", example: 0 })
  catalogCredits: number;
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

  @ApiProperty({ type: [TaskRoleNumbersDto], description: "Every role's work over the last `roleDays` days, in the roles' order. Read from the AI call records, so work that is not a task (chat, plans, talks) is counted." })
  byRole: TaskRoleNumbersDto[];

  @ApiProperty({ description: "The days `byRole` covers.", example: 30 })
  roleDays: number;

  @ApiProperty({ type: [TeamTaskDto], description: "Tasks that need someone: failed, stuck, or paused in the queue. The latest 100, newest first." })
  attention: TeamTaskDto[];
}
