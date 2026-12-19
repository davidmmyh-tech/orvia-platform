import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { BillingPeriod, Currency, type LineFeature, PaymentKind, PaymentPurpose, PaymentStatus, PriceRegion, RefundRequestStatus, SubscriptionEndReason, SubscriptionStatus } from "@/generated/prisma/enums";
import { AccountAddOnDto, BOUGHT_ADD_ON_FEATURES, type BoughtAddOnFeature } from "@/modules/core/entitlements/entitlements.module";
import { ADD_ON_FEATURES, type AddOnFeature, MAX_ADD_ON_QUANTITY } from "./add-ons/add-on-rules";
import { LINE_FEATURES, LINE_REFUSALS, type LineRefusal, MAX_FIRST_SLOTS } from "./lines/line-rules";

const PERIODS = Object.values(BillingPeriod);

export class LocalizedTextDto {
  @ApiProperty({ example: "Test starter" }) en: string;
  @ApiProperty({ example: "بداية اختبار" }) ar: string;
}

// ---- Requests ----

/** Slots bought with the plan in a first purchase (renewing-lines.md). */
export class FirstSlotsDto {
  @ApiProperty({ description: "Extra workspace slots, on top of what the package covers.", minimum: 0, maximum: MAX_FIRST_SLOTS, example: 1 })
  @IsInt()
  @Min(0)
  @Max(MAX_FIRST_SLOTS)
  workspaces: number;

  @ApiProperty({ description: "Website slots, on top of what the package covers.", minimum: 0, maximum: MAX_FIRST_SLOTS, example: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_FIRST_SLOTS)
  websites: number;
}

/** What a first purchase is of: the package and period, and the slots bought with it. */
export class SubscriptionChoiceDto {
  @ApiProperty({ format: "uuid", description: "An active package." })
  @IsUUID()
  packageId: string;

  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod", description: "A period the package sells in the account's region." })
  @IsIn(PERIODS)
  period: BillingPeriod;

  @ApiProperty({ type: FirstSlotsDto, required: false, description: "Slots paid for with the plan, in the same payment, for the same period. Left out: none." })
  @IsOptional()
  @ValidateNested()
  @Type(() => FirstSlotsDto)
  lines?: FirstSlotsDto;

  @ApiProperty({ type: [String], format: "uuid", required: false, description: "When the account has more workspaces in use than the plan and the slots make room for: the ones to keep first. The rest are locked when the payment is confirmed; nothing is deleted. Left out: the oldest stay." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID(undefined, { each: true })
  keepWorkspaceIds?: string[];
}

export class StartSubscriptionDto extends SubscriptionChoiceDto {

  @ApiProperty({ format: "uuid", description: "Made by the client once per attempt: the same key again answers the same subscription instead of starting another." })
  @IsUUID()
  startKey: string;
}

export class BuyAddOnDto {
  @ApiProperty({ enum: ADD_ON_FEATURES, enumName: "AddOnFeature", description: "users adds to the limit; aiCredits buys credit packs." })
  @IsIn(ADD_ON_FEATURES)
  feature: AddOnFeature;

  @ApiProperty({ description: "How many people or packs.", minimum: 1, maximum: MAX_ADD_ON_QUANTITY, example: 2 })
  @IsInt()
  @Min(1)
  @Max(MAX_ADD_ON_QUANTITY)
  quantity: number;

  @ApiProperty({ format: "uuid", description: "Made by the client once per attempt: the same key again answers the same purchase instead of buying twice." })
  @IsUUID()
  purchaseKey: string;
}

export class ScheduleChangeDto {
  @ApiProperty({ format: "uuid", description: "An active package; may be the current one, with another period." })
  @IsUUID()
  packageId: string;

  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" })
  @IsIn(PERIODS)
  period: BillingPeriod;
}

export class RequestRefundDto {
  @ApiProperty({ description: "Why the owner asks, in their words. Staff read it.", minLength: 1, maxLength: 1000, example: "We stopped using it this month." })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason: string;
}

export class ApproveRefundDto {
  @ApiProperty({ description: "In the payment's smallest unit; at most what is left of it (`refund_too_large`).", minimum: 1, example: 4_900 })
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  amount: number;
}

export class RefuseRefundDto {
  @ApiProperty({ description: "Staff's reason. The owner never sees it.", minLength: 1, maxLength: 1000, example: "The period was fully used." })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason: string;
}

export class SetBillingCountryDto {
  @ApiProperty({ description: "ISO 3166-1 alpha-2, upper case. Egypt (EG) is the egypt region; every other country, global.", example: "SA", pattern: "^[A-Z]{2}$" })
  @Matches(/^[A-Z]{2}$/)
  country: string;

  @ApiProperty({ description: "Why, for the audit record.", minLength: 1, maxLength: 500, example: "The business moved to Saudi Arabia." })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason: string;
}

// ---- Responses ----

export class PackageRefDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "starter" }) key: string;
  @ApiProperty({ type: LocalizedTextDto, description: "The package's current name." }) name: LocalizedTextDto;
}

