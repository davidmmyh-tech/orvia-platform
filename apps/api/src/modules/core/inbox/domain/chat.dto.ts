/** A store's live chat as the shopper and the merchant see it, and its settings (docs/features/sites/messages.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsDefined, IsIn, IsObject, IsOptional, IsString, Matches, MaxLength, ValidateNested } from "class-validator";
import { CHAT_BOUNDS } from "./chat-rules";
import { MESSAGE_BOUNDS, MESSAGE_LANGUAGES } from "./message-rules";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ChatSpanDto {
  @ApiProperty({ example: "10:00", description: "`HH:mm`, 24-hour, the store's time zone." })
  @Matches(TIME)
  from!: string;

  @ApiProperty({ example: "18:00", description: "After `from`, the same day." })
  @Matches(TIME)
  to!: string;
}

/** Per weekday (`0` Sunday to `6` Saturday), up to two spans in order. */
export class ChatHoursDto {
  @ApiProperty({
    type: "object",
    additionalProperties: { type: "array", items: { $ref: "#/components/schemas/ChatSpanDto" } },
    example: { "0": [{ from: "10:00", to: "18:00" }], "5": [] },
    description: "Every weekday from `0` (Sunday) to `6`; an empty list is a day with no chat.",
  })
  @IsObject()
  days!: Record<string, ChatSpanDto[]>;
}

export class ChatSettingsDto {
  @ApiProperty({ description: "The bubble shows on the store's pages." })
  enabled!: boolean;

  @ApiProperty({ type: ChatHoursDto })
  hours!: ChatHoursDto;

  @ApiProperty({ example: "Africa/Cairo", description: "The time zone the hours are in: the store's." })
  timeZone!: string;
}

export class SaveChatSettingsDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({ type: ChatHoursDto, description: "Checked by `chatHoursSchema` (`validation_failed` on `hours`)." })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ChatHoursDto)
  hours!: ChatHoursDto;
}

export class ChatLineDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: ["shopper", "merchant"], enumName: "StoreChatAuthor" })
  author!: "shopper" | "merchant";

  @ApiProperty({ description: "Empty when the line is a picture alone." })
  body!: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "A picture sent with the line: the shopper reads it through `storefront_chatPicture`, the workspace through `files_content`." })
  pictureId!: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;
}

/** The shopper's chat, as their browser shows it. */
export class ShopperChatDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: [ChatLineDto], description: "Oldest first." })
  lines!: ChatLineDto[];

  @ApiProperty({ type: Number, nullable: true, description: "In how many seconds to ask how to reach them (0: now); null: nothing to ask." })
  askContactIn!: number | null;

  @ApiProperty({ description: "An email or a phone was left." })
  contactLeft!: boolean;
}

/** What the bubble shows: whether it is there, open or away (and when it is back), and the shopper's chat. */
export class ShopperChatStateDto {
  @ApiProperty({ enum: ["off", "open", "away"], description: "`off`: no bubble (the flag, the switch, or a store that is not public); `open`: within hours; `away`: outside them." })
  state!: "off" | "open" | "away";

  @ApiProperty({ type: ChatHoursDto, nullable: true, description: "Null when `off`." })
  hours!: ChatHoursDto | null;

  @ApiProperty({ example: "Africa/Cairo" })
  timeZone!: string;

  @ApiProperty({ type: ShopperChatDto, nullable: true, description: "The chat this browser's token opens, open and spoken in within a day; else null." })
  chat!: ShopperChatDto | null;
}

/** A line sent, and the token of the chat when this line started it (the sites app puts it in a cookie). */
export class ShopperChatSentDto {
  @ApiProperty({ type: ShopperChatDto })
  chat!: ShopperChatDto;

  @ApiProperty({ type: String, nullable: true, description: "Only when this line started a chat." })
  token!: string | null;
}

/** A line as `multipart/form-data`: its words, a picture in the `file` part, or both. */
export class SendChatLineDto {
  @ApiPropertyOptional({ maxLength: CHAT_BOUNDS.line, description: "Words, a picture, or both (`validation_failed` on `body` with `required` when neither)." })
  @IsOptional()
  @IsString()
  @MaxLength(CHAT_BOUNDS.line)
  body?: string;

