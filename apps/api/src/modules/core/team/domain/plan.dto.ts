/** What the plan routes take and answer (docs/features/plan-and-tasks.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { TASK_WHAT_MAX } from "./plan-rules";
import { ROLE_IDS, type RoleId } from "./roles";
import { TASK_ERRORS, type TaskError } from "./task-rules";

export const PLAN_STATES = ["none", "draft", "approved"] as const;
export type PlanState = (typeof PLAN_STATES)[number];
export const TASK_STATUSES = ["queued", "waiting", "working", "in_review", "approved", "changes_requested", "failed", "cancelled"] as const;
export type TaskStatusName = (typeof TASK_STATUSES)[number];

export class PlanProductDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Classic tote" })
  name: string;
}

export class PlanTaskDto {
  @ApiProperty({ format: "uuid", description: "The same id before and after the plan is approved." })
  id: string;

  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", description: "The role that makes it." })
  role: RoleId;

  @ApiProperty({ description: "What to make.", example: "A landing page for the gift sets", maxLength: TASK_WHAT_MAX })
  what: string;

  @ApiProperty({ type: [PlanProductDto], description: "The brief products it is about. One removed from the brief since is left out." })
  products: PlanProductDto[];

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The task whose approved draft this one starts from." })
  waitsForId: string | null;

  @ApiProperty({ enum: TASK_STATUSES, enumName: "TaskStatus", nullable: true, description: "Null while the plan is a draft: nothing runs before it is approved." })
  status: TaskStatusName | null;

  @ApiProperty({
    enum: TASK_ERRORS,
    enumName: "TaskError",
    nullable: true,
    description: "Why a failed task failed, or why a queued one is paused (it is tried again by itself). Null when nothing is wrong.",
  })
  error: TaskError | null;

  @ApiProperty({ description: "The AI credits its drafts used so far. 0 before it ran.", example: 4 })
  credits: number;
}

export class PlanDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The plan, to rate it (`feedback_rate`, kind `campaign_plan`). Null without one." })
  id: string | null;

  @ApiProperty({ enum: PLAN_STATES, enumName: "PlanState", description: "`none`: no plan was asked for yet. `draft`: the person can edit it, ask again or approve it. `approved`: its lines are tasks." })
  status: PlanState;

  @ApiProperty({ type: [PlanTaskDto], description: "In the plan's order." })
  tasks: PlanTaskDto[];

  @ApiProperty({ description: "The AI credits writing the plan used.", example: 3 })
  credits: number;

  @ApiProperty({ type: String, nullable: true, description: "Who asked for it. Null without a plan, or once that person is deleted.", example: "Test Owner" })
  askedByName: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  approvedAt: Date | null;

  @ApiProperty({ type: String, nullable: true, example: "Test Owner" })
  approvedByName: string | null;
}

const trimmed = ({ value }: { value: unknown }) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : value);

export class EditPlanTaskDto {
  @ApiProperty({ minLength: 1, maxLength: TASK_WHAT_MAX, example: "A landing page for the gift sets, with the winter offer first" })
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(TASK_WHAT_MAX)
  what: string;
}

export class DraftPlanDto {
  @ApiPropertyOptional({ maxLength: 1_000, description: "Asked again: what to change in the plan as it is. Left out: a new plan.", example: "Fewer posts, and a page for the gift sets first." })
  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  note?: string;
}