export class SubscriptionPeriodDto {
  @ApiProperty({ description: "1 for the first paid period.", example: 1 }) number: number;
  @ApiProperty({ format: "date-time" }) startsAt: string;
  @ApiProperty({ format: "date-time" }) endsAt: string;
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" }) period: BillingPeriod;
  @ApiProperty({ enum: PriceRegion, enumName: "PriceRegion" }) region: PriceRegion;
  @ApiProperty({ description: "What was paid for it, in the smallest unit.", example: 34_900 }) amount: number;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ type: LocalizedTextDto, description: "The package's name when the period was bought." }) name: LocalizedTextDto;
  @ApiProperty({ type: "object", additionalProperties: true, description: "The limits bought, as packages store them (users, workspaces, aiCredits)." }) limits: Record<string, unknown>;
  @ApiProperty() rolloverEnabled: boolean;
  @ApiProperty({ type: Number, nullable: true }) rolloverCap: number | null;
}

export class ScheduledChangeDto {
  @ApiProperty({ type: PackageRefDto }) package: PackageRefDto;
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" }) period: BillingPeriod;
}

export class SubscriptionDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: SubscriptionStatus, enumName: "SubscriptionStatus" }) status: SubscriptionStatus;
  @ApiProperty({ type: PackageRefDto, description: "The package it is on (and renews into, unless a change is scheduled)." }) package: PackageRefDto;
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" }) period: BillingPeriod;
  @ApiProperty({ type: SubscriptionPeriodDto, nullable: true, description: "The paid period now running, or the last one. Null before the first payment." }) currentPeriod: SubscriptionPeriodDto | null;
  @ApiProperty({ description: "Ends when the paid period ends instead of renewing." }) cancelAtPeriodEnd: boolean;
  @ApiProperty({ type: ScheduledChangeDto, nullable: true, description: "Applied at the next renewal." }) scheduledChange: ScheduledChangeDto | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "past_due: when the renewal charge is tried again." }) nextRetryAt: string | null;
  @ApiProperty({ description: "Paid with simulated money: label it \"test\"." }) simulated: boolean;
  @ApiProperty({ type: String, nullable: true, description: "pending_payment with a real provider: where the owner pays. Always null with the simulator." }) checkoutUrl: string | null;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) canceledAt: string | null;
  @ApiProperty({ enum: SubscriptionEndReason, enumName: "SubscriptionEndReason", nullable: true }) endReason: SubscriptionEndReason | null;
}

export class SubscriptionStateDto {
  @ApiProperty({ type: SubscriptionDto, nullable: true, description: "The live subscription, else the last one that ended, else null." }) subscription: SubscriptionDto | null;
  @ApiProperty({ enum: PriceRegion, enumName: "PriceRegion", description: "The account's region now, from its billing country: the prices to show." }) region: PriceRegion;
  @ApiProperty({ description: "New subscriptions are open (flag customer_subscriptions)." }) subscriptionsOpen: boolean;
  @ApiProperty({ description: "The region's payment slot is running (not disabled): paying is possible." }) paymentsOpen: boolean;
  @ApiProperty({ description: "The region's slot runs the simulator: a payment now is a test, and no money moves." }) simulated: boolean;
}

