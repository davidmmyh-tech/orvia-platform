/** What the sales page reads (docs/features/commerce/sales.md). Money is null for a member: only the owner and admins see it. */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { LocalTextDto } from "./catalog.dto";
import { CartOptionDto } from "./checkout.dto";
import { ORDER_STATUSES } from "./order-rules";
import { SALES_PERIODS, type SalesPeriod, VISIT_PAGES, type VisitPage } from "./sales-rules";
import { SEARCH_MAX } from "./store-catalog-rules";

const money = { description: "In the store's currency, whole minor units. Null for a member." } as const;
/** How an order was made: on the website, sent through chat, or typed in by the merchant. */
export const ORDER_SOURCES = ["website", "chat", "typed"] as const;
export type OrderSourceName = (typeof ORDER_SOURCES)[number];

export class SalesQueryDto {
  @ApiProperty({ enum: SALES_PERIODS, enumName: "SalesPeriod" })
  @IsIn(SALES_PERIODS)
  period!: SalesPeriod;

  @ApiPropertyOptional({ example: "2027-03-01", description: "For `range`: the first of the store's days." })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  first?: string;

  @ApiPropertyOptional({ example: "2027-03-31", description: "For `range`: the last, included. After today: today." })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  last?: string;
}

/** A number in the period, beside the same number in the period before. */
export class CompareDto {
  @ApiProperty()
  now!: number;

  @ApiProperty()
  before!: number;
}

/** The same, for a number that may not exist (no orders to average, no visits to divide by). */
export class MaybeCompareDto {
  @ApiProperty({ type: Number, nullable: true })
  now!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  before!: number | null;
}

export class SalesPeriodDto {
  @ApiProperty({ example: "2027-03-01" })
  first!: string;

  @ApiProperty({ example: "2027-03-15" })
  last!: string;

  @ApiProperty()
  previousFirst!: string;

  @ApiProperty()
  previousLast!: string;

  @ApiProperty({ example: "Africa/Cairo", description: "The time zone the store's days are counted in." })
  timeZone!: string;
}

export class SalesMoneyDto {
  @ApiProperty({ type: CompareDto, description: "Orders placed in the period that did not end badly." })
  received!: CompareDto;

  @ApiProperty({ type: CompareDto, description: "Orders delivered in the period." })
  delivered!: CompareDto;

  @ApiProperty({ type: CompareDto, description: "Orders marked paid in the period." })
  paid!: CompareDto;

  @ApiProperty({ type: MaybeCompareDto, description: "Received over the orders that make it up. Null: no order." })
  averageOrder!: MaybeCompareDto;

  @ApiProperty({ type: CompareDto, description: "Shipping in the received orders." })
  shipping!: CompareDto;

  @ApiProperty({ type: CompareDto, description: "What the merchant keeps: the lines received, less what making them cost, for the lines that have a cost." })
  kept!: CompareDto;

  @ApiProperty({ description: "Lines received in the period with no cost: left out of `kept`." })
  linesWithoutCost!: number;
}

export class SalesDayDto {
  @ApiProperty({ example: "2027-03-01" })
  day!: string;

  @ApiProperty()
  orders!: number;

  @ApiProperty({ type: Number, nullable: true, ...money })
  sales!: number | null;

  @ApiProperty()
  visits!: number;
}

export class SalesHourDto {
  @ApiProperty({ minimum: 0, maximum: 6, description: "0 is Sunday." })
  weekday!: number;

  @ApiProperty({ minimum: 0, maximum: 23 })
  hour!: number;

  @ApiProperty()
  orders!: number;
}

export class SalesSourceDto {
  @ApiProperty({ enum: ORDER_SOURCES, enumName: "OrderSource" })
  source!: OrderSourceName;

  @ApiProperty()
  orders!: number;

  @ApiProperty({ type: Number, nullable: true, ...money })
  sales!: number | null;
}

export class SalesOrdersDto {
  @ApiProperty({ type: CompareDto, description: "Every order placed in the period, however it ended." })
  count!: CompareDto;

  @ApiProperty({ type: [SalesDayDto], description: "Every day of the period, with none left out." })
  byDay!: SalesDayDto[];

  @ApiProperty({ type: [SalesHourDto], description: "Only the hours that had an order." })
  byHour!: SalesHourDto[];

  @ApiProperty({ type: [SalesSourceDto] })
  bySource!: SalesSourceDto[];

