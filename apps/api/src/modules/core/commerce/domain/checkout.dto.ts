/** What the API takes and answers for shipping, a store's cart and placing an order (docs/features/commerce/checkout.md). */
import { ApiProperty, ApiPropertyOptional, getSchemaPath } from "@nestjs/swagger";
import { CHECKOUT_BOUNDS } from "@orvistra/templates";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsDefined, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { StorePictureDto } from "@/modules/core/sites/sites.module";
import { LocalTextDto, textInput } from "./catalog.dto";
import { MONEY_MAX } from "./catalog-rules";
import { DELIVERY_TIME_MAX, MAX_SHIPPING_WAYS, PICKUP_ADDRESS_MAX, REFERENCE_LENGTH, WAY_NAME_MAX } from "./checkout-rules";
import { CartCodeDto, CartDiscountDto, OrderDiscountDto } from "./discounts.dto";

const money = { description: "In the store's currency, whole minor units." } as const;
const SHIPPING_KINDS = ["delivery", "pickup"] as const;

// ---- The merchant's settings ----

export class ShippingWayDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: SHIPPING_KINDS, enumName: "ShippingKind" })
  kind!: "delivery" | "pickup";

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty(money)
  price!: number;

  @ApiProperty({ type: Number, nullable: true, description: "Free when the order's products come to at least this. Null: never." })
  freeOver!: number | null;

  @ApiProperty({ type: [String], description: "Governorate keys it delivers to, in a country with a place list. Empty: everywhere in the store's country." })
  zones!: string[];

  @ApiProperty({ type: LocalTextDto, description: "When it arrives, as the merchant writes it." })
  deliveryTime!: LocalTextDto;

  @ApiProperty({ type: LocalTextDto, nullable: true, description: "Where a pick-up is collected. Null for a delivery." })
  pickupAddress!: LocalTextDto | null;
}

export class WayNameInputDto extends textInput(WAY_NAME_MAX) {}
export class DeliveryTimeInputDto extends textInput(DELIVERY_TIME_MAX) {}
export class PickupAddressInputDto extends textInput(PICKUP_ADDRESS_MAX) {}

export class ShippingWayInputDto {
  @ApiPropertyOptional({ format: "uuid", description: "A way the store has. Left out: a new one." })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ enum: SHIPPING_KINDS, enumName: "ShippingKind" })
  @IsIn(SHIPPING_KINDS)
  kind!: "delivery" | "pickup";

  @ApiProperty({ type: WayNameInputDto, description: "In at least one language." })
  @IsDefined()
  @ValidateNested()
  @Type(() => WayNameInputDto)
  name!: WayNameInputDto;

  @ApiProperty({ ...money, minimum: 0, maximum: MONEY_MAX })
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  price!: number;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1, maximum: MONEY_MAX })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MONEY_MAX)
  freeOver?: number | null;

  @ApiPropertyOptional({ type: [String], description: "Governorate keys. Only for a delivery, and only in a country with a place list." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  zones?: string[];

  @ApiPropertyOptional({ type: DeliveryTimeInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeliveryTimeInputDto)
  deliveryTime?: DeliveryTimeInputDto;

  @ApiPropertyOptional({ type: PickupAddressInputDto, description: "Required for a pick-up, in at least one language." })
  @IsOptional()
  @ValidateNested()
  @Type(() => PickupAddressInputDto)
  pickupAddress?: PickupAddressInputDto;
}

export class SaveShippingDto {
  @ApiProperty({ type: [ShippingWayInputDto], maxItems: MAX_SHIPPING_WAYS, description: "All of the store's ways, in order. One left out is removed; orders keep their own copy." })
  @IsArray()
  @ArrayMaxSize(MAX_SHIPPING_WAYS)
  @ValidateNested({ each: true })
  @Type(() => ShippingWayInputDto)
  ways!: ShippingWayInputDto[];
}

export class SaveOrderChatDto {
  @ApiProperty({ type: String, nullable: true, maxLength: CHECKOUT_BOUNDS.phone, description: "A phone the store's country takes (`phoneOf` of `@orvistra/templates`). Null: \"Order on WhatsApp\" is not offered." })
  @IsOptional()
  @IsString()
  @MaxLength(CHECKOUT_BOUNDS.phone)
  phone!: string | null;
}

export class CheckoutSettingsDto {
  @ApiProperty({ example: "EG", description: "The store's country (ISO 3166-1 alpha-2): EG for every store. Its list of governorates and areas gives the zones." })
  country!: string;

  @ApiProperty({ example: "EGP", description: "The currency every price is in (ISO 4217): EGP in every store." })
  currency!: string;

  @ApiProperty()
  minorUnits!: number;

  @ApiProperty({ type: [ShippingWayDto], description: "In the merchant's order. With none, the store takes no orders." })
  ways!: ShippingWayDto[];

  @ApiProperty({ type: String, nullable: true, description: "`+` and digits." })
  orderChatPhone!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The number orders are taken on while the store has none of its own: the business's WhatsApp number (business-details.md). Null when the store has its own, or the business has none.", example: "+201001234567" })
  orderChatDefault!: string | null;

  @ApiProperty({ description: "Whether this person may change them: the owner and admins." })
  canManage!: boolean;
}

// ---- A shopper's cart ----

const CART_STATES = ["available", "fewer_left", "unavailable"] as const;

export class CartOptionDto {
  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ type: LocalTextDto })
  value!: LocalTextDto;
}