/** One add-on as this account can buy it now. */
export class AddOnOfferDto {
  @ApiProperty({ enum: ADD_ON_FEATURES, enumName: "AddOnFeature" }) feature: AddOnFeature;
  @ApiProperty({ type: Number, nullable: true, description: "One person or pack, in the region's currency (smallest unit). Null: not sold in the region.", example: 9900 }) unitPrice: number | null;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ type: Number, nullable: true, description: "aiCredits: credits in one pack.", example: 500 }) packSize: number | null;
  @ApiProperty({
    enum: ["no_plan", "unlimited", "not_sold"],
    enumName: "AddOnUnavailableReason",
    nullable: true,
    description: "Why it cannot be bought now: the account has no plan, the feature is unlimited for it, or no price (or pack size) in its region. Null: it can.",
  })
  unavailable: "no_plan" | "unlimited" | "not_sold" | null;
}

/** What the account bought, and what it can buy in its region (add-ons-and-credits.md). */
export class AddOnsDto {
  @ApiProperty({ enum: PriceRegion, enumName: "PriceRegion" }) region: PriceRegion;
  @ApiProperty({ description: "Buying is open (flag add_ons)." }) open: boolean;
  @ApiProperty({ description: "The region's payment slot is running." }) paymentsOpen: boolean;
  @ApiProperty({ description: "The region's slot runs the simulator: a payment now is a test." }) simulated: boolean;
  @ApiProperty({ type: [AddOnOfferDto] }) offers: AddOnOfferDto[];
  @ApiProperty({ type: [AccountAddOnDto], description: "Newest first; removed ones (refunded) included." }) bought: AccountAddOnDto[];
}

export class AddOnPurchaseDto {
  @ApiProperty({ enum: PaymentStatus, enumName: "PaymentStatus", description: "succeeded: the add-on counts now. pending: it counts once the provider confirms." }) status: PaymentStatus;
  @ApiProperty({ format: "uuid" }) paymentId: string;
  @ApiProperty({ type: AccountAddOnDto, nullable: true, description: "Once paid." }) addOn: AccountAddOnDto | null;
  @ApiProperty({ type: String, nullable: true, description: "A real provider's page to pay on; null with the simulator." }) checkoutUrl: string | null;
}

// ---- Renewing lines (renewing-lines.md) ----

export class BuyLineDto {
  @ApiProperty({ enum: LINE_FEATURES, enumName: "LineFeature", description: "workspaces: room for one more workspace. websites: one more workspace's website." })
  @IsIn(LINE_FEATURES)
  feature: LineFeature;

  @ApiProperty({ format: "uuid", description: "Made by the client once per attempt: the same key again answers the same purchase instead of charging twice." })
  @IsUUID()
  purchaseKey: string;
}

export class RenewalListItemDto {
  @ApiProperty({ format: "uuid", description: "A workspace of the account that is in use (not locked)." })
  @IsUUID()
  workspaceId: string;

  @ApiProperty({ description: "False: let this workspace go at the next renewal. It is locked then, and nothing is deleted." })
  @IsBoolean()
  keep: boolean;

  @ApiProperty({ description: "False: switch its website off at the next renewal." })
  @IsBoolean()
  keepWebsite: boolean;
}

export class FreeSlotsDto {
  @ApiProperty({ description: "Free workspace slots to renew. More than there are: all of them.", minimum: 0, example: 0 })
  @IsInt()
  @Min(0)
  workspaces: number;

  @ApiProperty({ description: "Free website slots to renew.", minimum: 0, example: 0 })
  @IsInt()
  @Min(0)
  websites: number;
}

