/** Support conversations as a user and staff see them, and support's hours (docs/features/support-chat.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsBoolean, IsDefined, IsIn, IsObject, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from "class-validator";
import { ChatHoursDto } from "@/modules/core/inbox/inbox.module";
import { SUPPORT_BOUNDS, SUPPORT_FILTERS, type SupportFilter } from "./support-rules";

const STATUSES = ["waiting_on_staff", "waiting_on_merchant", "closed"] as const;
const REASONS = ["staff", "no_reply"] as const;

export class SupportLineDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: ["user", "staff"], description: "Who wrote it: the user, or Orvistra's support." })
  author!: "user" | "staff";

  @ApiProperty({ description: "Empty when the line is a picture alone." })
  body!: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Its picture, read through the side's own picture route." })
  pictureId!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The staff member's name on a staff line, as staff gave it; null on the user's lines." })
  staffName!: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;
}

export class SupportConversationDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: STATUSES, enumName: "SupportStatus" })
  status!: (typeof STATUSES)[number];

  @ApiProperty({ type: [SupportLineDto], description: "Its newest lines, oldest first. Staff notes are never here." })
  lines!: SupportLineDto[];

  @ApiProperty({ description: "Staff wrote since the user last opened it." })
  unread!: boolean;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  closedAt!: string | null;
}

export class SupportEarlierDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ description: "Its first line's words (empty for a picture)." })
  firstLine!: string;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  closedAt!: string | null;
}

/** When support next answers: a weekday (`0` Sunday to `6`) and a time, Cairo's. */
export class SupportOpeningDto {
  @ApiProperty({ minimum: 0, maximum: 6 })
  weekday!: number;

  @ApiProperty({ example: "10:00" })
  from!: string;
}

/** What the Help panel shows. */
export class MySupportDto {
  @ApiProperty({ description: "Within support's hours now." })
  open!: boolean;

  @ApiProperty({ type: SupportOpeningDto, nullable: true, description: "Outside the hours, when support next answers; null when open, or with no hours set." })
  opensAt!: SupportOpeningDto | null;

  @ApiProperty({ type: ChatHoursDto })
  hours!: ChatHoursDto;

  @ApiProperty({ example: "Africa/Cairo" })
  timeZone!: string;

  @ApiProperty({ type: SupportConversationDto, nullable: true, description: "The conversation that is not closed, or null: the next line starts one." })
  current!: SupportConversationDto | null;

  @ApiProperty({ type: [SupportEarlierDto], description: "Closed conversations, newest first, until they are deleted." })
  earlier!: SupportEarlierDto[];
}

/** A line from the user: words, a picture or both, and where they are when it starts a conversation. */
export class WriteSupportLineDto {
  @ApiPropertyOptional({ maxLength: SUPPORT_BOUNDS.line, description: "Words, a picture, or both (`validation_failed` on `body` with `required` when neither)." })
  @IsOptional()
  @IsString()
  @MaxLength(SUPPORT_BOUNDS.line)
  body?: string;

  @ApiProperty({ format: "uuid", description: "The workspace the user is in. A new conversation keeps it, and its pictures are kept there." })
  @IsUUID()
  workspaceId!: string;

  @ApiPropertyOptional({ maxLength: SUPPORT_BOUNDS.page, description: "The dashboard page's path; only the path is kept." })
  @IsOptional()
  @IsString()
  @MaxLength(SUPPORT_BOUNDS.page)
  page?: string;
}

export const supportLineBody = (extra: Record<string, object> = {}) => ({
  schema: { type: "object" as const, properties: { body: { type: "string", maxLength: SUPPORT_BOUNDS.line }, ...extra, file: { type: "string", format: "binary", description: "One picture, at most 10 MB: JPEG, PNG or WebP." } } },
});

export class SupportPictureQueryDto {
  @ApiPropertyOptional({ enum: ["thumbnail"] })
  @IsOptional()
  @IsIn(["thumbnail"])
  variant?: "thumbnail";
}

// ---- Staff ----

export class StaffSupportLineDto extends SupportLineDto {
  @ApiProperty({ description: "A staff note: never shown to the user." })
  internal!: boolean;
}

export class SupportStaffDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  name!: string;
}

