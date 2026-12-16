/** What the routes of one role answer (docs/features/team-roles.md, Routes): its conversation. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";
import { TALK_MESSAGE_MAX } from "./role-chat-rules";

export class RoleChatMessageDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: ["user", "assistant"], description: "`user`: a person of the workspace. `assistant`: the role." })
  role: "user" | "assistant";

  @ApiProperty()
  content: string;

  @ApiProperty({ type: [String], description: "Answers the person can pick with one click, when the role ended by asking them to choose. Empty otherwise; `content` never holds them.", example: ["Quality first", "The new brand"] })
  choices: string[];

  @ApiProperty({ type: Number, nullable: true, description: "The AI credits an answer used. Null on a person's message.", example: 1 })
  credits: number | null;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;
}

export class RoleChatDto {
  @ApiProperty({ type: [RoleChatMessageDto], description: "The latest messages, oldest first. Empty until someone asks." })
  messages: RoleChatMessageDto[];
}

export class AskRoleDto {
  @ApiProperty({ minLength: 1, maxLength: TALK_MESSAGE_MAX, example: "What would you post in the week before the winter offer?" })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(TALK_MESSAGE_MAX)
  content: string;

  @ApiPropertyOptional({ format: "uuid", description: "The campaign the conversation is about. Left out: the general conversation with the role." })
  @IsOptional()
  @IsUUID()
  campaignId?: string;
}

/** The `failed` event of an answer's stream: no answer came, and nothing was saved. */
export class RoleChatFailedEventDto {
  @ApiProperty({ enum: ["ai_unavailable"], description: "The app shows its own text for the key." })
  errorCode: "ai_unavailable";
}

export class RoleChatExchangeDto {
  @ApiProperty({ type: RoleChatMessageDto, description: "The person's message, as saved." })
  message: RoleChatMessageDto;

  @ApiProperty({ type: RoleChatMessageDto, description: "The role's answer." })
  reply: RoleChatMessageDto;
}
