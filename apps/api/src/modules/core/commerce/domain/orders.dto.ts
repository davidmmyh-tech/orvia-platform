/** What the API takes and answers for running a store's orders in the dashboard (docs/features/commerce/orders.md). */
import { ApiProperty, ApiPropertyOptional, OmitType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsBoolean, IsDefined, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from "class-validator";
import type { PostChannel } from "@/generated/prisma/enums";
import { LocalTextDto } from "./catalog.dto";
import { AddressInputDto, CartAnswerDto, CartOptionDto, CartWayDto, ShopperInputDto } from "./checkout.dto";
import { OrderDiscountDto } from "./discounts.dto";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "./order-rules";
import { LINK_CHANNELS, OrderSourceDto } from "./tracked-links.dto";

/** A shopper who called or wrote may give no email: the order is then not emailed to them. */
export class TypedShopperDto extends OmitType(ShopperInputDto, ["email"] as const) {
  @ApiPropertyOptional({ maxLength: 254, description: "Empty or left out: the shopper is not emailed." })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;
}

const money = { description: "In the store's currency, whole minor units." } as const;
const CHANNELS = ["website", "chat", "typed"] as const;
export const PAYMENT_METHODS = ["cash", "online"] as const;
const EVENT_KINDS = ["placed", "status", "payment", "edited", "courier"] as const;

/** Bounds of what the merchant types; the dashboard's forms repeat them. */
export const ORDER_BOUNDS = { merchantNote: 2000, courier: 80, trackingNumber: 80, lines: 50, quantity: 999 } as const;

type Status = (typeof ORDER_STATUSES)[number];
type Payment = (typeof PAYMENT_STATUSES)[number];

export class PlaceDto {
  @ApiProperty()
  key!: string;

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;
}

export class OrderAddressDto {
  @ApiProperty({ type: PlaceDto, nullable: true })
  governorate!: PlaceDto | null;

  @ApiProperty({ type: PlaceDto, nullable: true, description: "The listed area, or the typed one (`key` is `other`)." })
  area!: PlaceDto | null;

  @ApiProperty({ type: String, nullable: true, description: "In a country with no place list." })
  city!: string | null;

  @ApiProperty()
  line!: string;
}

export class OrderRowDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  reference!: string;

  @ApiProperty({ enum: ORDER_STATUSES, enumName: "OrderStatus" })
  status!: Status;

  @ApiProperty({ enum: PAYMENT_STATUSES, enumName: "OrderPaymentStatus" })
  paymentStatus!: Payment;

  @ApiProperty({ enum: PAYMENT_METHODS, enumName: "PaymentMethod", description: "`online`: paid on the store's own gateway, which alone marks it paid or refunded." })
  paymentMethod!: (typeof PAYMENT_METHODS)[number];

  @ApiProperty({ enum: CHANNELS, enumName: "OrderSource" })
  channel!: (typeof CHANNELS)[number];

  @ApiProperty({ format: "date-time" })
  placedAt!: string;

  @ApiProperty()
  shopperName!: string;

  @ApiProperty({ description: "`+` and digits." })
  shopperPhone!: string;

  @ApiProperty({ description: "Pieces in it." })
  pieces!: number;

  @ApiProperty(money)
  total!: number;

  @ApiProperty({ example: "EGP" })
  currency!: string;

  @ApiProperty()
  minorUnits!: number;

  @ApiProperty({ enum: ["delivery", "pickup"], enumName: "ShippingKind" })
  wayKind!: "delivery" | "pickup";
}

export class OrderCountsDto {
  @ApiProperty({ description: "Waiting for the merchant to approve or decline." })
  received!: number;

  @ApiProperty({ type: String, nullable: true, format: "date-time", description: "When the oldest of those was placed." })
  oldestReceivedAt!: string | null;

  @ApiProperty({ description: "Approved and not shipped yet." })
  approved!: number;

  @ApiProperty({ description: "Shipped and not delivered yet." })
  shipped!: number;
}

export class OrdersPageDto {
  @ApiProperty({ type: [OrderRowDto] })
  items!: OrderRowDto[];

  @ApiProperty({ type: String, nullable: true, description: "Pass as `cursor` for the next page. Null: this is the last." })
  nextCursor!: string | null;

  @ApiProperty({ type: OrderCountsDto })
  counts!: OrderCountsDto;
}

export class ListOrdersDto {
  @ApiPropertyOptional({ enum: ORDER_STATUSES, enumName: "OrderStatus" })
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: Status;

