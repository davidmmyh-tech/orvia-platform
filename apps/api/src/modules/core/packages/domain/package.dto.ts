import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MAX_CREDIT_BLOCKS, MAX_EXTRA_WORKSPACES, MAX_PRICE_MINOR } from "@orvistra/content";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from "class-validator";
import { BetterDealDto } from "@/modules/core/billing/billing.module";
import { BillingPeriod, Currency, PackageStatus } from "@/generated/prisma/enums";
import { KEY_PATTERN, MAX_CUSTOM_DESIGNS, MAX_LIMIT } from "./package-rules";

// ---- Inputs ----

export class PackageNameDto {
  @ApiProperty({ example: "Starter", maxLength: 40 })
  @IsString()
  @MaxLength(40)
  en: string;

  @ApiProperty({ example: "البداية", maxLength: 40 })
  @IsString()
  @MaxLength(40)
  ar: string;
}

export class PackageDescriptionDto {
  @ApiProperty({ example: "One specialist for a focused job.", maxLength: 200 })
  @IsString()
  @MaxLength(200)
  en: string;

  @ApiProperty({ example: "متخصص واحد لمهمة محددة.", maxLength: 200 })
  @IsString()
  @MaxLength(200)
  ar: string;
}

export class CardFeatureDto {
  @ApiProperty({ example: "Approval inbox and team room", maxLength: 120 })
  @IsString()
  @MaxLength(120)
  en: string;

  @ApiProperty({ example: "وكيل واحد من اختيارك", maxLength: 120 })
  @IsString()
  @MaxLength(120)
  ar: string;
}

export class CardCtaDto {
  @ApiProperty({ example: "Start with Starter", maxLength: 40 })
  @IsString()
  @MaxLength(40)
  en: string;

  @ApiProperty({ example: "ابدأ بالبداية", maxLength: 40 })
  @IsString()
  @MaxLength(40)
  ar: string;
}

/** The package's landing card: the copy around its name and prices. */
export class PackageCardDto {
  @ApiProperty({ type: [CardFeatureDto], description: "What the card lists, in order. Publishing needs at least one.", maxItems: 12 })
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => CardFeatureDto)
  features: CardFeatureDto[];

  @ApiProperty({ type: CardCtaDto, description: "The card's button. Empty strings are allowed in a draft." })
  @IsDefined()
  @ValidateNested()
  @Type(() => CardCtaDto)
  cta: CardCtaDto;

  @ApiProperty({ description: "Marked with the section's badge (\"Most popular\").", example: false })
  @IsBoolean()
  highlighted: boolean;
}

export class LimitDto {
  @ApiProperty({ description: "Unlimited is a flag, never a number. True: `max` is ignored.", example: false })
  @IsBoolean()
  unlimited: boolean;

  @ApiProperty({ type: Number, nullable: true, description: "The maximum when not unlimited. Null when unlimited.", example: 3, minimum: 0, maximum: MAX_LIMIT })
  @ValidateIf((dto: LimitDto) => !dto.unlimited)
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  max: number | null;
}

export class LimitsDto {
  @ApiProperty({ type: LimitDto, nullable: true, description: "Members plus pending invites. Null: not set yet (drafts only)." })
  @ValidateIf((_: unknown, value: unknown) => value !== null)
  @IsDefined()
  @ValidateNested()
  @Type(() => LimitDto)
  users: LimitDto | null;

  @ApiProperty({ type: LimitDto, nullable: true, description: "Workspaces. Null: not set yet (drafts only)." })
  @ValidateIf((_: unknown, value: unknown) => value !== null)
  @IsDefined()
  @ValidateNested()
  @Type(() => LimitDto)
  workspaces: LimitDto | null;

  @ApiProperty({ type: LimitDto, nullable: true, description: "AI credits each month. Null: not set yet (drafts only)." })
  @ValidateIf((_: unknown, value: unknown) => value !== null)
  @IsDefined()
  @ValidateNested()
  @Type(() => LimitDto)
  aiCredits: LimitDto | null;

  @ApiProperty({ type: LimitDto, nullable: true, description: "Storage for the account's files, in MB. Null: not set yet (drafts only)." })
  @ValidateIf((_: unknown, value: unknown) => value !== null)
  @IsDefined()
  @ValidateNested()
  @Type(() => LimitDto)
  storageMb: LimitDto | null;
}

