/** What the chat routes take and answer (docs/features/ai-and-chat.md, Routes): a campaign's chat, its messages, and the events of a streamed reply. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength, IsObject } from "class-validator";
import { ChatMessageStatus, ChatRole } from "@/generated/prisma/enums";
import { AI_IMAGE_MAX_COUNT } from "./ai-image-rules";
import { CHAT_COMPACT_DAYS, CHAT_ROLE, CHAT_TITLE_MAX } from "./campaign-rules";
import { OutputFeedbackDto } from "./output-feedback.dto";
import { PROPOSAL_NOTES, type ProposalNote } from "./proposal-kinds";

export const MAX_MESSAGE_LENGTH = 8_000;

export const CHAT_REPLIES = ["open", "closed", "unavailable"] as const;
export type ChatReplies = (typeof CHAT_REPLIES)[number];

export class ChatConversationDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ description: "Its name: the first message cut short, or what a person renamed it to.", example: "Winter launch, push the gift sets" })
  title: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The campaign it is about. Null: a chat about nothing in particular." })
  campaignId: string | null;

  @ApiProperty({ description: `The working summary the team reads in place of the older messages, and what compacting keeps of messages older than ${CHAT_COMPACT_DAYS} days. Empty until there is one.` })
  summary: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: `When messages older than ${CHAT_COMPACT_DAYS} days were folded into the summary and removed. Null: never.` })
  compactedAt: Date | null;

  @ApiProperty({ description: "Whether the caller may rename or delete it: who started it, or the account's owner and admins. A campaign's chat goes with its campaign." })
  canEdit: boolean;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;

  @ApiProperty({ type: String, format: "date-time", description: "The last message's time; the list is newest first." })
  updatedAt: Date;
}

/** A picture a message was sent with: a file of the workspace, read through `files_content`. */
export class ChatPictureDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The workspace file. Null once it was deleted: the message then shows a picture as removed." })
  fileId: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The file's name, for people to recognise it. Null for a file the team made, and once deleted.", example: "classic-tote.jpg" })
  name: string | null;
}

export const PROPOSAL_STATUSES = ["open", "confirmed", "dismissed", "failed"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
export const PROPOSAL_TARGETS = ["campaign", "product_drafts", "product_work", "site_fill", "page"] as const;

export class ProposalResultDto {
  @ApiProperty({ enum: PROPOSAL_TARGETS, enumName: "ProposalTarget", description: "What confirming made: the apps link there." })
  target: (typeof PROPOSAL_TARGETS)[number];

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Its id, when it has one (a campaign, a task, a page)." })
  id: string | null;
}

/** Work the Team lead proposed in a reply (ai-and-chat.md, Proposals): a card the person confirms. */
export class ChatProposalDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "campaign", description: "The kind of work, which says the payload's shape: `campaign`, `product_drafts`, `product_work`, `site_fill`, `page`." })
  kind: string;

  @ApiProperty({ type: Object, additionalProperties: true, description: "What it proposes, as its kind's schema read it." })
  payload: Record<string, unknown>;

  @ApiProperty({ enum: PROPOSAL_STATUSES, enumName: "ProposalStatus", description: "`open`: waiting for the person. `failed`: confirming was refused (`errorCode`); it can be confirmed again." })
  status: ProposalStatus;

  @ApiProperty({ type: String, nullable: true, description: "Why confirming was refused, when it was." })
  errorCode: string | null;

  @ApiProperty({ type: ProposalResultDto, nullable: true })
  result: ProposalResultDto | null;

  @ApiProperty({ enum: PROPOSAL_NOTES, enumName: "ProposalNote", isArray: true, description: "What to know before confirming, while it is open: `no_social_account` (its posts have no connected channel to go out on), `pictures_without_product` (no photo of the product was sent, so its pictures will not show it)." })
  notes: ProposalNote[];

  @ApiProperty({ description: "Whether the caller may confirm it: some work is the owner's and admins' (the site, a page)." })
  canConfirm: boolean;
}