  @ApiPropertyOptional({ maxLength: 80, description: "A reference, a phone or part of a name." })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

export class OrderLineDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ format: "uuid" })
  productId!: string;

  @ApiProperty({ format: "uuid" })
  variantId!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: [CartOptionDto] })
  options!: CartOptionDto[];

  @ApiProperty({ type: [CartAnswerDto] })
  answers!: CartAnswerDto[];

  @ApiProperty({ type: String, nullable: true })
  sku!: string | null;

  @ApiProperty()
  quantity!: number;

  @ApiProperty(money)
  unitPrice!: number;

  @ApiProperty(money)
  lineTotal!: number;

  @ApiProperty({ type: Number, nullable: true, description: "What one cost the merchant to make, as it was when ordered. Only for the owner and admins; null for a member." })
  unitCost!: number | null;
}

export class OrderEventDto {
  @ApiProperty({ enum: EVENT_KINDS, enumName: "OrderEventKind" })
  kind!: (typeof EVENT_KINDS)[number];

  @ApiProperty({ type: String, nullable: true, description: "For `status` and `payment`: the value before." })
  from!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "For `status` and `payment`: the value after." })
  to!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Who did it. Null: the shopper, or a person since deleted." })
  byName!: string | null;

  @ApiProperty({ format: "date-time" })
  at!: string;
}

export class MerchantOrderDto extends OrderRowDto {
  @ApiProperty()
  shopperEmail!: string;

  @ApiProperty({ description: "What the shopper wrote with it." })
  note!: string;

  @ApiProperty({ description: "The merchant's own words; never shown to the shopper." })
  merchantNote!: string;

  @ApiProperty({ enum: ["en", "ar"] })
  language!: "en" | "ar";

  @ApiProperty({ type: OrderAddressDto, nullable: true, description: "Null for a pick-up." })
  address!: OrderAddressDto | null;

  @ApiProperty({ type: CartWayDto, description: "The way it goes with, as it was when ordered." })
  way!: CartWayDto;

  @ApiProperty({ type: [OrderLineDto] })
  lines!: OrderLineDto[];

  @ApiProperty(money)
  subtotal!: number;

  @ApiProperty({ type: OrderDiscountDto, nullable: true, description: "The discount it was placed with, and what it takes off now." })
  discount!: OrderDiscountDto | null;

  @ApiProperty(money)
  shipping!: number;

  @ApiProperty({ type: String, nullable: true })
  courier!: string | null;

  @ApiProperty({ type: String, nullable: true })
  trackingNumber!: string | null;

  @ApiProperty({ type: Boolean, nullable: true, description: "For a return or a refusal at delivery: whether the items went back into stock." })
  restocked!: boolean | null;

  @ApiProperty({ enum: ORDER_STATUSES, enumName: "OrderStatus", isArray: true, description: "Where it can go from here." })
  next!: Status[];

  @ApiProperty({ enum: PAYMENT_STATUSES, enumName: "OrderPaymentStatus", isArray: true, description: "The payment changes the merchant can make now." })
  paymentNext!: Payment[];

  @ApiProperty({ description: "Its lines and address can still change: until it ships." })
  editable!: boolean;

  @ApiProperty({ type: OrderSourceDto, nullable: true, description: "Where the shopper came from. Null for an order typed in with nothing said, or from before it was kept." })
  source!: OrderSourceDto | null;

  @ApiProperty({ type: [OrderEventDto], description: "What happened to it, the oldest first." })
  events!: OrderEventDto[];
}

export class MoveOrderDto {
  @ApiProperty({ enum: ORDER_STATUSES, enumName: "OrderStatus" })
  @IsIn(ORDER_STATUSES)
  to!: Status;

  @ApiPropertyOptional({ description: "For `refused_at_delivery` and `returned`, required: whether the items go back into stock." })
  @IsOptional()
  @IsBoolean()
  restock?: boolean;

  @ApiPropertyOptional({ maxLength: ORDER_BOUNDS.courier, description: "For `shipped`: who carries it." })
  @IsOptional()
  @IsString()
  @MaxLength(ORDER_BOUNDS.courier)
  courier?: string;

  @ApiPropertyOptional({ maxLength: ORDER_BOUNDS.trackingNumber, description: "For `shipped`: its number with the courier." })
  @IsOptional()
  @IsString()
  @MaxLength(ORDER_BOUNDS.trackingNumber)
  trackingNumber?: string;
}

