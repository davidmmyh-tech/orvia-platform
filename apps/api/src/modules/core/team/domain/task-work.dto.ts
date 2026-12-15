/** What the routes of a task's work answer (docs/features/plan-and-tasks.md, Reviewing a draft): the task, its latest draft, and what a review sends. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import { DESIGN_FORMAT_IDS, type DesignFormat } from "./design-rules";
import { UTC_OFFSET_MAX, UTC_OFFSET_MIN } from "./post-rules";
import { TASK_STATUSES, type TaskStatusName } from "./plan.dto";
import { ROLE_IDS, type RoleId } from "./roles";
import { CHANGE_NOTE_MAX, TASK_ERRORS, type TaskError } from "./task-rules";

export class TaskPictureDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The picture, a workspace file. Null once the file is gone." })
  fileId: string | null;

  @ApiProperty({ enum: DESIGN_FORMAT_IDS, enumName: "DesignFormat", description: "Its shape: square, portrait (4:5), tall (9:16) or wide (16:9)." })
  format: DesignFormat;

  @ApiProperty({ type: [Number], description: "The posts it goes with, numbered from 1 in the Social manager's draft the task waited for. Empty: none named.", example: [1, 4] })
  forPosts: number[];
}

export class TaskDraftDto {
  @ApiProperty({ description: "1 for the first draft; each time changes are asked for, the next.", example: 1 })
  version: number;

  @ApiProperty({ description: "The text written; for a picture, what the picture was made from." })
  text: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The first picture of the set made. Null for text, and once the file is gone." })
  fileId: string | null;

  @ApiProperty({ type: [TaskPictureDto], description: "Every picture the draft made, in order. Empty for text." })
  pictures: TaskPictureDto[];

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;
}

export class TaskWorkDto {
  @ApiProperty({ format: "uuid" })
  taskId: string;

  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", description: "The role that makes it." })
  role: RoleId;

  @ApiProperty({ format: "uuid" })
  campaignId: string;

  @ApiProperty({ description: "The campaign's name in lists.", example: "Sell the winter gift sets" })
  campaignTitle: string;

  @ApiProperty({ description: "What the task asked for." })
  what: string;

  @ApiProperty({ enum: TASK_STATUSES, enumName: "TaskStatus", description: "Where the task is now. `in_review`: its draft waits for a person to approve it or ask for changes." })
  status: TaskStatusName;

  @ApiProperty({ enum: TASK_ERRORS, enumName: "TaskError", nullable: true, description: "Why a failed task failed, or why a queued one is paused. Null when nothing is wrong." })
  error: TaskError | null;

  @ApiProperty({ type: String, nullable: true, description: "The changes a person asked for, until the role's next draft is made from them." })
  changeNote: string | null;

  @ApiProperty({ type: TaskDraftDto, nullable: true, description: "Its latest draft. Null until the role made one." })
  draft: TaskDraftDto | null;

  @ApiProperty({ type: String, format: "date-time", description: "When the task last changed." })
  updatedAt: Date;
}

export class RoleOutputsDto {
  @ApiProperty({ type: [TaskWorkDto], description: "The role's tasks, cancelled ones left out: the ones to review first, then the latest changed." })
  outputs: TaskWorkDto[];
}

export class ApproveTaskDto {
  @ApiPropertyOptional({ description: "How far the person's clock is behind UTC, in minutes: what a browser's `getTimezoneOffset` gives (-120 for UTC+2). When this approval creates the campaign, its posts are scheduled on this clock. Left out: UTC.", example: -120, minimum: UTC_OFFSET_MIN, maximum: UTC_OFFSET_MAX })
  @IsOptional()
  @IsInt()
  @Min(UTC_OFFSET_MIN)
  @Max(UTC_OFFSET_MAX)
  utcOffsetMinutes?: number;
}

export class AskChangesDto {
  @ApiProperty({ minLength: 1, maxLength: CHANGE_NOTE_MAX, description: "What to change in the draft.", example: "Shorter, and open with the free delivery." })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(CHANGE_NOTE_MAX)
  note: string;
}