export class ChatMessageDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: ChatRole, enumName: "ChatRole" })
  role: ChatRole;

  @ApiProperty({ description: "What was written; a stopped reply keeps what was written so far.", example: "Three ideas for your spring campaign: …" })
  content: string;

  @ApiProperty({ type: [String], description: "Replies: answers the person can pick with one click, when the reply ended by asking them to choose (two to five). Sending one is sending it as a message. Empty otherwise; `content` never holds them.", example: ["Quality first", "The new brand"] })
  choices: string[];

  @ApiProperty({ type: [ChatPictureDto], description: "The pictures it was sent with, in the order they were added. Empty for replies." })
  pictures: ChatPictureDto[];

  @ApiProperty({ enum: ChatMessageStatus, enumName: "ChatMessageStatus", description: "`stopped`: stopped while it was written; `failed`: the provider failed (nothing charged)." })
  status: ChatMessageStatus;

  @ApiProperty({ type: String, nullable: true, description: "Who wrote it: a person's name; null for replies, and once they are deleted.", example: "Test Owner" })
  authorName: string | null;

  @ApiProperty({ type: Number, nullable: true, description: "Replies: the AI credits it used (its real cost, ai-and-chat.md).", example: 3 })
  credits: number | null;

  @ApiProperty({ type: OutputFeedbackDto, nullable: true, description: "Replies: the caller's own rating of it, if they gave one (`feedback_rate`, kind `chat_reply`). Null on the reply stream's `done` event." })
  feedback: OutputFeedbackDto | null;

  @ApiProperty({ type: [ChatProposalDto], description: "Replies: the work proposed in it, as cards. Empty for everything else." })
  proposals: ChatProposalDto[];

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;
}

export class ChatConversationDetailDto {
  @ApiProperty({ type: ChatConversationDto })
  conversation: ChatConversationDto;

  @ApiProperty({ type: [ChatMessageDto], description: "Oldest first." })
  messages: ChatMessageDto[];
}

/** What the composer needs to know, wherever a chat is shown: whether the team can reply, who leads it, and whether it reads pictures. */
export class ChatAccessDto {
  @ApiProperty({
    enum: CHAT_REPLIES,
    enumName: "ChatReplies",
    description: "Whether the team can reply now: `open`; `closed` (flag `ai_chat` off); `unavailable` (no AI provider, or prices not set). Campaigns stay readable either way.",
  })
  replies: ChatReplies;

  @ApiProperty({ enum: [CHAT_ROLE], enumName: "ChatLeadRole", description: "The role of the team that leads every chat, the Team lead: the apps show its name and colour on the replies (team-roles.md, The registry)." })
  lead: typeof CHAT_ROLE;

  @ApiProperty({ description: "The workspace's brief is complete. Until it is, no campaign starts and no reply is written (`brief_incomplete`)." })
  briefReady: boolean;

  @ApiProperty({ description: "Pictures can be sent with a message now: the model in use reads them. False also while replies are not `open`." })
  pictures: boolean;

  @ApiProperty({ description: "The most pictures one message carries.", example: AI_IMAGE_MAX_COUNT })
  maxPictures: number;

}

export class ChatListDto extends ChatAccessDto {
  @ApiProperty({ type: [ChatConversationDto], description: "Newest first: by its last message." })
  items: ChatConversationDto[];

  @ApiProperty({ type: String, nullable: true, description: "Pass as `cursor` for the next page. Null: this is the last." })
  nextCursor: string | null;
}

export class ListChatsQueryDto {
  @ApiPropertyOptional({ maxLength: 100, description: "Only chats whose name has these words.", example: "spring" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class RenameChatDto {
  @ApiProperty({ minLength: 1, maxLength: CHAT_TITLE_MAX, example: "Spring ideas" })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(CHAT_TITLE_MAX)
  title: string;
}

export class SendChatMessageDto {
  @ApiProperty({ minLength: 1, maxLength: MAX_MESSAGE_LENGTH, example: "Give me three ideas for our spring campaign." })
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_MESSAGE_LENGTH)
  content: string;

  @ApiPropertyOptional({
    type: [String],
    format: "uuid",
    maxItems: AI_IMAGE_MAX_COUNT,
    description: "Pictures of this workspace's files to send with the message, each once: a photo, a logo or a design (`files_list`). The message points to them; nothing is copied.",
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(AI_IMAGE_MAX_COUNT)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  fileIds?: string[];
}

/** The text event of the reply stream: one piece of the reply. */
/** The `reading` event: the Team lead is reading these parts of the workspace before it answers (docs/features/ai-and-chat.md, Reading). */
export class ChatReadingEventDto {
  @ApiProperty({ type: [String], description: "The readers' names, for example `products`, `orders`.", example: ["products"] })
  readers: string[];
}

export class ChatTextEventDto {
  @ApiProperty({ example: "Three ideas" })
  text: string;
}

export class EditProposalDto {
  @ApiProperty({ type: Object, additionalProperties: true, description: "What the proposal holds now, in its kind's shape (the same as `payload` answers)." })
  @IsObject()
  payload: Record<string, unknown>;
}
