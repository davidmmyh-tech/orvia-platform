/** What waits for the person, as the chat lists it (docs/features/ai-and-chat.md, What's waiting for me). */
import { ApiProperty } from "@nestjs/swagger";
import { WAITING_KINDS, WAITING_STATES, type WaitingKind, type WaitingState } from "./waiting-rules";
import { WAITING_LISTED } from "./waiting-work";

export class WaitingItemDto {
  @ApiProperty({ enum: WAITING_KINDS, enumName: "WaitingKind", description: "`task`: work of the team (`task_get`). `plan`: a campaign's plan (`plan_get`). `product_draft`: a product the Store manager drafted (`catalog_getDraft`). `site_fill`: changes proposed for a public store (`store_getSiteFill`). `page`: a page the team wrote, published on its own page (`pages_get`)." })
  kind: WaitingKind;

  @ApiProperty({ format: "uuid", description: "The id its kind's route takes; for a plan, its campaign's." })
  id: string;

  @ApiProperty({ enum: WAITING_STATES, enumName: "WaitingState", description: "`review`: waits for an answer. `failed`: was not made, and can be asked for again. `paused`: goes on once the person ends what stopped it (credits, a plan, the brief)." })
  state: WaitingState;

  @ApiProperty({ example: "designer", description: "The role of the team that made it (`RoleId`)." })
  role: string;

  @ApiProperty({ description: "What it is of, in the business's own words: what a task asked for, a product's name, a page's title. Empty when it has none.", example: "Three pictures of the gift set" })
  title: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The campaign it is part of." })
  campaignId: string | null;

  @ApiProperty({ type: String, nullable: true, example: "Sell the winter gift sets" })
  campaignTitle: string | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The chat it was asked in, while that chat has it." })
  chatId: string | null;

  @ApiProperty({ type: String, format: "date-time", description: "Since when it waits." })
  at: Date;
}

export class WaitingListDto {
  @ApiProperty({ type: [WaitingItemDto], description: `What can be answered first, then what stopped; the latest of each first. At most ${WAITING_LISTED} of a kind.` })
  items: WaitingItemDto[];
}