  @ApiPropertyOptional({ enum: MESSAGE_LANGUAGES, description: "The page's language; kept when this line starts a chat." })
  @IsOptional()
  @IsIn(MESSAGE_LANGUAGES)
  language?: (typeof MESSAGE_LANGUAGES)[number];
}

export class LeaveChatContactDto {
  @ApiPropertyOptional({ maxLength: MESSAGE_BOUNDS.name })
  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_BOUNDS.name)
  name?: string;

  @ApiPropertyOptional({ maxLength: MESSAGE_BOUNDS.email, description: "An email or a phone, at least one." })
  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_BOUNDS.email)
  email?: string;

  @ApiPropertyOptional({ maxLength: MESSAGE_BOUNDS.phone })
  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_BOUNDS.phone)
  phone?: string;
}

/** A chat in the merchant's list. */
export class StoreChatSummaryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: ["open", "closed"], enumName: "StoreChatStatus" })
  status!: "open" | "closed";

  @ApiProperty({ description: "Waiting 5 minutes or more for an answer." })
  unanswered!: boolean;

  @ApiProperty({ description: "The shopper wrote since someone here last opened it." })
  unread!: boolean;

  @ApiProperty({ type: String, nullable: true })
  name!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ enum: MESSAGE_LANGUAGES })
  language!: string;

  @ApiProperty({ description: "The last line's words, either side's; empty for a picture alone." })
  lastLine!: string;

  @ApiProperty({ description: "The last line has a picture." })
  lastLinePicture!: boolean;

  @ApiProperty({ format: "date-time" })
  lastLineAt!: string;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;
}

export class StoreChatsDto {
  @ApiProperty({ type: [StoreChatSummaryDto], description: "Open ones first (the unanswered first, the longest wait first), then the latest; the 50 most recent closed ones after." })
  items!: StoreChatSummaryDto[];
}

export class StoreChatLineDto extends ChatLineDto {
  @ApiProperty({ type: String, nullable: true, description: "Who in the workspace wrote a merchant's line; null for the shopper's or a person since removed." })
  userName!: string | null;
}

/** One chat, opened by the merchant: reading it marks it read. */
export class StoreChatDto extends StoreChatSummaryDto {
  @ApiProperty({ type: [StoreChatLineDto], description: "Oldest first." })
  lines!: StoreChatLineDto[];
}

/** A reply as `multipart/form-data`: its words, a picture in the `file` part, or both. */
export class ReplyChatDto {
  @ApiPropertyOptional({ maxLength: CHAT_BOUNDS.line, description: "Words, a picture, or both (`validation_failed` on `body` with `required` when neither)." })
  @IsOptional()
  @IsString()
  @MaxLength(CHAT_BOUNDS.line)
  body?: string;
}

/** How a line with a picture is documented: the DTO's fields and the `file` part. */
export const chatLineBody = (extra: Record<string, object> = {}) => ({
  schema: { type: "object" as const, properties: { body: { type: "string", maxLength: CHAT_BOUNDS.line }, ...extra, file: { type: "string", format: "binary", description: "One picture, at most 10 MB: JPEG, PNG or WebP." } } },
});

export class SetChatStatusDto {
  @ApiProperty({ enum: ["closed"], description: "A chat is closed by the merchant; the shopper may start another." })
  @IsIn(["closed"])
  status!: "closed";
}


/** Whether a store's pages draw the chat bubble, and the hours it tells. Kept with the store's pages. */
export class ChatBubbleDto {
  @ApiProperty({ description: "The `store_messages` flag is on, the chat is switched on and the store is public." })
  on!: boolean;

  @ApiProperty({ type: ChatHoursDto, nullable: true, description: "Null when `on` is false." })
  hours!: ChatHoursDto | null;

  @ApiProperty({ example: "Africa/Cairo" })
  timeZone!: string;
}

export class ChatPictureQueryDto {
  @ApiPropertyOptional({ enum: ["thumbnail"], description: "The picture's thumbnail instead of the picture." })
  @IsOptional()
  @IsIn(["thumbnail"])
  variant?: "thumbnail";
}
