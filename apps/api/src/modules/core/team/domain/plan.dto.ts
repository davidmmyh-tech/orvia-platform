/** What the plan routes take and answer (docs/features/plan-and-tasks.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { Type } from "class-transformer";
import { IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from "class-validator";
import { DROPPED_PARTS, type DroppedPart } from "@/modules/core/ai/ai.module";
import { TASK_WHAT_MAX } from "./plan-rules";
import { CAMPAIGN_STYLE_IDS, type CampaignStyle } from "./campaign-styles";
import { DIRECTION_MAX } from "./task-brief-rules";
import { TaskBriefDto } from "./task-brief.dto";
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

  @ApiProperty({ type: TaskBriefDto, nullable: true, description: "What was decided for it before it is made: the Designer's pictures, the Videographer's storyboard or the Web designer's page. Null for a role with none (the Social manager), and for a task planned with none. Changed with `plan_editTask` while the plan is a draft; read-only once approved." })
  brief: TaskBriefDto | null;

  @ApiProperty({ enum: DROPPED_PARTS, enumName: "DroppedPart", isArray: true, description: "Of a draft plan's task: what was decided for it and could not be prepared, also after the Team chat was asked again once (the keys of a chat's proposal). Empty once the person changes its brief, and on an approved plan." })
  dropped: DroppedPart[];
}

export class PlanDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The plan, to rate it (`feedback_rate`, kind `campaign_plan`). Null without one." })
  id: string | null;

  @ApiProperty({ enum: PLAN_STATES, enumName: "PlanState", description: "`none`: no plan was asked for yet. `draft`: the person can edit it, ask again or approve it. `approved`: its lines are tasks." })
  status: PlanState;

  @ApiProperty({ maxLength: DIRECTION_MAX, description: "The campaign's direction: the idea, the mood, the setting and the occasion, in a few lines, written by the Team chat with the plan and given to every role that makes something for the campaign. Empty when there is none. Changed with `plan_editDirection` while the plan is a draft.", example: "A warm winter evening at home: gifts being wrapped at a table, soft lamp light, the first cold week of the year." })
  direction: string;

  @ApiProperty({ enum: CAMPAIGN_STYLE_IDS, enumName: "CampaignStyle", nullable: true, description: "The campaign's look: every picture and video made for it is made in it, by the same words each time. Chosen by the Team chat with the plan, changed with `plan_editDirection` while the plan is a draft. Null without a plan, and for one from before looks.", example: "natural" })
  style: CampaignStyle | null;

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

  @ApiPropertyOptional({ type: TaskBriefDto, description: "What is decided for the task, in place of what was: the part of the task's own role (`posts`, `pictures`, `video` or `page`). Left out: the brief stays as it is." })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskBriefDto)
  brief?: TaskBriefDto;
}

export class EditPlanDirectionDto {
  @ApiProperty({ maxLength: DIRECTION_MAX, description: "The campaign's direction as the person wants it. Kept when the plan is asked for again. Empty: cleared, and the next plan writes one anew.", example: "A warm winter evening at home: gifts being wrapped at a table, soft lamp light." })
  @IsString()
  @MaxLength(DIRECTION_MAX)
  direction: string;

  @ApiPropertyOptional({ enum: CAMPAIGN_STYLE_IDS, enumName: "CampaignStyle", description: "The campaign's look. Left out: it stays as it is.", example: "retro" })
  @IsOptional()
  @IsIn(CAMPAIGN_STYLE_IDS)
  style?: CampaignStyle;
}

export class DraftPlanDto {
  @ApiPropertyOptional({ maxLength: 1_000, description: "Asked again: what to change in the plan as it is. Left out: a new plan.", example: "Fewer posts, and a page for the gift sets first." })
  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  note?: string;
}