export class SetPaymentDto {
  @ApiProperty({ enum: PAYMENT_STATUSES, enumName: "OrderPaymentStatus" })
  @IsIn(PAYMENT_STATUSES)
  to!: Payment;
}

export class SetCourierDto {
  @ApiProperty({ maxLength: ORDER_BOUNDS.courier, description: "Empty: none." })
  @IsString()
  @MaxLength(ORDER_BOUNDS.courier)
  courier!: string;

  @ApiProperty({ maxLength: ORDER_BOUNDS.trackingNumber, description: "Empty: none." })
  @IsString()
  @MaxLength(ORDER_BOUNDS.trackingNumber)
  trackingNumber!: string;
}

export class SetMerchantNoteDto {
  @ApiProperty({ maxLength: ORDER_BOUNDS.merchantNote })
  @IsString()
  @MaxLength(ORDER_BOUNDS.merchantNote)
  note!: string;
}

export class EditLineDto {
  @ApiProperty({ format: "uuid", description: "A line of the order." })
  @IsUUID()
  id!: string;

  @ApiProperty({ minimum: 0, maximum: ORDER_BOUNDS.quantity, description: "0 takes the line away." })
  @IsInt()
  @Min(0)
  @Max(ORDER_BOUNDS.quantity)
  quantity!: number;
}

export class EditOrderDto {
  @ApiPropertyOptional({ type: [EditLineDto], description: "The lines to change. A line left out stays. At least one line must be left." })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => EditLineDto)
  @ArrayMaxSize(ORDER_BOUNDS.lines)
  lines?: EditLineDto[];

  @ApiPropertyOptional({ type: AddressInputDto, description: "The corrected address, for a delivery." })
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressInputDto)
  address?: AddressInputDto;
}

export class TypedLineDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  variantId!: string;

  @ApiProperty({ minimum: 1, maximum: ORDER_BOUNDS.quantity })
  @IsInt()
  @Min(1)
  @Max(ORDER_BOUNDS.quantity)
  quantity!: number;
}

export class TypeOrderDto {
  @ApiProperty({ type: TypedShopperDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => TypedShopperDto)
  shopper!: TypedShopperDto;

  @ApiProperty({ type: [TypedLineDto] })
  @ValidateNested({ each: true })
  @Type(() => TypedLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(ORDER_BOUNDS.lines)
  lines!: TypedLineDto[];

  @ApiProperty({ format: "uuid" })
  @IsUUID()
  way!: string;

  @ApiPropertyOptional({ type: AddressInputDto, description: "Required for a delivery." })
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressInputDto)
  address?: AddressInputDto;

  @ApiProperty({ enum: ["en", "ar"], description: "The language the shopper's emails are in." })
  @IsIn(["en", "ar"])
  language!: "en" | "ar";

  @ApiPropertyOptional({ format: "uuid", description: "The campaign it came from, by the merchant's word (revenue.md): the report shows it as typed." })
  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @ApiPropertyOptional({ enum: LINK_CHANNELS, enumName: "PostChannel", description: "The channel it came from, the same way." })
  @IsOptional()
  @IsIn(LINK_CHANNELS)
  cameFrom?: PostChannel;
}

export class TypedOrderDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  reference!: string;
}

export class ShopperRowDto {
  @ApiProperty()
  name!: string;

  @ApiProperty({ description: "`+` and digits: a shopper is known by their phone." })
  phone!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ description: "Orders that did not end badly." })
  orders!: number;

  @ApiProperty(money)
  total!: number;

  @ApiProperty({ format: "date-time" })
  firstAt!: string;

  @ApiProperty({ format: "date-time" })
  lastAt!: string;
}

export class ShoppersPageDto {
  @ApiProperty({ type: [ShopperRowDto] })
  items!: ShopperRowDto[];

  @ApiProperty({ type: String, nullable: true })
  nextCursor!: string | null;

  @ApiProperty({ example: "EGP", description: "The currency every price is in (ISO 4217): EGP in every store." })
  currency!: string;

  @ApiProperty()
  minorUnits!: number;
}

export class ListShoppersDto {
  @ApiPropertyOptional({ maxLength: 80, description: "A phone or part of a name." })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

/** The order's page, for the shopper: the steps it reached. */
export class OrderStepDto {
  @ApiProperty({ enum: ORDER_STATUSES, enumName: "OrderStatus" })
  status!: Status;

  @ApiProperty({ format: "date-time" })
  at!: string;
}