export class RolloverDto {
  @ApiProperty({ description: "Unused monthly AI credits carry over to the next month. Not with unlimited credits.", example: true })
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ type: Number, nullable: true, description: "The most credits carried over. Required when enabled; null when not.", example: 1000, minimum: 1, maximum: MAX_LIMIT })
  @ValidateIf((dto: RolloverDto) => dto.enabled)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  cap: number | null;
}

export class CreatePackageDto {
  @ApiProperty({ description: "What pricing cards and subscriptions refer to. Lowercase letters, digits and dashes. Never changes.", example: "starter", pattern: KEY_PATTERN.source })
  @Matches(KEY_PATTERN)
  key: string;

  @ApiProperty({ type: PackageNameDto, description: "Both languages, filled." })
  @IsDefined()
  @ValidateNested()
  @Type(() => PackageNameDto)
  name: PackageNameDto;
}

export class RevisionDto {
  @ApiProperty({ description: "The revision the editor loaded. Refused with package_version_conflict if someone saved since.", example: 3, minimum: 1 })
  @IsInt()
  @Min(1)
  revision: number;
}

export class UpdatePackageDto extends RevisionDto {
  @ApiPropertyOptional({ type: PackageNameDto, description: "Empty strings are allowed in a draft." })
  @IsOptional()
  @ValidateNested()
  @Type(() => PackageNameDto)
  name?: PackageNameDto;

  @ApiPropertyOptional({ type: PackageDescriptionDto, description: "Empty strings are allowed in a draft." })
  @IsOptional()
  @ValidateNested()
  @Type(() => PackageDescriptionDto)
  description?: PackageDescriptionDto;

  @ApiPropertyOptional({ type: LimitsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LimitsDto)
  limits?: LimitsDto;

  @ApiPropertyOptional({ type: RolloverDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RolloverDto)
  rollover?: RolloverDto;

  @ApiPropertyOptional({ description: "Websites the package pays for with no slot: that many workspaces can switch their website on at no extra charge.", minimum: 0, maximum: MAX_LIMIT, example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  websitesCovered?: number;

  @ApiPropertyOptional({ description: "Whether the package includes the marketing team (the AI team and social posting). With the websites it covers it names the package's kind.", example: true })
  @IsOptional()
  @IsBoolean()
  includesMarketing?: boolean;

  @ApiPropertyOptional({ description: "Whether a store may open at the merchant's own domain. It does not change the package's kind.", example: false })
  @IsOptional()
  @IsBoolean()
  includesOwnDomain?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: MAX_CUSTOM_DESIGNS, description: "Free custom designs it includes (sites/custom-designs.md), given once per account the first time it pays for a package that includes any.", example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CUSTOM_DESIGNS)
  customDesigns?: number;
}

export class SetCardDto extends RevisionDto {
  @ApiProperty({ type: PackageCardDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => PackageCardDto)
  card: PackageCardDto;
}

export class PriceInputDto {
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod", example: "month_1" })
  @IsIn(Object.values(BillingPeriod))
  period: BillingPeriod;

  @ApiProperty({ description: "The final amount in EGP, in piastres, tax included if any.", example: 150000, minimum: 1, maximum: MAX_PRICE_MINOR })
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE_MINOR)
  amount: number;
}

export class SetPricesDto extends RevisionDto {
  @ApiProperty({ type: [PriceInputDto], description: "Every price of the package, at most one per period. A period left out is not sold." })
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => PriceInputDto)
  prices: PriceInputDto[];
}

export class ArchivePackageDto {
  @ApiProperty({ type: String, nullable: true, format: "uuid", description: "An active package subscribers move to at renewal. Null: their subscription ends." })
  @ValidateIf((_: unknown, value: unknown) => value !== null)
  @IsUUID()
  replacementId: string | null;
}

export class ReorderPackagesDto {
  @ApiProperty({ type: [String], format: "uuid", description: "Every package, in the new order." })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("all", { each: true })
  packageIds: string[];
}

export class VatNoteTextDto {
  @ApiProperty({ example: "Prices include VAT.", minLength: 1, maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  en: string;

  @ApiProperty({ example: "الأسعار شاملة ضريبة القيمة المضافة.", minLength: 1, maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  ar: string;
}

/** What prices include. A note, never a rate. */
export class VatNoteDto {
  @ApiProperty({ type: VatNoteTextDto, nullable: true, description: "Null: no note." })
  @ValidateIf((_: unknown, value: unknown) => value !== null)
  @ValidateNested()
  @Type(() => VatNoteTextDto)
  note: VatNoteTextDto | null;
}

/** The landing pricing section's text, in the @orvistra/content PricingText shape. */
export class SetPricingTextDto {
  @ApiProperty({
    type: "object",
    additionalProperties: true,
    description: "PricingText: title, subtitle, badge, switchLabels (period), periods, saving, storage (limited, unlimited); each `{ en, ar }`, every string filled. `saving` may use `{percent}` and `{amount}`; `storage.limited` may use `{size}` (unit included).",
  })
  @IsObject()
  text: Record<string, unknown>;
}

// ---- Outputs ----

export class PriceDto {
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" })
  period: BillingPeriod;

  @ApiProperty({ description: "In piastres.", example: 150000 })
  amount: number;

  @ApiProperty({ enum: Currency, enumName: "Currency" })
  currency: Currency;
}

export class PackageRefDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "starter" })
  key: string;
}

export class PackageVersionSummaryDto {
  @ApiProperty({ example: 2 })
  version: number;

  @ApiProperty({ format: "date-time", description: "When it was saved (a draft's single version: its last save)." })
  savedAt: string;

  @ApiProperty({ type: String, nullable: true, description: "Staff display name; null when the account is gone." })
  savedBy: string | null;
}

export class PackageDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "starter" })
  key: string;