export class CartAnswerDto {
  @ApiProperty({ type: LocalTextDto, description: "The question, as the product asks it now." })
  label!: LocalTextDto;

  @ApiProperty()
  answer!: string;
}

export class CartLineDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "0a1b2c3d", description: "Its product's key: `/products/{slug}-{key}`." })
  productKey!: string;

  @ApiProperty()
  productSlug!: string;

  @ApiProperty({ format: "uuid" })
  variantId!: string;

  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: [CartOptionDto] })
  options!: CartOptionDto[];

  @ApiProperty({ type: [CartAnswerDto] })
  answers!: CartAnswerDto[];

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "Its variant's picture, or its product's first; one of `pictureFacts`." })
  picture!: string | null;

  @ApiProperty({ description: "How many the shopper asked for." })
  quantity!: number;

  @ApiProperty({ enum: CART_STATES, enumName: "CartLineState", description: "`fewer_left`: counted at `counted`, what is left. `unavailable`: shown and not counted (taken off the store, or none left)." })
  state!: (typeof CART_STATES)[number];

  @ApiProperty({ description: "How many count in the total." })
  counted!: number;

  @ApiProperty({ type: Number, nullable: true, ...money })
  unitPrice!: number | null;

  @ApiProperty({ ...money, description: "`unitPrice` × `counted`." })
  lineTotal!: number;
}

export class CartWayDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ enum: SHIPPING_KINDS, enumName: "ShippingKind" })
  kind!: "delivery" | "pickup";

  @ApiProperty({ type: LocalTextDto })
  name!: LocalTextDto;

  @ApiProperty({ ...money, description: "For this cart: 0 when free over its amount." })
  cost!: number;

  @ApiProperty({ type: Number, nullable: true, ...money })
  freeOver!: number | null;

  @ApiProperty({ type: LocalTextDto })
  deliveryTime!: LocalTextDto;

  @ApiProperty({ type: LocalTextDto, nullable: true })
  pickupAddress!: LocalTextDto | null;
}

const BLOCKS = ["empty", "nothing_available", "no_way"] as const;
export type CheckoutBlock = (typeof BLOCKS)[number];

export class CartOnlinePaymentDto {
  @ApiProperty({ description: "The simulator's: takes no money, and the page says \"test\"." })
  simulated!: boolean;
}

export class CartDto {
  @ApiProperty({ type: String, nullable: true, description: "Given once, when this answer made the cart: the sites app keeps it in the shopper's cookie. The API keeps only its hash." })
  token!: string | null;

