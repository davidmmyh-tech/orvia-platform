/** What a shopper sends to a store, and what the merchant reads and changes of it (docs/features/sites/messages.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { CursorPageDto } from "@/common/responses/cursor-page";
import { MESSAGE_BOUNDS, MESSAGE_LANGUAGES, STORE_MESSAGE_KINDS, STORE_MESSAGE_SOURCES, STORE_MESSAGE_STATUSES, type StoreMessageKindKey, type StoreMessageSourceKey, type StoreMessageStatusKey } from "./message-rules";

export class CreateStoreMessageDto {
  @ApiProperty({ enum: STORE_MESSAGE_KINDS, enumName: "StoreMessageKind" })
  @IsIn(STORE_MESSAGE_KINDS)
  kind!: StoreMessageKindKey;

  @ApiProperty({ minLength: 1, maxLength: MESSAGE_BOUNDS.body })
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGE_BOUNDS.body)
  body!: string;

  @ApiPropertyOptional({ maxLength: MESSAGE_BOUNDS.name })
  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_BOUNDS.name)
  name?: string;

  @ApiPropertyOptional({ maxLength: MESSAGE_BOUNDS.email, description: "An email or a phone, at least one (`validation_failed` on `email` with `required`)." })
  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_BOUNDS.email)
  email?: string;

  @ApiPropertyOptional({ maxLength: MESSAGE_BOUNDS.phone, description: "An Egyptian mobile, written any usual way (`validation_failed` on `phone` with `invalid` otherwise)." })
  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_BOUNDS.phone)
  phone?: string;

  @ApiProperty({ enum: MESSAGE_LANGUAGES, description: "The language of the page it was written on." })
  @IsIn(MESSAGE_LANGUAGES)
  language!: (typeof MESSAGE_LANGUAGES)[number];

  @ApiPropertyOptional({ enum: STORE_MESSAGE_SOURCES, enumName: "StoreMessageSource", description: "Default `contact`; `chat_away` from the chat bubble while the store is away." })
  @IsOptional()
  @IsIn(STORE_MESSAGE_SOURCES)
  source?: StoreMessageSourceKey;
}

export class StoreMessageDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: STORE_MESSAGE_KINDS, enumName: "StoreMessageKind" })
  kind!: StoreMessageKindKey;

  @ApiProperty({ enum: STORE_MESSAGE_SOURCES, enumName: "StoreMessageSource" })
  source!: StoreMessageSourceKey;

  @ApiProperty({ enum: STORE_MESSAGE_STATUSES, enumName: "StoreMessageStatus" })
  status!: StoreMessageStatusKey;

  @ApiProperty()
  body!: string;

  @ApiProperty({ type: String, nullable: true })
  name!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "As kept: `+20` and the number." })
  phone!: string | null;

  @ApiProperty({ enum: MESSAGE_LANGUAGES })
  language!: string;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;
}

export class StoreMessagesPageDto extends CursorPageDto(StoreMessageDto) {
  @ApiProperty({ description: "Messages not opened yet, in every status filter." })
  unread!: number;
}

export class ListStoreMessagesQuery {
  @ApiPropertyOptional({ enum: ["open", "done"], description: "`open` (default): new and read; `done`: dealt with." })
  @IsOptional()
  @IsIn(["open", "done"])
  status?: "open" | "done";

  @ApiPropertyOptional({ enum: STORE_MESSAGE_KINDS, enumName: "StoreMessageKind" })
  @IsOptional()
  @IsIn(STORE_MESSAGE_KINDS)
  kind?: StoreMessageKindKey;

  @ApiPropertyOptional({ description: "`nextCursor` of the page before." })
  @IsOptional()
  @IsString()
  cursor?: string;
}

export class SetStoreMessageStatusDto {
  @ApiProperty({ enum: STORE_MESSAGE_STATUSES, enumName: "StoreMessageStatus" })
  @IsIn(STORE_MESSAGE_STATUSES)
  status!: StoreMessageStatusKey;
}

/** How many of the store's messages are not opened yet. */
export class StoreMessagesUnreadDto {
  @ApiProperty({ minimum: 0, description: "Messages still `new`, and open chats with a line nobody has read. Zero for a workspace with no store." })
  unread!: number;

  @ApiProperty({ minimum: 0, description: "Of `unread`, the open chats with a line nobody has read." })
  chats!: number;
}

/** One workspace's new messages, in the top bar's list. */
export class WorkspaceInboxDto {
  @ApiProperty({ format: "uuid" })
  workspaceId!: string;

  @ApiProperty({ description: "The workspace's name, as the person sees it in their list." })
  name!: string;

  @ApiProperty({ minimum: 0, description: "Its store's messages still `new`, and open chats with a line nobody has read. Zero for a workspace with no store." })
  unread!: number;

  @ApiProperty({ minimum: 0, description: "Of `unread`, the open chats with a line nobody has read: the top bar opens the chats when only they wait." })
  chats!: number;
}

/** What waits for a person across every workspace they can open. */
export class MyInboxDto {
  @ApiProperty({ type: [WorkspaceInboxDto], description: "Every workspace the person can open and use now (none of an account scheduled for deletion or suspended), in their list's order." })
  workspaces!: WorkspaceInboxDto[];

  @ApiProperty({ minimum: 0, description: "The sum of `unread`." })
  unread!: number;
}

/** Whether the request's store draws its message form now. */
export class StoreMessageFormDto {
  @ApiProperty({ description: "True when the `store_messages` flag is on and the store is public: its contact page shows the form." })
  open!: boolean;
}

/** Messages and chats across every store, for staff: counts only. */
export class InboxNumbersDto {
  @ApiProperty({ description: "How many days back `messages` and `chats` count." })
  days!: number;

  @ApiProperty({ minimum: 0, description: "Messages shoppers sent in those days, from contact pages and away bubbles." })
  messages!: number;

  @ApiProperty({ minimum: 0, description: "Chats shoppers started in those days." })
  chats!: number;

  @ApiProperty({ minimum: 0, description: "Open chats waiting for an answer now, past the time the shopper is asked for a contact." })
  unanswered!: number;

  @ApiProperty({ minimum: 0, description: "Stores whose owner turned the chat on (it shows only while the store is public and the flag is on)." })
  chatOn!: number;
}
