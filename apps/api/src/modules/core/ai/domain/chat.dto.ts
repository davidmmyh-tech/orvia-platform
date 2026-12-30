/** What the chat routes take and answer (docs/features/ai-and-chat.md, Routes): a campaign's chat, its messages, and the events of a streamed reply. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength, IsObject } from "class-validator";
import { ChatMessageStatus, ChatRole } from "@/generated/prisma/enums";
import { AI_IMAGE_MAX_COUNT } from "./ai-image-rules";
import { CHAT_COMPACT_DAYS, CHAT_ROLE, CHAT_TITLE_MAX } from "./chat-rules";
import { DROPPED_PARTS, type DroppedPart } from "./dropped-rules";
import { OutputFeedbackDto } from "./output-feedback.dto";
import { PROPOSAL_NOTES, type ProposalNote } from "./proposal-kinds";
import { WORK_ITEMS_MAX } from "./work-rules";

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

export const PROPOSAL_STATUSES = ["open", "confirmed", "partial", "dismissed", "failed"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
export const PROPOSAL_TARGETS = ["campaign", "product_drafts", "product_work", "video_work", "site_fill", "page"] as const;
export const PROPOSAL_ITEM_STATES = ["waiting", "started", "refused"] as const;
export const PROPOSAL_STANDINGS = ["current", "held", "earlier", "replaced"] as const;
export type ProposalStanding = (typeof PROPOSAL_STANDINGS)[number];

/** One piece of the work: a role's part, and where it stands. */
export class ProposalItemDto {
  @ApiProperty({ example: "campaign", description: "The kind of work, which says the payload's shape: `campaign`, `product_drafts`, `product_work`, `video_work`, `site_fill`, `page`." })
  kind: string;

  @ApiProperty({ type: String, nullable: true, example: "designer", description: "The role of the team it is handed to (`RoleId`, team-roles.md): the apps show its name and avatar. A campaign's is the Team chat, whose plan names each task's role. Null when the item no longer reads as its kind." })
  role: string | null;

  @ApiProperty({ type: Object, additionalProperties: true, description: "What it proposes, as its kind's schema read it." })
  payload: Record<string, unknown>;

  @ApiProperty({ enum: PROPOSAL_ITEM_STATES, enumName: "ProposalItemState", description: "`waiting`: not confirmed yet. `started`: its work started (`target`, `targetId`). `refused`: its own module refused it (`errorCode`); confirming again tries it again." })
  state: (typeof PROPOSAL_ITEM_STATES)[number];

  @ApiProperty({ enum: PROPOSAL_TARGETS, enumName: "ProposalTarget", nullable: true, description: "Started: what it made, so the apps link there. Null otherwise." })
  target: (typeof PROPOSAL_TARGETS)[number] | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Started: the id of what it made, when it has one (a campaign, a task, a page)." })
  targetId: string | null;

  @ApiProperty({ type: [String], format: "uuid", description: "Started: every id it made, `targetId` the first (one draft per product asked for together). The chat shows each as a card read from its own module's route: nothing of the work is kept on the proposal. Empty otherwise." })
  targetIds: string[];

  @ApiProperty({ type: String, nullable: true, example: "credits_exhausted", description: "Refused: the error code its module answered. Null otherwise." })
  errorCode: string | null;

  @ApiProperty({ type: [String], format: "uuid", description: "Still to start: the ids of the work of this workspace that confirming it takes the place of (a task of a campaign that is changed, a campaign whose plan still waits for an answer, a draft asked for again). Until the proposal is decided, the cards of that work say a change of it waits, and are not approved. Empty: it adds to what there is." })
  replaces: string[];
}