  @ApiProperty({ example: "EGP", description: "The currency every price is in (ISO 4217): EGP in every store." })
  currency!: string;

  @ApiProperty()
  minorUnits!: number;

  @ApiProperty({ type: [CartLineDto], description: "Oldest first." })
  lines!: CartLineDto[];

  @ApiProperty({ description: "How many pieces count, for the cart's link." })
  count!: number;

  @ApiProperty(money)
  subtotal!: number;

  @ApiProperty({ type: CartDiscountDto, nullable: true, description: "The one discount that applies: of those that fit, the one that saves the most. Null: none." })
  discount!: CartDiscountDto | null;

  @ApiProperty({ type: CartCodeDto, nullable: true, description: "The code the shopper added, and whether it is the one applied. Null: none added." })
  code!: CartCodeDto | null;

  @ApiProperty({ type: [CartWayDto], description: "The ways that reach `zone`, in the merchant's order, priced for this cart after its discount. Without a zone, the ways that reach everyone." })
  ways!: CartWayDto[];

  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "The way the total uses: the one asked for when it fits, else the cheapest." })
  way!: string | null;

  @ApiProperty(money)
  shipping!: number;

  @ApiProperty({ description: "The subtotal less the discount, plus shipping; in minor units." })
  total!: number;

  @ApiProperty({ type: String, nullable: true, enum: BLOCKS, enumName: "CheckoutBlock", description: "Why it cannot be ordered now. Null: it can." })
  blocked!: CheckoutBlock | null;

  @ApiProperty({ description: "Whether \"Order on WhatsApp\" is offered: the store has a number for it." })
  chatOffered!: boolean;

  @ApiProperty({ type: CartOnlinePaymentDto, nullable: true, description: "Paying online, when the store's own gateway is connected and working. Null: cash only." })
  onlinePayment!: CartOnlinePaymentDto | null;

  @ApiProperty({ type: "object", additionalProperties: { $ref: getSchemaPath(StorePictureDto) }, description: "The pictures the lines name, by file id." })
  pictureFacts!: Record<string, StorePictureDto>;
}

export class CartQueryDto {
  @ApiPropertyOptional({ description: "A governorate key, in a country with a place list: the ways are those that reach it." })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  zone?: string;

  @ApiPropertyOptional({ format: "uuid", description: "The way the shopper chose." })
  @IsOptional()
  @IsUUID()
  way?: string;
}

export class AddToCartDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  variantId!: string;

  @ApiProperty({ minimum: 1, maximum: CHECKOUT_BOUNDS.quantity })
  @IsInt()
  @Min(1)
  @Max(CHECKOUT_BOUNDS.quantity)
  quantity!: number;

  @ApiPropertyOptional({ type: "object", additionalProperties: { type: "string" }, description: "The answers to the product's questions, by buyer field id." })
  @IsOptional()
  @IsObject()
  answers?: Record<string, string>;
}

export class ChangeCartLineDto {
  @ApiProperty({ minimum: 0, maximum: CHECKOUT_BOUNDS.quantity, description: "0 removes the line." })
  @IsInt()
  @Min(0)
  @Max(CHECKOUT_BOUNDS.quantity)
  quantity!: number;
}

// ---- Placing an order ----

export class ShopperInputDto {
  @ApiProperty({ maxLength: CHECKOUT_BOUNDS.name })
  @IsString()
  @MaxLength(CHECKOUT_BOUNDS.name)
  name!: string;

  @ApiProperty({ maxLength: CHECKOUT_BOUNDS.phone, description: "A phone the store's country takes." })
  @IsString()
  @MaxLength(CHECKOUT_BOUNDS.phone)
  phone!: string;

  @ApiProperty({ maxLength: CHECKOUT_BOUNDS.email })
  @IsString()
  @MaxLength(CHECKOUT_BOUNDS.email)
  email!: string;