  @ApiProperty({ enum: PackageStatus, enumName: "PackageStatus" })
  status: PackageStatus;

  @ApiProperty({ description: "Place in the list, from 0." })
  sortOrder: number;

  @ApiProperty({ description: "Send it back with a save; it changes on every save." })
  revision: number;

  @ApiProperty({ description: "The version new subscribers get and the landing shows." })
  currentVersion: number;

  @ApiProperty({ format: "date-time" })
  createdAt: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  publishedAt: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  archivedAt: string | null;

  @ApiProperty({ type: PackageRefDto, nullable: true, description: "Archived: where subscribers move at renewal." })
  replacement: PackageRefDto | null;

  @ApiProperty({ type: PackageNameDto })
  name: PackageNameDto;

  @ApiProperty({ type: PackageDescriptionDto })
  description: PackageDescriptionDto;

  @ApiProperty({ type: LimitsDto })
  limits: LimitsDto;

  @ApiProperty({ type: RolloverDto })
  rollover: RolloverDto;

  @ApiProperty({ description: "Websites the package pays for with no slot.", example: 0 })
  websitesCovered: number;

  @ApiProperty({ description: "Whether the package includes the marketing team: the AI team and social posting.", example: true })
  includesMarketing: boolean;

  @ApiProperty({ description: "Whether a store may open at the merchant's own domain.", example: false })
  includesOwnDomain: boolean;

  @ApiProperty({ description: "Free custom designs it includes, given once per account.", example: 0 })
  customDesigns: number;

  @ApiProperty({ enum: ["marketing", "website", "bundle", "none"], description: "What the package is, worked out from the marketing switch and the websites it covers. `none`: it sells nothing and cannot be published.", example: "marketing" })
  kind: "marketing" | "website" | "bundle" | "none";

  @ApiProperty({ type: [PriceDto], description: "The current version's prices, by period." })
  prices: PriceDto[];

  @ApiProperty({ type: PackageCardDto })
  card: PackageCardDto;

  @ApiProperty({ type: [String], description: "What publishing still needs (`name.ar`, `prices`, `card.cta.en`). Empty: ready.", example: [] })
  missing: string[];

  @ApiProperty({ type: [PackageVersionSummaryDto], description: "Newest first." })
  versions: PackageVersionSummaryDto[];
}

export class PublicPriceDto extends PriceDto {}

export class PublicLimitDto {
  @ApiProperty()
  unlimited: boolean;

  @ApiPropertyOptional({ description: "Present when not unlimited." })
  max?: number;
}

export class PublicLimitsDto {
  @ApiProperty({ type: PublicLimitDto })
  users: PublicLimitDto;

  @ApiProperty({ type: PublicLimitDto })
  workspaces: PublicLimitDto;

