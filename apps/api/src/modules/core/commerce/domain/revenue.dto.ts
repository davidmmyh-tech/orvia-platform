/** What the revenue report reads and takes (docs/features/commerce/revenue.md). The owner's and admins' alone. */
import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Max, Min, ValidateIf } from "class-validator";
import type { PostChannel } from "@/generated/prisma/enums";
import { MONEY_MAX } from "./catalog-rules";
import { REVENUE_ORIGINS, type RevenueOrigin } from "./revenue-rules";
import { CompareDto, ORDER_SOURCES, type OrderSourceName, SalesPeriodDto } from "./sales.dto";
import { LINK_CHANNELS } from "./tracked-links.dto";

export class RevenueNumbersDto {
  @ApiProperty({ description: "Every order placed in the period, however it ended." })
  orders!: number;

  @ApiProperty({ description: "Money of the orders placed in the period that did not end badly." })
  received!: number;

  @ApiProperty({ description: "Money of the orders delivered in the period." })
  delivered!: number;

  @ApiProperty({ description: "Money of the orders paid in the period." })
  paid!: number;

  @ApiProperty({ type: Number, nullable: true, description: "Received over the orders that make it up. Null: no order." })
  averageOrder!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "An estimate. Null for typed sales: nobody visited." })
  visits!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "Orders over visits. Null: no visit counted. Can pass 1: an order is credited to a visit up to 7 days before it." })
  conversion!: number | null;

  @ApiProperty({ description: "Orders placed in the period and refused at delivery." })
  refused!: number;

  @ApiProperty({ type: Number, nullable: true, description: "Of the orders that reached the shopper, the share they refused, 0 to 1. Null: none reached one yet." })
  refusedShare!: number | null;
}

export class RevenuePostDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Null: which post is not known (a bio link, or a post deleted since)." })
  postId!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The start of its caption." })
  caption!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Its address on the channel." })
  url!: string | null;

  @ApiProperty({ type: RevenueNumbersDto })
  numbers!: RevenueNumbersDto;
}

export class RevenueLineDto {
  @ApiProperty({ enum: REVENUE_ORIGINS, enumName: "RevenueOrigin", description: "`link`: a tracked link. `search`: a search engine. `direct`: neither was known. `typed`: orders the merchant typed in, by their word." })
  origin!: RevenueOrigin;

  @ApiProperty({ enum: LINK_CHANNELS, enumName: "PostChannel", nullable: true })
  channel!: PostChannel | null;

  @ApiProperty({ type: RevenueNumbersDto })
  numbers!: RevenueNumbersDto;

  @ApiProperty({ type: [RevenuePostDto], description: "For `link`: the same numbers by post. Empty for the others." })
  posts!: RevenuePostDto[];
}

export class RevenueCampaignDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Null: the campaign was deleted, only its name is left." })
  campaignId!: string | null;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: RevenueNumbersDto, description: "What its links brought. Typed sales are not in it: they are a line of their own." })
  measured!: RevenueNumbersDto;

  @ApiProperty({ type: [RevenueLineDto] })
  lines!: RevenueLineDto[];

  @ApiProperty({ type: Number, nullable: true, description: "What the campaign cost, as the owner or an admin typed it. Minor units." })
  cost!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "With a cost: what its links brought since the campaign started, whatever the period." })
  receivedSinceStart!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "`receivedSinceStart` for each unit of `cost`. Null: no cost was typed." })
  returned!: number | null;
}

export class RevenueSourceDto {
  @ApiProperty({ enum: ORDER_SOURCES, enumName: "OrderSource" })
  source!: OrderSourceName;

  @ApiProperty({ type: RevenueNumbersDto })
  numbers!: RevenueNumbersDto;
}

export class RevenueTotalsDto {
  @ApiProperty({ type: CompareDto })
  received!: CompareDto;

  @ApiProperty({ type: CompareDto })
  delivered!: CompareDto;

  @ApiProperty({ type: CompareDto })
  paid!: CompareDto;
}

export class RevenueDto {
  @ApiProperty({ type: SalesPeriodDto })
  period!: SalesPeriodDto;

  @ApiProperty({ example: "EGP" })
  currency!: string;

  @ApiProperty()
  minorUnits!: number;

  @ApiProperty({ type: RevenueTotalsDto, description: "The whole store's, beside the period before: the same as the sales page's." })
  totals!: RevenueTotalsDto;

  @ApiProperty({ type: [RevenueSourceDto], description: "How the orders were made: on the website, through chat, or typed in. All three, always; their visits are null." })
  sources!: RevenueSourceDto[];

  @ApiProperty({ type: [RevenueCampaignDto], description: "Campaigns with a visit or an order in the period, and those with a cost. The most money first." })
  campaigns!: RevenueCampaignDto[];

  @ApiProperty({ type: [RevenueLineDto], description: "What belongs to no campaign. With the campaigns' lines it adds up to `totals`." })
  others!: RevenueLineDto[];
}

export class SetCampaignCostDto {
  @ApiProperty({ type: Number, nullable: true, minimum: 1, maximum: MONEY_MAX, description: "Whole minor units. Null takes it away." })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(MONEY_MAX)
  cost!: number | null;
}
