/** What the campaign routes take and answer (docs/features/ai-and-chat.md, Campaigns). */
import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsString, MaxLength, MinLength } from "class-validator";

import { CAMPAIGN_STATES, type CampaignState, MAX_GOAL_LENGTH } from "./campaign-rules";
import { MAX_SUMMARY_LENGTH, SUMMARY_MAX_WORDS } from "./chat-rules";
import { ChatAccessDto } from "./chat.dto";

const trimmed = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CampaignDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ description: "The goal on one line, cut short: its name in lists.", example: "Winter launch, push the gift sets" })
  title: string;

  @ApiProperty({ description: "What the person wants from it, in their words.", example: "Winter launch, push the gift sets" })
  goal: string;

  @ApiProperty({
    enum: CAMPAIGN_STATES,
    enumName: "CampaignState",
    description: "`draft`: only a chat so far, kept for later. `preparing`: its plan is approved and its tasks are with the team. `created`: everything made for it is approved. It follows what was done; nobody sets it.",
  })
  state: CampaignState;

  @ApiProperty({ format: "uuid", description: "Its chat (`chat_get`, `chat_send`, `chat_reply`)." })
  conversationId: string;

  @ApiProperty({ description: `The working summary the team reads in place of the older messages: at most ${SUMMARY_MAX_WORDS} words. Empty until the chat is longer than what the team reads whole.`, example: "" })
  summary: string;

  @ApiProperty({ description: "The AI credits its replies and summaries used.", example: 12 })
  creditsUsed: number;

  @ApiProperty({ type: String, nullable: true, description: "Who started it. Null once that person is deleted.", example: "Test Owner" })
  startedByName: string | null;

  @ApiProperty({ description: "The caller may delete it: they started it, or are the account's owner or an admin." })
  canDelete: boolean;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;

  @ApiProperty({ type: String, format: "date-time", description: "The last message's time; the list is newest first." })
  updatedAt: Date;
}

export class CampaignListDto extends ChatAccessDto {
  @ApiProperty({ type: [CampaignDto], description: "The workspace's campaigns, newest first, up to 100." })
  campaigns: CampaignDto[];
}

export class StartCampaignDto {
  @ApiProperty({ minLength: 1, maxLength: MAX_GOAL_LENGTH, example: "Winter launch, push the gift sets" })
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_GOAL_LENGTH)
  goal: string;
}

export class CorrectSummaryDto {
  @ApiProperty({ maxLength: MAX_SUMMARY_LENGTH, description: `The summary as the person wants the team to read it: at most ${SUMMARY_MAX_WORDS} words (\`maxWords\`). Empty clears it.`, example: "Goal: sell the gift sets before the holidays." })
  @Transform(trimmed)
  @IsString()
  @MaxLength(MAX_SUMMARY_LENGTH)
  summary: string;
}