  @ApiPropertyOptional({ maxLength: CHECKOUT_BOUNDS.note })
  @IsOptional()
  @IsString()
  @MaxLength(CHECKOUT_BOUNDS.note)
  note?: string;
}

export class AddressInputDto {
  @ApiPropertyOptional({ description: "A governorate key, in a country with a place list." })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  governorate?: string;

  @ApiPropertyOptional({ description: "An area key of that governorate, or `other` with `areaText`." })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  area?: string;

  @ApiPropertyOptional({ maxLength: CHECKOUT_BOUNDS.place })
  @IsOptional()
  @IsString()
  @MaxLength(CHECKOUT_BOUNDS.place)
  areaText?: string;

  @ApiPropertyOptional({ maxLength: CHECKOUT_BOUNDS.place, description: "In a country with no place list." })
  @IsOptional()
  @IsString()
  @MaxLength(CHECKOUT_BOUNDS.place)
  city?: string;

  @ApiPropertyOptional({ maxLength: CHECKOUT_BOUNDS.line })
  @IsOptional()
  @IsString()
  @MaxLength(CHECKOUT_BOUNDS.line)
  line?: string;
}

const CHANNELS = ["website", "chat"] as const;

export class PlaceOrderDto {
  @ApiProperty({ minLength: 16, maxLength: 64, description: "Made by the shopper's page once per checkout: the same key again answers the same order." })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{16,64}$/)
  key!: string;

  @ApiProperty({ format: "uuid" })
  @IsUUID()
  way!: string;

  @ApiProperty({ ...money, description: "The total the shopper was shown. Another total now: `order_total_changed`, and nothing is placed." })
  @IsInt()
  @Min(0)
  expectedTotal!: number;

  @ApiProperty({ type: ShopperInputDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => ShopperInputDto)
  shopper!: ShopperInputDto;

  @ApiPropertyOptional({ type: AddressInputDto, description: "Required for a delivery; left out for a pick-up." })
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressInputDto)
  address?: AddressInputDto;

  @ApiProperty({ enum: CHANNELS, enumName: "OrderChannel" })
  @IsIn(CHANNELS)
  channel!: (typeof CHANNELS)[number];

  @ApiProperty({ enum: ["en", "ar"], description: "The language of the page it was placed from." })
  @IsIn(["en", "ar"])
  language!: "en" | "ar";

  @ApiPropertyOptional({ enum: ["cash", "online"], enumName: "PaymentMethod", default: "cash", description: "`online`: on the store's own gateway, offered when the cart says `onlinePayment`. The order then waits for its payment with its stock held, and `payUrl` is where to send the shopper." })
  @IsOptional()
  @IsIn(["cash", "online"])
  payment?: "cash" | "online";
}

export class PlacedOrderDto {
  @ApiProperty({ example: "K7M2Q9XA", minLength: REFERENCE_LENGTH, maxLength: REFERENCE_LENGTH })
  reference!: string;

  @ApiProperty({ description: "The secret in the link to the order's page. Answered every time the same key is sent; kept only as a hash." })
  token!: string;

  @ApiProperty({ type: String, nullable: true, description: "For an order placed through chat: the number to open WhatsApp with, `+` and digits." })
  chatPhone!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "For an order to be paid online: the gateway's page, where to send the shopper now. It sends them back to the order's page." })
  payUrl!: string | null;
}

export class OrderPaymentSummaryDto {
  @ApiProperty({ enum: ["starting", "pending", "paid", "failed", "expired", "refunded"], enumName: "OrderPaymentState", description: "`failed` or `expired`: not paid, and the order ended." })
  state!: "starting" | "pending" | "paid" | "failed" | "expired" | "refunded";

  @ApiProperty({ type: String, nullable: true, description: "The gateway's page, while the order waits for its payment." })
  payUrl!: string | null;

  @ApiProperty({ format: "date-time", description: "Not paid by then, the order ends." })
  holdUntil!: string;
}

export class OrderLineSummaryDto {
  @ApiProperty({ type: LocalTextDto })
  title!: LocalTextDto;

