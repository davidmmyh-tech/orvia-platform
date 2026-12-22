/** What the routes of a task's work answer (docs/features/plan-and-tasks.md, Reviewing a draft): the task, its latest draft, and what a review sends. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from "class-validator";
import { DESIGN_FORMAT_IDS, DESIGN_PICTURES_MAX, type DesignFormat } from "./design-rules";
import { UTC_OFFSET_MAX, UTC_OFFSET_MIN } from "./post-rules";
import { TASK_STATUSES, type TaskStatusName } from "./plan.dto";
import { PRODUCT_MAKES, PRODUCT_NOTE_MAX, PRODUCT_PHOTOS_MAX, type ProductMake } from "./product-rules";
import { ROLE_IDS, type RoleId } from "./roles";
import { CHANGE_NOTE_MAX, TASK_ERRORS, type TaskError } from "./task-rules";

export class TaskPictureDto {
  @ApiProperty({ format: "uuid", description: "This picture of the set, to rate it (`feedback_rate`, kind `draft_picture`)." })
  id: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The picture, a workspace file. Null once the file is gone." })
  fileId: string | null;

  @ApiProperty({ enum: DESIGN_FORMAT_IDS, enumName: "DesignFormat", description: "Its shape: square, portrait (4:5), tall (9:16) or wide (16:9)." })
  format: DesignFormat;

  @ApiProperty({ type: [Number], description: "The posts it goes with, numbered from 1 in the Social manager's draft the task waited for. Empty: none named.", example: [1, 4] })
  forPosts: number[];
}

export class TaskDraftDto {
  @ApiProperty({ format: "uuid", description: "This draft, to rate it (`feedback_rate`, kind `task_draft`)." })
  id: string;

  @ApiProperty({ description: "1 for the first draft; each time changes are asked for, the next.", example: 1 })
  version: number;

  @ApiProperty({ description: "The text written; for a picture, what the picture was made from. Empty for a 3D model." })
  text: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The first picture of the set made, or the 3D model made (`make` is `model3d`). Null for text, and once the file is gone." })
  fileId: string | null;

  @ApiProperty({ type: [TaskPictureDto], description: "Every picture the draft made, in order. Empty for text." })
  pictures: TaskPictureDto[];

  @ApiProperty({ description: "A 3D model's cheap preview, made to judge the shape: approving it asks for the full model. False for everything else.", example: false })
  preview: boolean;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The Web designer's landing page: a custom page of the store, a draft until a person publishes it. `text` is its words. Null for everything else, and once the page is deleted." })
  pageId: string | null;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;
}

export class TaskWorkDto {
  @ApiProperty({ format: "uuid" })
  taskId: string;

  @ApiProperty({ enum: ROLE_IDS, enumName: "RoleId", description: "The role that makes it." })
  role: RoleId;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The campaign it is part of. Null for work asked for directly." })
  campaignId: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The campaign's name in lists. Null for work asked for directly.", example: "Sell the winter gift sets" })
  campaignTitle: string | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The chat the campaign was started from, or is talked about in. Null for work asked for directly." })
  chatId: string | null;

  @ApiProperty({ description: "Approved by its role's auto-approve, not by a person (team-roles.md, Auto-approve)." })
  approvedAutomatically: boolean;

  @ApiProperty({ enum: PRODUCT_MAKES, enumName: "ProductMake", nullable: true, description: "Asked of the Product designer: product shots, or a 3D model. Null for a plan's task." })
  make: ProductMake | null;

  @ApiProperty({ type: [String], format: "uuid", description: "Asked of the Product designer: the photos of the product, workspace files, the main one first; for a 3D model asked for in words, the picture it was drawn as, once drawn. Empty for a plan's task. A file may have been deleted since." })
  sourceFileIds: string[];

  @ApiProperty({ type: [String], format: "uuid", description: "A 3D model: the product alone on a plain ground, as it was drawn from each photo or from the words; what the model is made from. Empty until drawn." })
  cleanFileIds: string[];

  @ApiProperty({ description: "A 3D model whose preview a person approved: the full model is being made, or is the draft.", example: false })
  full: boolean;

  @ApiProperty({ type: Number, nullable: true, description: "While changes are asked for on one picture of a set: its place in the set, from 1. Null otherwise.", example: 2 })
  changePicture: number | null;

  @ApiProperty({ description: "What the task asked for. For work asked for directly, the person's note: empty when a 3D model was asked for without one." })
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

export class AskProductDto {
  @ApiProperty({ enum: PRODUCT_MAKES, enumName: "ProductMake", description: "`shots`: pictures of the product in the setting the note describes. `model3d`: a 3D model of the product, made from the photo alone." })
  @IsIn(PRODUCT_MAKES)
  make: ProductMake;

  @ApiPropertyOptional({ type: [String], format: "uuid", maxItems: PRODUCT_PHOTOS_MAX, description: "Photos of the product, pictures of the workspace's files, the main one first: the same product from several sides. Needed for shots. For a 3D model, left out or empty: the product is drawn from the note first. The model in use may take fewer (`productWork_options`); the first ones are used." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PRODUCT_PHOTOS_MAX)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  fileIds?: string[];

  @ApiPropertyOptional({ maxLength: PRODUCT_NOTE_MAX, description: "For shots, the setting, and needed: where the product stands, the mood, how many. For a 3D model with no photos, the product described, and needed. Otherwise it may be left out.", example: "On a marble counter in morning light, three shots" })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(PRODUCT_NOTE_MAX)
  note?: string;
}

export class ProductMakeOptionsDto {
  @ApiProperty({ description: "It can be made now: the switch is on, a model is set and priced, and the AI gate is open. An ask is still taken when false, and waits." })
  available: boolean;

  @ApiProperty({ description: "The most photos of the product one ask may send: what the model in use takes, six at most. 0: the model takes none.", example: 4 })
  maxPhotos: number;

  @ApiProperty({ description: "How many photos give the model enough to work from: four, or fewer when the model takes fewer.", example: 4 })
  recommendedPhotos: number;
}

export class ProductOptionsDto {
  @ApiProperty({ type: ProductMakeOptionsDto })
  shots: ProductMakeOptionsDto;

  @ApiProperty({ type: ProductMakeOptionsDto })
  model3d: ProductMakeOptionsDto;

  @ApiProperty({ description: "A 3D model can be asked for in words alone: the product is drawn first, then modelled from that picture." })
  model3dFromWords: boolean;
}

export class ApproveTaskDto {
  @ApiPropertyOptional({ description: "How far the person's clock is behind UTC, in minutes: what a browser's `getTimezoneOffset` gives (-120 for UTC+2). When this approval creates the campaign, its posts are scheduled on this clock. Left out: UTC.", example: -120, minimum: UTC_OFFSET_MIN, maximum: UTC_OFFSET_MAX })
  @IsOptional()
  @IsInt()
  @Min(UTC_OFFSET_MIN)
  @Max(UTC_OFFSET_MAX)
  utcOffsetMinutes?: number;
}

export class PreviewAgainDto {
  @ApiPropertyOptional({ maxLength: CHANGE_NOTE_MAX, description: "What to change in the product before the next preview. With a note the product is drawn again from the photos; without one only the model is made again.", example: "Without the price tag, lid closed." })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(CHANGE_NOTE_MAX)
  note?: string;
}

export class AskChangesDto {
  @ApiProperty({ minLength: 1, maxLength: CHANGE_NOTE_MAX, description: "What to change in the draft.", example: "Shorter, and open with the free delivery." })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(CHANGE_NOTE_MAX)
  note: string;

  @ApiPropertyOptional({ minimum: 1, maximum: DESIGN_PICTURES_MAX, description: "For a Designer's set: the one picture to make again, by its place in the set from 1. The others are kept as they are. Left out: the whole draft is made again.", example: 2 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(DESIGN_PICTURES_MAX)
  picture?: number;
}

export const TASK_GROUPS = ["needs_you", "working", "done"] as const;
export type TaskGroup = (typeof TASK_GROUPS)[number];

export class TaskListQueryDto {
  @ApiPropertyOptional({ enum: TASK_GROUPS, enumName: "TaskGroup", description: "`needs_you`: a draft to review, or failed. `working`: queued, being made, waiting or sent back. `done`: approved. Left out: all three." })
  @IsOptional()
  @IsIn(TASK_GROUPS)
  group?: TaskGroup;

  @ApiPropertyOptional({ enum: ROLE_IDS, enumName: "RoleId" })
  @IsOptional()
  @IsIn(ROLE_IDS)
  role?: RoleId;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "The chat: the tasks of its campaign." })
  @IsOptional()
  @IsUUID()
  chatId?: string;
}

export class TaskListDto {
  @ApiProperty({ type: [TaskWorkDto], description: "What needs you first (a draft to review, then failed), then what is being made, then the latest done; up to 50 each." })
  items: TaskWorkDto[];

  @ApiProperty({ description: "How many need you, in all the filters' tasks." })
  needsYou: number;
}
