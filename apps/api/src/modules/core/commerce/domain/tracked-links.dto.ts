/** What the tracked links' routes take and answer (docs/features/commerce/tracked-links.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsUUID } from "class-validator";
import { OrderSourceKind, PostChannel } from "@/generated/prisma/enums";

export const LINK_CHANNELS = Object.values(PostChannel);
/** What the store kept of a shopper's source, or `typed`: what the merchant said of an order they typed in. */
export const ORDER_SOURCE_KINDS = [...Object.values(OrderSourceKind), "typed"] as const;

export class StoreLinksQueryDto {
  @ApiPropertyOptional({ format: "uuid", description: "The campaign the links are for. Left out: the channel alone, for a link that stays (a bio)." })
  @IsOptional()
  @IsUUID()
  campaignId?: string;
}

export class StoreLinkDto {
  @ApiProperty({ enum: LINK_CHANNELS, enumName: "PostChannel" })
  channel!: PostChannel;

  @ApiProperty({ example: "https://test-store-1.example.test/?via=abcdefgh23" })
  url!: string;
}

export class StoreLinksDto {
  @ApiProperty({ description: "Whether visitors can open the store now. False: there is nothing to link to, and no links." })
  public!: boolean;

  @ApiProperty({ type: [StoreLinkDto], description: "One per channel, always the same for the same campaign." })
  links!: StoreLinkDto[];
}

/** Where an order came from: the last source known within 7 days before it. */
export class OrderSourceDto {
  @ApiProperty({ enum: ORDER_SOURCE_KINDS, enumName: "OrderSourceKind", description: "`link`: a tracked link. `search`: a search engine. `direct`: neither was known. `typed`: what the merchant said when they typed the order in." })
  kind!: (typeof ORDER_SOURCE_KINDS)[number];

  @ApiProperty({ enum: LINK_CHANNELS, enumName: "PostChannel", nullable: true, description: "For a link: the channel it was made for. For `typed`: the one the merchant named." })
  channel!: PostChannel | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Null for a link with no campaign, and once the campaign is deleted." })
  campaignId!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The campaign's name, kept when the campaign is deleted." })
  campaignTitle!: string | null;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The post that carried the link. Null when it is not known." })
  postId!: string | null;
}