/** The owner's renewal list. Workspaces left out keep their tick. */
export class SetRenewalListDto {
  @ApiProperty({ type: [RenewalListItemDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RenewalListItemDto)
  workspaces: RenewalListItemDto[];

  @ApiProperty({ type: FreeSlotsDto, required: false, description: "How many slots nobody uses still renew. Left out: all of them." })
  @IsOptional()
  @ValidateNested()
  @Type(() => FreeSlotsDto)
  freeSlots?: FreeSlotsDto;
}

export class SetWebsiteDto {
  @ApiProperty({ description: "True: switch the workspace's website on, into a free website place. False: off, which frees the place at once." })
  @IsBoolean()
  on: boolean;
}

/** What one more slot costs today: the days left of the paid period. */
export class LineChargeDto {
  @ApiProperty({ description: "Smallest unit, rounded up.", example: 9950 }) amount: number;
  @ApiProperty({ description: "The days charged; today counts whole.", example: 15 }) days: number;
  @ApiProperty({ description: "The days in the whole period.", example: 30 }) ofDays: number;
}

/** One kind of line as this account can buy it now. */
export class LineOfferDto {
  @ApiProperty({ enum: LINE_FEATURES, enumName: "LineFeature" }) feature: LineFeature;
  @ApiProperty({ type: Number, nullable: true, description: "One month, in the region's currency (smallest unit). A period costs it times its months. Null: not sold in the region.", example: 19_900 }) monthlyPrice: number | null;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ type: LineChargeDto, nullable: true, description: "What buying one now charges. Null while it cannot be bought." }) charge: LineChargeDto | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "What that charge pays until: the paid period's end, when the line renews with the plan." }) paidUntil: string | null;
  @ApiProperty({
    enum: LINE_REFUSALS,
    enumName: "LineUnavailableReason",
    nullable: true,
    description: "Why it cannot be bought now: no paying subscription (a trial buys nothing), a renewal is failing, the subscription is set to end, the plan has no bound on workspaces, or no price in the region. Null: it can.",
  })
  unavailable: LineRefusal | null;
}

/** One paid slot. */
export class LineSlotDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: LINE_FEATURES, enumName: "LineFeature" }) feature: LineFeature;
  @ApiProperty({ description: "The monthly price it was last charged at.", example: 19_900 }) monthlyPrice: number;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ format: "date-time" }) paidUntil: string;
  @ApiProperty({ description: "It renews with the plan at `paidUntil`. False: it ends then." }) renews: boolean;
  @ApiProperty({ type: String, nullable: true, description: "The workspace using it, by name. Null: free, for the next workspace created (or website switched on) at no charge.", example: "Second shop" }) usedBy: string | null;
}

export class LinesCoveredDto {
  @ApiProperty({ type: Number, nullable: true, description: "Workspaces the plan covers with no slot, with what Orvistra gave. Null: no bound.", example: 1 }) workspaces: number | null;
  @ApiProperty({ description: "Websites the plan covers with no slot.", example: 0 }) websites: number;
}

/** One thing a payment charged for, or a renewal will: the plan, or a slot. */
export class PaymentLineDto {
  @ApiProperty({ enum: LINE_FEATURES, enumName: "LineFeature", nullable: true, description: "Null: the plan itself." }) feature: LineFeature | null;
  @ApiProperty({ example: 9950 }) amount: number;
  @ApiProperty({ type: Number, nullable: true, description: "Slots: the monthly price used." }) monthlyPrice: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "Slots bought inside a period: the days charged. Null: a whole period." }) days: number | null;
  @ApiProperty({ type: String, nullable: true, description: "The workspace that used the slot when it was charged, as named then. Null: a free slot, or the plan." }) workspaceName: string | null;
}

export class SlotCountDto {
  @ApiProperty({ description: "Slots that count now.", example: 2 }) now: number;
  @ApiProperty({ description: "Of them, nobody uses now.", example: 1 }) free: number;
  @ApiProperty({ description: "Slots the next renewal charges.", example: 2 }) renewing: number;
  @ApiProperty({ description: "Of those, slots nobody would use.", example: 1 }) freeRenewing: number;
}

export class RenewalSlotsDto {
  @ApiProperty({ type: SlotCountDto }) workspaces: SlotCountDto;
  @ApiProperty({ type: SlotCountDto }) websites: SlotCountDto;
}

/** One workspace in the renewal list. */
export class RenewalWorkspaceDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Second shop" }) name: string;
  @ApiProperty({ description: "The owner's tick." }) keep: boolean;
  @ApiProperty({ description: "It keeps its place at the renewal. False: it is locked then (let go, or beyond what the next plan and the ticked slots cover)." }) stays: boolean;
  @ApiProperty({ description: "Its website is switched on now." }) websiteOn: boolean;
  @ApiProperty({ description: "The owner's tick for its website." }) keepWebsite: boolean;
  @ApiProperty({ description: "Its website stays on at the renewal." }) websiteStays: boolean;
}

