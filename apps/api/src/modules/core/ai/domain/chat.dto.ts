/** What the chat routes take and answer (docs/features/ai-and-chat.md, Routes): conversations, messages, and the events of a streamed reply. */
import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsString, MaxLength, MinLength } from "class-validator";
import { ChatMessageStatus, ChatRole } from "@/generated/prisma/enums";
import { OutputFeedbackDto } from "./output-feedback.dto";

export const MAX_MESSAGE_LENGTH = 8_000;

export const CHAT_REPLIES = ["open", "closed", "unavailable"] as const;
export type ChatReplies = (typeof CHAT_REPLIES)[number];

export class ChatConversationDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ description: "From the first message, cut short.", example: "Ideas for the spring campaign" })
  title: string;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;

  @ApiProperty({ type: String, format: "date-time", description: "The last message's time; the list is newest first." })
  updatedAt: Date;
}

export class ChatListDto {
  @ApiProperty({
    enum: CHAT_REPLIES,
    enumName: "ChatReplies",
    description: "Whether replies can be asked for now: `open`; `closed` (flag `ai_chat` off); `unavailable` (no AI provider, or prices not set). Conversations stay readable either way.",
  })
  replies: ChatReplies;

  @ApiProperty({ type: [ChatConversationDto], description: "The workspace's conversations, newest first, up to 100." })
  conversations: ChatConversationDto[];
}

export class ChatMessageDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: ChatRole, enumName: "ChatRole" })
  role: ChatRole;

  @ApiProperty({ description: "What was written; a stopped reply keeps what was written so far.", example: "Three ideas for your spring campaign: …" })
  content: string;

  @ApiProperty({ enum: ChatMessageStatus, enumName: "ChatMessageStatus", description: "`stopped`: stopped while it was written; `failed`: the provider failed (nothing charged)." })
  status: ChatMessageStatus;

  @ApiProperty({ type: String, nullable: true, description: "Who wrote it: a person's name; null for replies, and once they are deleted.", example: "Test Owner" })
  authorName: string | null;

  @ApiProperty({ type: Number, nullable: true, description: "Replies: the AI credits it used (its real cost, ai-and-chat.md).", example: 3 })
  credits: number | null;

  @ApiProperty({ type: OutputFeedbackDto, nullable: true, description: "Replies: the caller's own rating of it, if they gave one (`feedback_rateChatReply`). Null on the reply stream's `done` event." })
  feedback: OutputFeedbackDto | null;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;
}

export class ChatConversationDetailDto {
  @ApiProperty({ type: ChatConversationDto })
  conversation: ChatConversationDto;

  @ApiProperty({ type: [ChatMessageDto], description: "Oldest first." })
  messages: ChatMessageDto[];
}

export class SendChatMessageDto {
  @ApiProperty({ minLength: 1, maxLength: MAX_MESSAGE_LENGTH, example: "Give me three ideas for our spring campaign." })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_MESSAGE_LENGTH)
  content: string;
}

/** The text event of the reply stream: one piece of the reply. */
export class ChatTextEventDto {
  @ApiProperty({ example: "Three ideas" })
  text: string;
}