export class SupportSummaryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: STATUSES, enumName: "SupportStatus" })
  status!: (typeof STATUSES)[number];

  @ApiProperty({ format: "date-time", description: "Since when it is in its status." })
  statusSince!: string;

  @ApiProperty({ description: "The user's name." })
  userName!: string;

  @ApiProperty({ type: String, nullable: true, description: "The workspace they wrote from, or null once it is gone." })
  workspaceName!: string | null;

  @ApiProperty({ description: "The last line's words (empty for a picture alone); notes are never the last line here." })
  lastLine!: string;

  @ApiProperty({ type: SupportStaffDto, nullable: true, description: "Who has it; null while unassigned." })
  staff!: SupportStaffDto | null;

  @ApiProperty({ format: "date-time" })
  lastLineAt!: string;
}

export class SupportPageDto {
  @ApiProperty({ type: [SupportSummaryDto], description: "Waiting ones oldest first; closed ones newest first." })
  items!: SupportSummaryDto[];

  @ApiProperty({ type: String, nullable: true })
  nextCursor!: string | null;
}

export class ListSupportQuery {
  @ApiPropertyOptional({ enum: SUPPORT_FILTERS, default: "unassigned" })
  @IsOptional()
  @IsIn(SUPPORT_FILTERS)
  filter?: SupportFilter;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class SupportWorkspaceDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  name!: string;
}

/** Who wrote, for staff: the user and their account's basics, with nothing of billing's controls. */
export class SupportContextDto {
  @ApiProperty({ format: "uuid" })
  userId!: string;

  @ApiProperty()
  userName!: string;

  @ApiProperty()
  userEmail!: string;

  @ApiProperty({ enum: ["en", "ar"] })
  userLocale!: string;

  @ApiProperty({ format: "uuid" })
  accountId!: string;

  @ApiProperty({ type: String, nullable: true, description: "The plan's name in English, or null on the free account." })
  plan!: string | null;

  @ApiProperty({ type: [SupportWorkspaceDto] })
  workspaces!: SupportWorkspaceDto[];

  @ApiProperty({ type: String, nullable: true, description: "The workspace they wrote from." })
  workspaceName!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The dashboard page they wrote from (its path)." })
  page!: string | null;
}

export class StaffSupportConversationDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: STATUSES, enumName: "SupportStatus" })
  status!: (typeof STATUSES)[number];

  @ApiProperty({ type: String, enum: REASONS, nullable: true, description: "Why it closed." })
  closedReason!: (typeof REASONS)[number] | null;

  @ApiProperty({ type: SupportStaffDto, nullable: true })
  staff!: SupportStaffDto | null;

  @ApiProperty({ type: [StaffSupportLineDto], description: "Its newest lines and notes, oldest first." })
  lines!: StaffSupportLineDto[];

  @ApiProperty({ type: SupportContextDto })
  context!: SupportContextDto;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;
}

export class StaffWriteSupportLineDto {
  @ApiPropertyOptional({ maxLength: SUPPORT_BOUNDS.line })
  @IsOptional()
  @IsString()
  @MaxLength(SUPPORT_BOUNDS.line)
  body?: string;

  @ApiPropertyOptional({ description: "A note for staff only: the user never sees it, and it changes no status." })
  @IsOptional()
  // Multipart sends text: "true" is a note.
  @Transform(({ value }) => value === true || value === "true")
  @IsBoolean()
  internal?: boolean;
}

export class AssignSupportDto {
  @ApiProperty({ format: "uuid", description: "A staff member who may answer (`support` or `admin`)." })
  @IsUUID()
  staffId!: string;
}

export class SupportHoursDto {
  @ApiProperty({ type: ChatHoursDto })
  hours!: ChatHoursDto;

  @ApiProperty({ example: "Africa/Cairo" })
  timeZone!: string;
}

export class SaveSupportHoursDto {
  @ApiProperty({ type: ChatHoursDto, description: "Checked by `chatHoursSchema` (`validation_failed` on `hours`)." })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ChatHoursDto)
  hours!: ChatHoursDto;
}

/** The support inbox's numbers, for the admin. */
export class SupportNumbersDto {
  @ApiProperty({ minimum: 0 })
  waitingOnStaff!: number;

  @ApiProperty({ minimum: 0, description: "Of those, nobody has taken." })
  unassigned!: number;

  @ApiProperty({ minimum: 0 })
  waitingOnMerchant!: number;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Since when the oldest one has waited on staff." })
  oldestWaitingSince!: string | null;

  @ApiProperty({ type: Number, nullable: true, description: "The median minutes to staff's first reply, over conversations started in the last 7 days that have one." })
  medianFirstReplyMinutes!: number | null;
}