/** What the next renewal charges, in one payment, and who keeps their place. */
export class RenewalDto {
  @ApiProperty({ format: "date-time" }) renewsAt: string;
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" }) period: BillingPeriod;
  @ApiProperty({ description: "The plan's own price.", example: 34_900 }) planAmount: number;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ description: "The plan and every slot that renews.", example: 54_800 }) total: number;
  @ApiProperty({ type: [PaymentLineDto], description: "The slots charged, each with the workspace it is for, at the monthly prices in force now." }) lines: PaymentLineDto[];
  @ApiProperty({ type: [RenewalWorkspaceDto], description: "Workspaces in use, oldest first." }) workspaces: RenewalWorkspaceDto[];
  @ApiProperty({ type: RenewalSlotsDto }) slots: RenewalSlotsDto;
}

export class QuoteWorkspaceDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Second shop" }) name: string;
  @ApiProperty({ description: "It keeps its place with this purchase. False: it is locked when the payment is confirmed." }) stays: boolean;
}

export class QuoteCoveredDto {
  @ApiProperty({ type: Number, nullable: true, description: "Workspaces the package covers with no slot. Null: no bound." }) workspaces: number | null;
  @ApiProperty({ description: "Websites the package covers with no slot.", example: 0 }) websites: number;
}

/** One kind of line in a first purchase. */
export class QuoteLineOfferDto {
  @ApiProperty({ enum: LINE_FEATURES, enumName: "LineFeature" }) feature: LineFeature;
  @ApiProperty({ type: Number, nullable: true, description: "The monthly price in the account's region. Null: not sold there." }) monthlyPrice: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "What one slot costs for the chosen period. Null: not sold." }) amount: number | null;
  @ApiProperty({ enum: ["unlimited", "not_sold"], nullable: true, description: "Why it cannot be included. Null: it can." }) unavailable: "unlimited" | "not_sold" | null;
}

/** What a first purchase would charge, in one payment, and who keeps their place (renewing-lines.md). */
export class SubscriptionQuoteDto {
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" }) period: BillingPeriod;
  @ApiProperty({ description: "The plan's own price.", example: 34_900 }) planAmount: number;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ description: "The plan and every slot asked for.", example: 54_800 }) total: number;
  @ApiProperty({ type: [PaymentLineDto], description: "The slots charged, workspaces first, each with the workspace it is for." }) lines: PaymentLineDto[];
  @ApiProperty({ description: "False: lines are closed (flag `add_ons`), so the purchase is the plan alone." }) linesOpen: boolean;
  @ApiProperty({ type: [QuoteLineOfferDto] }) offers: QuoteLineOfferDto[];
  @ApiProperty({ type: QuoteCoveredDto }) covered: QuoteCoveredDto;
  @ApiProperty({ description: "Workspace slots it takes to keep every workspace in use.", example: 1 }) slotsToKeepAll: number;
  @ApiProperty({ type: [QuoteWorkspaceDto], description: "Workspaces in use, oldest first." }) workspaces: QuoteWorkspaceDto[];
}

export class LockedWorkspaceDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Third shop" }) name: string;
  @ApiProperty({ format: "date-time" }) lockedAt: string;
}

/** The account's slots, and what one more costs (renewing-lines.md). */
export class LinesDto {
  @ApiProperty({ enum: PriceRegion, enumName: "PriceRegion" }) region: PriceRegion;
  @ApiProperty({ description: "Buying is open (flag add_ons)." }) open: boolean;
  @ApiProperty({ description: "The region's payment slot is running." }) paymentsOpen: boolean;
  @ApiProperty({ description: "The region's slot runs the simulator: a payment now is a test." }) simulated: boolean;
  @ApiProperty({ type: LinesCoveredDto }) covered: LinesCoveredDto;
  @ApiProperty({ type: [LineOfferDto] }) offers: LineOfferDto[];
  @ApiProperty({ type: [LineSlotDto], description: "Slots that count now: workspaces first, each kind oldest first." }) slots: LineSlotDto[];
  @ApiProperty({ type: RenewalDto, nullable: true, description: "The next renewal as it stands. Null when none is coming: no active subscription, one set to end, or a package that ended." }) renewal: RenewalDto | null;
  @ApiProperty({ type: [LockedWorkspaceDto], description: "Locked workspaces: beyond what the plan and its slots cover. Read-only until unlocked into a free place." }) locked: LockedWorkspaceDto[];
}