  @ApiProperty({ description: "Of the period's orders, those to be paid in cash; the others are paid online." })
  cash!: number;
}

export class SalesEndDto {
  @ApiProperty({ enum: ORDER_STATUSES, enumName: "OrderStatus" })
  status!: string;

  @ApiProperty({ description: "Orders placed in the period that are in this status now." })
  orders!: number;

  @ApiProperty({ type: Number, nullable: true, description: "Their share of the period's orders, 0 to 1." })
  share!: number | null;

  @ApiProperty({ type: Number, nullable: true, ...money })
  total!: number | null;
}

export class SalesTimesDto {
  @ApiProperty({ type: MaybeCompareDto, description: "Hours from placed to approved, on average, for orders approved in the period." })
  approve!: MaybeCompareDto;

  @ApiProperty({ type: MaybeCompareDto, description: "Hours from approved to shipped." })
  ship!: MaybeCompareDto;

  @ApiProperty({ type: MaybeCompareDto, description: "Hours from shipped to delivered." })
  deliver!: MaybeCompareDto;
}

export class SalesProductDto {
  @ApiProperty({ format: "uuid" })
  productId!: string;

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "Null in a list by product." })
  variantId!: string | null;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: [CartOptionDto] })
  options!: CartOptionDto[];

  @ApiProperty()
  pieces!: number;

  @ApiProperty({ type: Number, nullable: true, ...money })
  sales!: number | null;

  @ApiProperty({ description: "For the list of orders that ended badly: how many it was in." })
  orders!: number;
}

export class SalesCategoryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty()
  pieces!: number;

  @ApiProperty({ type: Number, nullable: true, ...money })
  sales!: number | null;
}

export class SalesProductsDto {
  @ApiProperty({ type: [SalesProductDto], description: "Variants, the most money first. Ten at most." })
  byMoney!: SalesProductDto[];

  @ApiProperty({ type: [SalesProductDto], description: "Variants, the most pieces first. Ten at most." })
  byPieces!: SalesProductDto[];

  @ApiProperty({ type: [SalesCategoryDto] })
  byCategory!: SalesCategoryDto[];

  @ApiProperty({ description: "Products on the store that sold nothing in the period." })
  soldNothing!: number;

  @ApiProperty({ type: [SalesProductDto], description: "Some of them, ten at most." })
  soldNothingSome!: SalesProductDto[];

  @ApiProperty({ type: [SalesProductDto], description: "Products most often in orders of the period that ended badly. Five at most." })
  endedBadly!: SalesProductDto[];
}

export class SalesLastingDto extends SalesProductDto {
  @ApiProperty({ description: "In stock now." })
  stock!: number;

  @ApiProperty({ type: Number, nullable: true, description: "Days it lasts at the period's pace. Null: it did not sell." })
  days!: number | null;
}

export class SalesStockDto {
  @ApiProperty({ description: "Variants on the store with none left." })
  outOfStock!: number;

  @ApiProperty({ description: "Variants at or under the store's low-stock number, and not out." })
  low!: number;

  @ApiProperty({ description: "Pieces in stock on the store." })
  pieces!: number;

  @ApiProperty({ type: Number, nullable: true, description: "Those pieces at the price they sell at now. Null for a member." })
  value!: number | null;

  @ApiProperty({ type: [SalesLastingDto], description: "The best sellers by pieces, and how long they last." })
  lasting!: SalesLastingDto[];
}

export class SalesShopperDto {
  @ApiProperty()
  name!: string;

  @ApiProperty()
  orders!: number;

  @ApiProperty(money)
  total!: number;
}

export class SalesPlaceDto {
  @ApiProperty({ description: "A governorate key, or the city as typed." })
  key!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty()
  orders!: number;
}

export class SalesShoppersDto {
  @ApiProperty({ description: "Shoppers whose first order was in the period. A shopper is known by their phone." })
  new!: number;

  @ApiProperty({ description: "Shoppers in the period who had ordered before it." })
  returning!: number;

  @ApiProperty({ type: Number, nullable: true, description: "The share of the period's shoppers who have ordered more than once, 0 to 1." })
  orderedAgain!: number | null;

  @ApiProperty({ type: [SalesShopperDto], nullable: true, description: "The five who spent most in the period. Null for a member." })
  best!: SalesShopperDto[] | null;

  @ApiProperty({ type: [SalesPlaceDto], description: "Where deliveries went, the most first. Ten at most." })
  byPlace!: SalesPlaceDto[];
}

