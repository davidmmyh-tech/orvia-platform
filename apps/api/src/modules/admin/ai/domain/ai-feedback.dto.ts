/**
 * What staff's feedback routes take and answer (output-feedback.md): the list and its filters, one
 * item with the output it is about, the review, and the numbers.
 */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { FeedbackRating, FeedbackReason, FeedbackStatus, OutputKind } from "@/generated/prisma/enums";

export const MAX_STAFF_NOTE = 2_000;

export class AiFeedbackQueryDto {
  @ApiPropertyOptional({ enum: FeedbackRating, enumName: "FeedbackRating" })
  @IsOptional()
  @IsIn(Object.values(FeedbackRating))
  rating?: FeedbackRating;

  @ApiPropertyOptional({ enum: FeedbackReason, enumName: "FeedbackReason", description: "Only reports with this reason." })
  @IsOptional()
  @IsIn(Object.values(FeedbackReason))
  reportReason?: FeedbackReason;

  @ApiPropertyOptional({ description: "Only this model, in the provider's naming.", example: "anthropic:claude@haiku-4.5" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  model?: string;

  @ApiPropertyOptional({ description: "Only this AI action.", example: "chat" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  action?: string;

  @ApiPropertyOptional({ enum: OutputKind, enumName: "OutputKind", description: "Only this kind of output." })
  @IsOptional()
  @IsIn(Object.values(OutputKind))
  kind?: OutputKind;

  @ApiPropertyOptional({ enum: FeedbackStatus, enumName: "FeedbackStatus" })
  @IsOptional()
  @IsIn(Object.values(FeedbackStatus))
  status?: FeedbackStatus;

  @ApiPropertyOptional({ format: "uuid", description: "Only this workspace." })
  @IsOptional()
  @IsUUID()
  workspaceId?: string;

  @ApiPropertyOptional({ format: "date", description: "Given on or after this UTC day.", example: "2026-12-01" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ format: "date", description: "Given on or before this UTC day.", example: "2026-12-31" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;
}

export class AiFeedbackItemDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;

  @ApiProperty({ format: "uuid" })
  workspaceId: string;

  @ApiProperty({ example: "Spring campaign" })
  workspaceName: string;

  @ApiProperty({ enum: OutputKind, enumName: "OutputKind" })
  outputKind: OutputKind;

  @ApiProperty({ description: "The AI action behind the output.", example: "chat" })
  action: string;

  @ApiProperty({ type: String, nullable: true, description: "The model that wrote the output, copied when the feedback was given.", example: "anthropic:claude@haiku-4.5" })
  model: string | null;

  @ApiProperty({ type: String, nullable: true, example: "simulated" })
  provider: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The agent role that wrote it, when there is one." })
  role: string | null;

  @ApiProperty({ enum: FeedbackRating, enumName: "FeedbackRating" })
  rating: FeedbackRating;

  @ApiProperty({ enum: FeedbackReason, enumName: "FeedbackReason", nullable: true })
  reportReason: FeedbackReason | null;

  @ApiProperty({ type: String, nullable: true, description: "The first line of the person's notes, cut at 120 characters. Null without notes (or once they are removed, 12 months on)." })
  notesStart: string | null;

  @ApiProperty({ enum: FeedbackStatus, enumName: "FeedbackStatus" })
  status: FeedbackStatus;
}

export class AiFeedbackPageDto {
  @ApiProperty({ type: [AiFeedbackItemDto], description: "Newest first." })
  items: AiFeedbackItemDto[];

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 50 })
  pageSize: number;
}

export class AiFeedbackOutputDto {
  @ApiProperty({ description: "What the person rated: the reply's text.", example: "Three ideas for your spring campaign: …" })
  content: string;

  @ApiProperty({ description: "How the reply ended.", example: "complete" })
  status: string;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;
}

export class AiFeedbackDetailDto extends AiFeedbackItemDto {
  @ApiProperty({ type: String, nullable: true, description: "The person's notes, whole. Personal data: never logged." })
  notes: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Who gave it; null once the person is deleted.", example: "Test Owner" })
  givenBy: string | null;

  @ApiProperty({ type: Number, nullable: true, description: "The credits the output used.", example: 3 })
  credits: number | null;

  @ApiProperty({ type: AiFeedbackOutputDto, nullable: true, description: "The output. Null once it is deleted (the feedback stays)." })
  output: AiFeedbackOutputDto | null;

  @ApiProperty({ type: String, nullable: true, description: "Staff's internal note. Never shown to the customer." })
  staffNote: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  reviewedAt: Date | null;

  @ApiProperty({ type: String, nullable: true, description: "The staff member who marked it reviewed.", example: "Test Admin" })
  reviewedBy: string | null;
}

export class AiFeedbackRequestDto {
  @ApiProperty({ type: String, nullable: true, description: "What the person asked, for a chat reply: the message it answered. Null once it is deleted." })
  request: string | null;
}

export class ReviewAiFeedbackDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: MAX_STAFF_NOTE, description: "An internal note. Empty or null clears it.", example: "Known issue with prices; raised with the team." })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(MAX_STAFF_NOTE)
  staffNote?: string | null;
}

export class AiFeedbackNumbersQueryDto {
  @ApiPropertyOptional({ format: "date", description: "From this UTC day. Default: 30 days ago.", example: "2026-12-01" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ format: "date", description: "To this UTC day, included. Default: today.", example: "2026-12-31" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}

export class AiFeedbackReasonCountDto {
  @ApiProperty({ enum: FeedbackReason, enumName: "FeedbackReason" })
  reason: FeedbackReason;

  @ApiProperty({ example: 4 })
  count: number;
}

export class AiFeedbackNumbersRowDto {
  @ApiProperty({ type: String, nullable: true, example: "anthropic:claude@haiku-4.5" })
  model: string | null;

  @ApiProperty({ example: "chat" })
  action: string;

  @ApiProperty({ example: 31 })
  good: number;

  @ApiProperty({ example: 6 })
  notGood: number;

  @ApiProperty({ description: "Not-good ratings with a reason.", example: 4 })
  reports: number;

  @ApiProperty({ description: "Reports that still have notes.", example: 2 })
  notes: number;

  @ApiProperty({ type: [AiFeedbackReasonCountDto], description: "Reports by reason, most first." })
  reasons: AiFeedbackReasonCountDto[];

  @ApiProperty({ type: Number, nullable: true, description: "Credits the rated outputs used, divided by the good ratings: what a good output costs with this model. Null without a good rating.", example: 3.4 })
  creditsPerGood: number | null;
}

export class AiFeedbackNumbersDto {
  @ApiProperty({ format: "date" })
  from: string;

  @ApiProperty({ format: "date" })
  to: string;

  @ApiProperty({ type: [AiFeedbackNumbersRowDto], description: "One row per model and action, most feedback first." })
  rows: AiFeedbackNumbersRowDto[];
}
