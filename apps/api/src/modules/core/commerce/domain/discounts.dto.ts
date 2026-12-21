/** What the API takes and answers for a store's discounts (docs/features/commerce/discounts.md). */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsBoolean, IsDefined, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { LocalTextDto, textInput } from "./catalog.dto";
import { DISCOUNT_BOUNDS } from "./discount-rules";

const KINDS = ["code", "automatic"] as const;
const VALUE_KINDS = ["percent", "fixed"] as const;
const TARGETS = ["order", "products"] as const;
export const DISCOUNT_STATES = ["scheduled", "active", "ended", "used_up"] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class DiscountNameInputDto extends textInput(DISCOUNT_BOUNDS.name) {}

export class DiscountProductDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;
}

export class DiscountDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: KINDS, enumName: "DiscountKind" })
  kind!: (typeof KINDS)[number];

  @ApiProperty({ type: String, nullable: true, description: "Upper case. Null for an automatic discount." })
  code!: string | null;

  @ApiProperty({ type: LocalTextDto, description: "What the cart calls it; empty where not written." })
  name!: LocalTextDto;

  @ApiProperty({ enum: VALUE_KINDS, enumName: "DiscountValueKind" })
  valueKind!: (typeof VALUE_KINDS)[number];

  @ApiProperty({ description: "A percent (1 to 100), or an amount in the store's minor units: off each piece on products, once on the order." })
  value!: number;

  @ApiProperty({ enum: TARGETS, enumName: "DiscountTarget" })
  target!: (typeof TARGETS)[number];

  @ApiProperty({ type: [DiscountProductDto], description: "The products it is on; empty for the order." })
  products!: DiscountProductDto[];

  @ApiProperty({ type: Number, nullable: true, description: "Minor units the cart's products must reach." })
  minimumSubtotal!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  usageLimit!: number | null;

  @ApiProperty({ description: "Orders that used it and did not give the use back." })
  used!: number;

  @ApiProperty()
  oncePerShopper!: boolean;

  @ApiProperty({ format: "date-time" })
  startsAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Null: no end." })
  endsAt!: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When it was ended by hand." })
  endedAt!: string | null;

  @ApiProperty({ description: "The store's day it starts on, `YYYY-MM-DD`." })
  startsOn!: string;

  @ApiProperty({ type: Number, nullable: true, description: "Whole days it runs; null: no end." })
  days!: number | null;

  @ApiProperty({ enum: DISCOUNT_STATES, enumName: "DiscountState" })
  state!: (typeof DISCOUNT_STATES)[number];
}

export class DiscountsDto {
  @ApiProperty({ type: [DiscountDto], description: "Newest first." })
  items!: DiscountDto[];

  @ApiProperty({ example: "EGP", description: "The currency every price is in (ISO 4217): EGP in every store." })
  currency!: string;

  @ApiProperty()
  minorUnits!: number;

  @ApiProperty({ description: "The store's day now, `YYYY-MM-DD`, on its clock: a discount starts on it or later." })
  today!: string;

  @ApiProperty({ description: "Whether another can be added (up to the store's limit)." })
  canAdd!: boolean;
}

export class DiscountInputDto {
  @ApiProperty({ enum: KINDS, enumName: "DiscountKind" })
  @IsIn(KINDS)
  kind!: (typeof KINDS)[number];

  @ApiPropertyOptional({ maxLength: DISCOUNT_BOUNDS.codeMax, description: "Needed for a code: 3 to 32 letters, digits, `-` or `_`; kept upper case." })
  @IsOptional()
  @IsString()
  @MaxLength(DISCOUNT_BOUNDS.codeMax + 10)
  code?: string;

  @ApiProperty({ type: DiscountNameInputDto, description: "Needed in at least one language for an automatic discount." })
  @IsDefined()
  @ValidateNested()
  @Type(() => DiscountNameInputDto)
  name!: DiscountNameInputDto;

  @ApiProperty({ enum: VALUE_KINDS, enumName: "DiscountValueKind" })
  @IsIn(VALUE_KINDS)
  valueKind!: (typeof VALUE_KINDS)[number];

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(DISCOUNT_BOUNDS.amountMax)
  value!: number;

  @ApiProperty({ enum: TARGETS, enumName: "DiscountTarget" })
  @IsIn(TARGETS)
  target!: (typeof TARGETS)[number];

  @ApiPropertyOptional({ type: [String], description: "Needed on products: 1 to 100 of the store's products." })
  @IsOptional()
  @IsUUID("all", { each: true })
  @ArrayMaxSize(DISCOUNT_BOUNDS.products)
  productIds?: string[];

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(DISCOUNT_BOUNDS.amountMax)
  minimumSubtotal?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(DISCOUNT_BOUNDS.usageLimitMax)
  usageLimit?: number | null;

  @ApiPropertyOptional({ description: "One use per shopper's phone. Codes only." })
  @IsOptional()
  @IsBoolean()
  oncePerShopper?: boolean;

  @ApiPropertyOptional({ type: String, nullable: true, description: "The store's day it starts, `YYYY-MM-DD`, today or later. Left out or null: now (an edit keeps a start that has passed)." })
  @IsOptional()
  @Matches(DAY)
  startsOn?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, description: "Whole days it runs, ending at midnight the store's time. Null or left out: no end." })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(DISCOUNT_BOUNDS.daysMax)
  days?: number | null;
}

// ---- In the cart ----

export const CODE_STATES = ["applied", "beaten", "minimum", "no_products", "used_up", "unavailable"] as const;

export class CartDiscountDto {
  @ApiProperty({ enum: KINDS, enumName: "DiscountKind" })
  kind!: (typeof KINDS)[number];

  @ApiProperty({ type: String, nullable: true })
  code!: string | null;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ description: "What it takes off, minor units." })
  amount!: number;
}

export class CartCodeDto {
  @ApiProperty()
  code!: string;

  @ApiProperty({
    enum: CODE_STATES,
    enumName: "CartCodeState",
    description: "`applied`; `beaten` (another discount saves more); `minimum` (the cart is under `minimumSubtotal`); `no_products` (none of its products are in the cart); `used_up` (its last use went to another order since it was added); `unavailable` (ended since it was added).",
  })
  state!: (typeof CODE_STATES)[number];

  @ApiProperty({ type: Number, nullable: true })
  minimumSubtotal!: number | null;
}

export class ApplyCodeDto {
  @ApiProperty({ maxLength: DISCOUNT_BOUNDS.codeMax })
  @IsString()
  @MaxLength(DISCOUNT_BOUNDS.codeMax + 10)
  code!: string;
}

/** What an order shows of the discount it used. */
export class OrderDiscountDto {
  @ApiProperty({ enum: KINDS, enumName: "DiscountKind" })
  kind!: (typeof KINDS)[number];

  @ApiProperty({ type: String, nullable: true })
  code!: string | null;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ description: "What it took off, minor units." })
  amount!: number;
}