export class SalesWaitingDto {
  @ApiProperty()
  count!: number;

  @ApiProperty({ type: String, nullable: true, format: "date-time", description: "Since when the oldest has waited." })
  oldestSince!: string | null;
}

export class SalesWaitingAllDto {
  @ApiProperty({ type: SalesWaitingDto, description: "Not approved yet." })
  received!: SalesWaitingDto;

  @ApiProperty({ type: SalesWaitingDto, description: "Approved and not shipped." })
  approved!: SalesWaitingDto;

  @ApiProperty({ type: SalesWaitingDto, description: "Shipped and not delivered." })
  shipped!: SalesWaitingDto;
}

export class SalesLandingDto {
  @ApiProperty({ enum: VISIT_PAGES, enumName: "VisitPage" })
  page!: VisitPage;

  @ApiProperty()
  visits!: number;
}

export class SalesMissedSearchDto {
  @ApiProperty({ example: "leather belt", description: "What was searched, in small letters." })
  words!: string;

  @ApiProperty({ description: "How many times in the period, not by how many people." })
  times!: number;
}

export class SalesStepsDto {
  @ApiProperty({ description: "Product pages seen." })
  productViews!: number;

  @ApiProperty({ description: "Times something was put in a cart." })
  cartAdds!: number;

  @ApiProperty({ description: "Checkout pages opened." })
  checkouts!: number;
}

export class SalesVisitsDto {
  @ApiProperty({ type: CompareDto, description: "Pages reached from outside the store. An estimate: nothing tells one person from another." })
  visits!: CompareDto;

  @ApiProperty({ type: CompareDto, description: "Every page drawn." })
  views!: CompareDto;

  @ApiProperty({ type: MaybeCompareDto, description: "Orders over visits, 0 to 1. Null: no visit." })
  ordered!: MaybeCompareDto;

  @ApiProperty({ type: [SalesLandingDto], description: "The kinds of page visits started on, the most first." })
  landings!: SalesLandingDto[];

  @ApiProperty({ type: [SalesMissedSearchDto], description: "Searches that found nothing, only words searched at least 3 times in the period; the 10 most searched. Words are kept 90 days." })
  missedSearches!: SalesMissedSearchDto[];

  @ApiProperty({ type: SalesStepsDto, description: "The way to an order, in the period. How many times, not how many people." })
  steps!: SalesStepsDto;

  @ApiProperty({ description: "Carts with something in them that nobody touched for a day. Now, not in the period: a cart is kept 30 days." })
  cartsLeft!: number;
}

export class SalesDto {
  @ApiProperty({ type: SalesPeriodDto })
  period!: SalesPeriodDto;

  @ApiProperty({ example: "EGP", description: "The currency every price is in (ISO 4217): EGP in every store." })
  currency!: string;

  @ApiProperty()
  minorUnits!: number;

  @ApiProperty({ type: SalesMoneyDto, nullable: true, description: "Null for a member." })
  money!: SalesMoneyDto | null;

  @ApiProperty({ type: SalesOrdersDto })
  orders!: SalesOrdersDto;

  @ApiProperty({ type: [SalesEndDto], description: "Every status, for the orders placed in the period." })
  ends!: SalesEndDto[];

  @ApiProperty({ type: SalesTimesDto })
  times!: SalesTimesDto;

  @ApiProperty({ type: SalesProductsDto })
  products!: SalesProductsDto;

  @ApiProperty({ type: SalesStockDto })
  stock!: SalesStockDto;

  @ApiProperty({ type: SalesShoppersDto })
  shoppers!: SalesShoppersDto;

  @ApiProperty({ type: SalesWaitingAllDto })
  waiting!: SalesWaitingAllDto;

  @ApiProperty({ type: SalesVisitsDto })
  visits!: SalesVisitsDto;
}

/** What the sites app says of a page it drew for a visitor: never who. */
export class CountVisitDto {
  @ApiProperty({ enum: VISIT_PAGES, enumName: "VisitPage" })
  @IsIn(VISIT_PAGES)
  page!: VisitPage;

  @ApiProperty({ description: "True when the visitor came from outside the store: the first page of a visit." })
  @IsBoolean()
  entry!: boolean;
}

/** What the sites app says of a search that found nothing. */
export class CountMissedSearchDto {
  @ApiProperty({ maxLength: SEARCH_MAX, description: "What was typed." })
  @IsString()
  @MaxLength(SEARCH_MAX)
  words!: string;
}