  @ApiProperty({ type: PublicLimitDto, description: "Per month." })
  aiCredits: PublicLimitDto;

  @ApiProperty({ type: PublicLimitDto, description: "Storage, in MB." })
  storageMb: PublicLimitDto;
}

/** Extra workspaces, or extra websites, as a package offers them. */
export class ExtraSlotsDto {
  @ApiProperty({ description: "One, for one month, in piastres.", example: 19_900 }) monthlyPrice: number;
  @ApiProperty({ description: "The most one purchase may include.", example: MAX_EXTRA_WORKSPACES }) max: number;
}

/** Extra monthly AI credits as a package's card offers them, in blocks. */
export class ExtraCreditsDto {
  @ApiProperty({ description: "One block, for one month, in piastres.", example: 9_900 }) monthlyPrice: number;
  @ApiProperty({ description: "The credits one block adds every month.", example: 500 }) credits: number;
  @ApiProperty({ description: "The most blocks a plan may have.", example: MAX_CREDIT_BLOCKS }) max: number;
}

/** What can be added to the package (renewing-lines.md). */
export class PublicExtrasDto {
  @ApiProperty({ type: ExtraSlotsDto, nullable: true, description: "Null: not offered (no price, lines closed, or the package has no bound on workspaces)." }) workspaces: ExtraSlotsDto | null;
  @ApiProperty({ type: ExtraSlotsDto, nullable: true, description: "Null: not offered (no price, or lines or websites closed)." }) websites: ExtraSlotsDto | null;
  @ApiProperty({ type: ExtraCreditsDto, nullable: true, description: "Null: not offered (no price or size set, lines closed, or the package has no bound on credits)." }) aiCredits: ExtraCreditsDto | null;
}

/** What a visitor put on a package's card, to be priced (packages-and-prices.md). */
export class PackageQuoteQueryDto {
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" })
  @IsIn(Object.values(BillingPeriod))
  period: BillingPeriod;