export class LinePurchaseDto {
  @ApiProperty({ enum: PaymentStatus, enumName: "PaymentStatus", description: "succeeded: the slot counts now. pending: it counts once the provider confirms." }) status: PaymentStatus;
  @ApiProperty({ format: "uuid" }) paymentId: string;
  @ApiProperty({ type: LineSlotDto, nullable: true, description: "Once paid." }) slot: LineSlotDto | null;
  @ApiProperty({ type: String, nullable: true, description: "A real provider's page to pay on; null with the simulator." }) checkoutUrl: string | null;
}

export class PaymentAddOnDto {
  @ApiProperty({ enum: BOUGHT_ADD_ON_FEATURES, enumName: "BoughtAddOnFeature" }) feature: BoughtAddOnFeature;
  @ApiProperty({ example: 2 }) quantity: number;
  @ApiProperty({ type: Number, nullable: true, description: "Credit packs: the credits in all." }) credits: number | null;
}

export class CardDto {
  @ApiProperty({ example: "visa" }) brand: string;
  @ApiProperty({ example: "4242" }) last4: string;
}

export class RefundRequestStateDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: RefundRequestStatus, enumName: "RefundRequestStatus" }) status: RefundRequestStatus;
  @ApiProperty({ format: "date-time" }) createdAt: string;
}

export class PaymentDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: PaymentKind, enumName: "PaymentKind" }) kind: PaymentKind;
  @ApiProperty({ enum: PaymentStatus, enumName: "PaymentStatus" }) status: PaymentStatus;
  @ApiProperty({ example: 34_900 }) amount: number;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ type: String, nullable: true, description: "Succeeded charges and refunds.", example: "2026-000001" }) receiptNumber: string | null;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) settledAt: string | null;
  @ApiProperty({ description: "Simulated money: label it \"test\"." }) simulated: boolean;
  @ApiProperty({ type: CardDto, nullable: true }) card: CardDto | null;
  @ApiProperty({ type: String, nullable: true, description: "Failed: the provider's reason, such as card_declined or card_region_mismatch." }) failureCode: string | null;
  @ApiProperty({ type: LocalizedTextDto, nullable: true, description: "Charges: the package paid for." }) packageName: LocalizedTextDto | null;
  @ApiProperty({ type: PaymentAddOnDto, nullable: true, description: "Add-on charges: what was bought." }) addOn: PaymentAddOnDto | null;
  @ApiProperty({ type: [PaymentLineDto], description: "Charges that include renewing lines: what was charged, line by line. Empty otherwise." }) lines: PaymentLineDto[];
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod", nullable: true }) period: BillingPeriod | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "The paid period it bought." }) periodStartsAt: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) periodEndsAt: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Refunds: the payment refunded." }) refundOfId: string | null;
  @ApiProperty({ description: "Charges: the sum refunded so far.", example: 0 }) refunded: number;
  @ApiProperty({ type: RefundRequestStateDto, nullable: true, description: "Charges: the latest refund request." }) refundRequest: RefundRequestStateDto | null;
}

export class ReceiptDto extends PaymentDto {
  @ApiProperty({ type: LocalizedTextDto, nullable: true, description: "The region's VAT note, shown on the receipt." }) vatNote: LocalizedTextDto | null;
}

export class AdminPaymentDto extends PaymentDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Null once the account is deleted: the record stays." }) accountId: string | null;
  @ApiProperty({ enum: PriceRegion, enumName: "PriceRegion" }) slot: PriceRegion;
  @ApiProperty({ example: "simulated" }) provider: string;
  @ApiProperty({ enum: PaymentPurpose, enumName: "PaymentPurpose", nullable: true }) purpose: PaymentPurpose | null;
}

export class AdminPaymentsPageDto {
  @ApiProperty({ type: [AdminPaymentDto] }) items: AdminPaymentDto[];
  @ApiProperty({ example: 120 }) total: number;
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: 50 }) pageSize: number;
}

export class RefundRequestSummaryDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: RefundRequestStatus, enumName: "RefundRequestStatus" }) status: RefundRequestStatus;
  @ApiProperty({ description: "The owner's words." }) reason: string;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) decidedAt: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) accountId: string | null;
  @ApiProperty({ format: "uuid" }) paymentId: string;
  @ApiProperty({ type: String, nullable: true }) receiptNumber: string | null;
  @ApiProperty({ description: "What the payment charged." }) paid: number;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ type: Number, nullable: true, description: "Refunded: the amount staff chose." }) amount: number | null;
  @ApiProperty() simulated: boolean;
}