  @ApiProperty({ type: [CartOptionDto] })
  options!: CartOptionDto[];

  @ApiProperty({ type: [CartAnswerDto] })
  answers!: CartAnswerDto[];

  @ApiProperty()
  quantity!: number;

  @ApiProperty(money)
  unitPrice!: number;

  @ApiProperty(money)
  lineTotal!: number;
}

export class OrderSummaryDto {
  @ApiProperty()
  reference!: string;

  @ApiProperty({ enum: ["awaiting_payment", "received", "approved", "shipped", "delivered", "cancelled", "declined", "refused_at_delivery", "returned"], enumName: "OrderStatus" })
  status!: string;

  @ApiProperty({ enum: ["cash", "online"], enumName: "PaymentMethod" })
  paymentMethod!: "cash" | "online";

  @ApiProperty({ enum: ["unpaid", "paid", "refunded"], enumName: "OrderPaymentStatus" })
  paymentStatus!: "unpaid" | "paid" | "refunded";

  @ApiProperty({ type: OrderPaymentSummaryDto, nullable: true, description: "For an order paid online: where its payment stands." })
  payment!: OrderPaymentSummaryDto | null;

  @ApiProperty({ enum: ["website", "chat", "typed"], enumName: "OrderSource", description: "`typed`: the store typed it in for the shopper." })
  channel!: "website" | "chat" | "typed";

  @ApiProperty({ format: "date-time" })
  placedAt!: string;

  @ApiProperty({ example: "EGP" })
  currency!: string;

  @ApiProperty()
  minorUnits!: number;

  @ApiProperty({ type: [OrderLineSummaryDto] })
  lines!: OrderLineSummaryDto[];

  @ApiProperty(money)
  subtotal!: number;

  @ApiProperty({ type: OrderDiscountDto, nullable: true })
  discount!: OrderDiscountDto | null;

  @ApiProperty(money)
  shipping!: number;

  @ApiProperty(money)
  total!: number;

  @ApiProperty({ type: CartWayDto, description: "The way it was sent with, as it was then." })
  way!: CartWayDto;

  @ApiProperty({ description: "The shopper's name, as given." })
  shopperName!: string;

  @ApiProperty({ type: String, nullable: true, description: "For an order placed through chat: the store's number, to open WhatsApp again." })
  chatPhone!: string | null;

  @ApiProperty({ type: () => [OrderStepSummaryDto], description: "The steps it reached, the first first: placed (`received`), approved, shipped, delivered, or how it ended." })
  steps!: OrderStepSummaryDto[];

  @ApiProperty({ type: String, nullable: true, description: "Who carries it, once it ships." })
  courier!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Its number with the courier." })
  trackingNumber!: string | null;
}

export class OrderStepSummaryDto {
  @ApiProperty({ enum: ["awaiting_payment", "received", "approved", "shipped", "delivered", "cancelled", "declined", "refused_at_delivery", "returned"], enumName: "OrderStatus" })
  status!: string;

  @ApiProperty({ format: "date-time" })
  at!: string;
}

export class OrderTokenQueryDto {
  @ApiProperty({ description: "The secret from the order's link." })
  @IsString()
  @MaxLength(64)
  token!: string;
}

// ---- Staff ----

export class CheckoutNumbersDto {
  @ApiProperty({ description: "Stores with at least one shipping way: they can take orders once public." })
  storesTakingOrders!: number;

  @ApiProperty({ description: "Carts with something in them." })
  carts!: number;

  @ApiProperty({ description: "Orders placed in the last 7 days, every store." })
  ordersLast7Days!: number;

  @ApiProperty({ description: "Of those, placed through chat." })
  chatOrdersLast7Days!: number;

  @ApiProperty({ description: "Of those, by shoppers who came by a tracked link." })
  linkOrdersLast7Days!: number;

  @ApiProperty({ description: "Campaigns whose cost was typed: how much the revenue report is used." })
  campaignsWithCost!: number;
}