  @ApiProperty({ required: false, description: "Extra workspaces.", minimum: 0, maximum: MAX_EXTRA_WORKSPACES, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_EXTRA_WORKSPACES)
  workspaces?: number;

  @ApiProperty({ required: false, description: "Extra websites.", minimum: 0, maximum: MAX_EXTRA_WORKSPACES, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_EXTRA_WORKSPACES)
  websites?: number;

  @ApiProperty({ required: false, description: "Blocks of extra monthly credits.", minimum: 0, maximum: MAX_CREDIT_BLOCKS, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_CREDIT_BLOCKS)
  creditBlocks?: number;
}

/** A package, its period and what is added to it, as the landing's address carries it: by key, never with a price. */
export class PlanChoiceDto {
  @ApiProperty({ description: "The package's key, as the landing's pricing cards give it.", example: "starter", pattern: KEY_PATTERN.source })
  @Matches(KEY_PATTERN)
  packageKey: string;

  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod", example: "month_1" })
  @IsIn(Object.values(BillingPeriod))
  period: BillingPeriod;

  @ApiProperty({ required: false, description: "Extra workspaces chosen with it. Left out: none.", minimum: 0, maximum: MAX_EXTRA_WORKSPACES, example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_EXTRA_WORKSPACES)
  workspaces?: number;

  @ApiProperty({ required: false, description: "Extra websites chosen with it. Left out: none.", minimum: 0, maximum: MAX_EXTRA_WORKSPACES, example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_EXTRA_WORKSPACES)
  websites?: number;

  @ApiProperty({ required: false, description: "Blocks of extra monthly credits chosen with it. Left out: none.", minimum: 0, maximum: MAX_CREDIT_BLOCKS, example: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CREDIT_BLOCKS)
  creditBlocks?: number;
}

/** How many of one kind of place were chosen, and what they cost together. */
export class QuotedSlotsDto {
  @ApiProperty({ example: 1 }) count: number;
  @ApiProperty({ example: 19_900 }) amount: number;
}

export class QuotedCreditsDto {
  @ApiProperty({ example: 2 }) blocks: number;
  @ApiProperty({ description: "The credits they add every month.", example: 1_000 }) credits: number;
  @ApiProperty({ example: 19_800 }) amount: number;
}

/** What a package and its extras cost for one period, with its parts apart. */
export class PackageQuoteDto {
  @ApiProperty({ format: "uuid" }) packageId: string;
  @ApiProperty({ example: "starter" }) packageKey: string;
  @ApiProperty({ type: PackageNameDto }) name: PackageNameDto;
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" }) period: BillingPeriod;
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ description: "The package's own price.", example: 34_900 }) planAmount: number;
  @ApiProperty({ type: QuotedSlotsDto }) workspaces: QuotedSlotsDto;
  @ApiProperty({ type: QuotedSlotsDto }) websites: QuotedSlotsDto;
  @ApiProperty({ type: QuotedCreditsDto }) aiCredits: QuotedCreditsDto;
  @ApiProperty({ example: 74_600 }) total: number;
  @ApiProperty({ type: BetterDealDto, nullable: true, description: "Null: no other package gives at least the same for less." }) betterDeal: BetterDealDto | null;
}

export class PublicPackageDto {
  @ApiProperty({ format: "uuid", description: "What subscribing names (subscriptions_start)." })
  id: string;

  @ApiProperty({ example: "starter" })
  key: string;

  @ApiProperty({ type: PackageNameDto })
  name: PackageNameDto;

  @ApiProperty({ type: PackageDescriptionDto })
  description: PackageDescriptionDto;

  @ApiProperty({ type: PublicLimitsDto })
  limits: PublicLimitsDto;

  @ApiProperty({ type: RolloverDto })
  rollover: RolloverDto;

  @ApiProperty({ description: "Websites the package pays for with no slot.", example: 0 })
  websitesCovered: number;

  @ApiProperty({ description: "Whether the package includes the marketing team: the AI team and social posting.", example: true })
  includesMarketing: boolean;

  @ApiProperty({ description: "Whether a store may open at the merchant's own domain.", example: false })
  includesOwnDomain: boolean;

  @ApiProperty({ description: "Free custom designs, given once with the account's first payment for a package that includes any. 0: none.", example: 0 })
  customDesigns: number;

  @ApiProperty({ enum: ["marketing", "website", "bundle", "none"], description: "What the package is, worked out from the marketing switch and the websites it covers. `none`: it sells nothing and cannot be published.", example: "marketing" })
  kind: "marketing" | "website" | "bundle" | "none";

  @ApiProperty({ type: [PublicPriceDto] })
  prices: PublicPriceDto[];

  @ApiProperty({ type: PublicExtrasDto })
  extras: PublicExtrasDto;

  @ApiProperty({ type: PackageCardDto })
  card: PackageCardDto;
}

export class PricingTextDto {
  @ApiProperty({ type: "object", additionalProperties: true, nullable: true, description: "PricingText (see SetPricingTextDto). Null: never saved; the landing shows no pricing section." })
  text: Record<string, unknown> | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  updatedAt: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Staff display name; null when never saved or the account is gone." })
  updatedBy: string | null;
}

/** The free start as the landing shows it (free-account.md): no plan, everything but going live. */
export class PublicFreeAccountDto {
  @ApiProperty({ description: "People: the owner alone.", example: 1 }) users: number;
  @ApiProperty({ description: "Workspaces in use.", example: 1 }) workspaces: number;
  @ApiProperty({ description: "AI credits given once, never expiring. 0: none.", example: 200 }) aiCredits: number;
  @ApiProperty({ description: "Storage every account has, in MB.", example: 100 }) storageMb: number;
}

export class PublicPackagesDto {
  @ApiProperty({ type: "object", additionalProperties: true, nullable: true, description: "The section's text (PricingText). Null: not set up; show no pricing section." })
  text: Record<string, unknown> | null;

  @ApiProperty({ type: [PublicPackageDto], description: "Active packages, in order, at their current version." })
  packages: PublicPackageDto[];

  @ApiProperty({ type: PublicFreeAccountDto, description: "What every account starts with for free, before choosing a plan." })
  free: PublicFreeAccountDto;

  @ApiProperty({ type: VatNoteTextDto, nullable: true, description: "What prices include; null: no note." })
  vatNote: VatNoteTextDto | null;

  @ApiProperty({ description: "A new subscription can be started now: payments are running (not disabled) and new subscriptions are open (flag customer_subscriptions). False: show the packages, offer no way to subscribe." })
  subscriptionsOpen: boolean;
}