export class RefundPeriodDto {
  @ApiProperty({ format: "date-time" }) startsAt: string;
  @ApiProperty({ format: "date-time" }) endsAt: string;
  @ApiProperty({ description: "How much of the period has passed, 0 to 1.", example: 0.4 }) used: number;
}

export class RefundRequestDetailDto extends RefundRequestSummaryDto {
  @ApiProperty({ type: AdminPaymentDto }) payment: AdminPaymentDto;
  @ApiProperty({ type: RefundPeriodDto, nullable: true, description: "The period the payment bought." }) period: RefundPeriodDto | null;
  @ApiProperty({ description: "What is left to refund of the payment." }) refundable: number;
  @ApiProperty({ enum: SubscriptionStatus, enumName: "SubscriptionStatus", nullable: true, description: "Its subscription now. A refund cancels it at once." }) subscriptionStatus: SubscriptionStatus | null;
  @ApiProperty({ type: String, nullable: true, description: "Refused: staff's reason." }) staffReason: string | null;
  @ApiProperty({ type: String, nullable: true, description: "Who decided (staff display name)." }) decidedBy: string | null;
}

export class SavedCardDto {
  @ApiProperty({ enum: PriceRegion, enumName: "PriceRegion" }) slot: PriceRegion;
  @ApiProperty({ example: "visa" }) brand: string;
  @ApiProperty({ example: "4242" }) last4: string;
  @ApiProperty({ example: "EG" }) country: string;
  @ApiProperty({ format: "date-time" }) savedAt: string;
}

export class AccountBillingDto {
  @ApiProperty({ example: "EG" }) billingCountry: string;
  @ApiProperty({ enum: PriceRegion, enumName: "PriceRegion", description: "From the billing country; a renewal uses the region at that moment." }) region: PriceRegion;
  @ApiProperty({ type: SubscriptionDto, nullable: true }) subscription: SubscriptionDto | null;
  @ApiProperty({ type: [SubscriptionPeriodDto], description: "Every paid period of the account's subscriptions, newest first." }) periods: SubscriptionPeriodDto[];
  @ApiProperty({ type: [AdminPaymentDto], description: "Newest first." }) payments: AdminPaymentDto[];
  @ApiProperty({ type: [SavedCardDto] }) savedCards: SavedCardDto[];
  @ApiProperty({ type: [RefundRequestSummaryDto] }) refundRequests: RefundRequestSummaryDto[];
}

export class BillingSeriesDto {
  @ApiProperty({ example: "subscriptions_started" }) name: string;
  @ApiProperty({ type: [Number] }) values: number[];
}

export class RevenueSeriesDto {
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ type: [Number], description: "Per day: succeeded charges minus refunds, in the smallest unit. Never summed across currencies." }) values: number[];
  @ApiProperty({ description: "Simulated money only." }) simulated: boolean;
}

export class BillingOverviewDto {
  @ApiProperty({ type: [String], description: "The last 30 days, oldest first (YYYY-MM-DD, UTC)." }) days: string[];
  @ApiProperty({
    type: [BillingSeriesDto],
    description:
      "Per day: subscriptions_started, subscriptions_renewed, subscriptions_past_due, subscriptions_canceled, payments_succeeded_egypt, payments_failed_egypt, payments_succeeded_global, payments_failed_global, refunds_requested, refunds_decided.",
  })
  series: BillingSeriesDto[];
  @ApiProperty({ type: [RevenueSeriesDto], description: "One series per currency (and real or simulated)." }) revenue: RevenueSeriesDto[];
  @ApiProperty({ description: "Subscriptions active now." }) active: number;
  @ApiProperty() pastDue: number;
  @ApiProperty() pendingPayment: number;
  @ApiProperty({ description: "Payments pending for over 30 minutes: the reconciliation job asks their provider." }) stuckPayments: number;
  @ApiProperty() openRefundRequests: number;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) renewalsLastRunAt: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) reconcileLastRunAt: string | null;
}