/** The work the Team chat proposed in a reply (ai-and-chat.md, Proposals): one card the person confirms, an item per role. */
export class ChatProposalDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ type: [ProposalItemDto], description: `The work, 1 to ${WORK_ITEMS_MAX} items in the order they start; none when nothing of the work could be prepared (\`dropped\` says so). A proposal kept before 2026-12-25 held one kind of work: it is answered as its one item.` })
  items: ProposalItemDto[];

  @ApiProperty({
    enum: PROPOSAL_STATUSES,
    enumName: "ProposalStatus",
    description: "`open`: waiting for the person. `confirmed`: handed over (every item started, or the rest was left). `partial`: some items started and the others were refused; confirming again tries only those, dismissing leaves them. `failed`: no item started; it can be confirmed again. `dismissed`: not now, or another proposal took its place.",
  })
  status: ProposalStatus;

  @ApiProperty({ enum: DROPPED_PARTS, enumName: "DroppedPart", isArray: true, description: "What of the work the team wrote could not be prepared, also after it was written again once, so the person can ask for it again. `part`: a role's part of the work. `brief`: what was decided for a task, which stands without it. `scene`, `picture`, `photo`: one of a video, a set, or a photo to work from. `put_on`: something that was to be written on a piece. `apart`: a 3D model written beside a campaign, which is made on its own. Empty: nothing was lost. With no items, nothing can be confirmed." })
  dropped: DroppedPart[];

  @ApiProperty({ enum: PROPOSAL_NOTES, enumName: "ProposalNote", isArray: true, description: "What to know about the work, worked out each time it is read. From the items still to start: `no_social_account` (its posts have no connected channel to go out on), `pictures_without_product` (no photo of the product was sent, so its pictures will not show it), `some_products_without_photo` (of its several products, some have no photo and are in no picture), `changes_approved` (it changes a campaign that is approved: a post written again comes off the calendar), `joins_campaign` (its tasks are added to the approved campaign its chat already has). From an item that started, only `no_social_account`, for as long as no channel is connected." })
  notes: ProposalNote[];

  @ApiProperty({ description: "Whether the caller may confirm it: a work that holds the site's or a page's item is the owner's and admins'." })
  canConfirm: boolean;

  @ApiProperty({
    enum: PROPOSAL_STANDINGS,
    enumName: "ProposalStanding",
    description: "Whether what it says still stands in its chat, worked out each time it is read. `current`: nothing was written after it, or it is decided. `held`: something was written after it and the team is answering that now, so it can neither be confirmed nor changed until then (`proposal_held`). `earlier`: the chat went on after it and nothing took its place; it can still be confirmed, and is shown as from before the last message. `replaced`: a newer proposal took its place (`replacedById`), so what of it did not start is outdated for good (`proposal_outdated`).",
  })
  standing: ProposalStanding;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The newer proposal of the same chat that took its place. Null: none did." })
  replacedById: string | null;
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

  @ApiProperty({ description: "Whether the caller wrote it. A chat is shared by everyone in the workspace, so a message that is not theirs is shown with its writer's name. False for replies." })
  mine: boolean;

  @ApiProperty({ type: Number, nullable: true, description: "Replies: the AI credits it used (its real cost, ai-and-chat.md).", example: 3 })
  credits: number | null;

  @ApiProperty({ type: OutputFeedbackDto, nullable: true, description: "Replies: the caller's own rating of it, if they gave one (`feedback_rate`, kind `chat_reply`). Null on the reply stream's `done` event." })
  feedback: OutputFeedbackDto | null;

  @ApiProperty({ type: [ChatProposalDto], description: "Replies: the work proposed in it, as one card (older replies may hold several). Empty for everything else." })
  proposals: ChatProposalDto[];

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;
}

export class ChatConversationDetailDto {
  @ApiProperty({ type: ChatConversationDto })
  conversation: ChatConversationDto;

  @ApiProperty({ type: [ChatMessageDto], description: "Oldest first." })
  messages: ChatMessageDto[];

  @ApiProperty({ description: "Whether a reply is being written in it now, whoever asked for it and wherever: it goes on when their page is closed, and `chat_stopReply` stops it. While it is, no other can be asked for (`chat_reply_running`)." })
  replying: boolean;
}

/** What the composer needs to know, wherever a chat is shown: whether the team can reply, which role answers, and whether it reads pictures. */
export class ChatAccessDto {
  @ApiProperty({
    enum: CHAT_REPLIES,
    enumName: "ChatReplies",
    description: "Whether the team can reply now: `open`; `closed` (flag `ai_chat` off); `unavailable` (no AI provider, or prices not set). Campaigns stay readable either way.",
  })
  replies: ChatReplies;

  @ApiProperty({ enum: [CHAT_ROLE], enumName: "TeamChatRole", description: "The role of the team that answers in every chat, the Team chat: the apps show its name and colour on the replies (team-roles.md, The registry)." })
  role: typeof CHAT_ROLE;

  @ApiProperty({ description: "The workspace's brief is complete. Until it is, no campaign starts and no reply is written (`brief_incomplete`)." })
  briefReady: boolean;

  @ApiProperty({ description: "Pictures can be sent with a message now: the model in use reads them. False also while replies are not `open`." })
  pictures: boolean;

  @ApiProperty({ description: "The most pictures one message carries.", example: AI_IMAGE_MAX_COUNT })
  maxPictures: number;

  @ApiProperty({ description: "A message can be spoken now (`chat_voice`): the model that writes recordings down can be used. False also while replies are not `open`." })
  voice: boolean;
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

/** One thing the Team chat reads. */
export class ChatReadDto {
  @ApiProperty({ description: "The reader's name, for example `products`, `orders`.", example: "product" })
  reader: string;

  @ApiProperty({ type: String, nullable: true, description: "What it looks for there, in the chat's own words: a product's name, a search. Null: nothing in particular.", example: "Classic tote" })
  about: string | null;
}

/** The `reading` event: the Team chat is reading these parts of the workspace before it answers (docs/features/ai-and-chat.md, Reading). */
export class ChatReadingEventDto {
  @ApiProperty({ type: [ChatReadDto], description: "In the order it asked for them." })
  reads: ChatReadDto[];
}

/** The `preparing` event: the words are written, and the work that goes with them is being written as a card, or written again because part of it could not be read. */
export class ChatPreparingEventDto {
  @ApiProperty({ enum: ["work"], description: "What is being prepared: the work the reply proposes, shown as its card with the `done` event." })
  what: "work";

  @ApiProperty({ type: String, nullable: true, description: "The kind of the part being written now, as a proposal's item names it (`campaign`, `product_drafts`…): the event comes again with each part. Null: not known yet, or the work is written again whole.", example: "campaign" })
  kind: string | null;
}

/** The text event of the reply stream: one piece of the reply. */
export class ChatTextEventDto {
  @ApiProperty({ example: "Three ideas" })
  text: string;
}

export class EditProposalDto {
  @ApiProperty({ type: Object, additionalProperties: true, description: "What the item holds now, in its kind's shape (the same as the item's `payload` answers)." })
  @IsObject()
  payload: Record<string, unknown>;
}
