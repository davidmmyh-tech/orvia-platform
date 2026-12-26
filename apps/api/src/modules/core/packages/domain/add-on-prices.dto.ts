import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsDefined, IsInt, IsOptional, Max, Min, ValidateIf, ValidateNested } from "class-validator";
import { BillingPeriod, Currency } from "@/generated/prisma/enums";
import { BOUGHT_ADD_ON_FEATURES, type BoughtAddOnFeature } from "@/modules/core/entitlements/entitlements.module";
import { MAX_ADD_ON_PRICE, MAX_PACK_SIZE } from "@/modules/core/billing/billing.module";
import { PackageNameDto } from "./package.dto";

/** Each add-on's unit price. */
export class AddOnPriceListDto {
  @ApiProperty({ type: Number, nullable: true, description: "One extra person. EGP piastres; null: not sold.", example: 9900, minimum: 1, maximum: MAX_ADD_ON_PRICE })
  @ValidateIf((dto: AddOnPriceListDto) => dto.users !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_ADD_ON_PRICE)
  users: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "One pack of AI credits (its size: `creditPackSize`). EGP piastres; null: not sold.", example: 4900, minimum: 1, maximum: MAX_ADD_ON_PRICE })
  @ValidateIf((dto: AddOnPriceListDto) => dto.aiCredits !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_ADD_ON_PRICE)
  aiCredits: number | null;
}

/** The price of one month of each renewing line (renewing-lines.md). A period costs it times its months. */
export class LinePriceListDto {
  @ApiProperty({ type: Number, nullable: true, description: "One extra workspace, for one month. EGP piastres; null: not sold.", example: 19900, minimum: 1, maximum: MAX_ADD_ON_PRICE })
  @ValidateIf((dto: LinePriceListDto) => dto.workspaces !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_ADD_ON_PRICE)
  workspaces: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "One workspace's website, for one month. EGP piastres; null: not sold.", example: 14900, minimum: 1, maximum: MAX_ADD_ON_PRICE })
  @ValidateIf((dto: LinePriceListDto) => dto.websites !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_ADD_ON_PRICE)
  websites: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "One block of extra AI credits every month (its size: `creditBlockSize`), for one month. EGP piastres; null: not sold.", example: 9900, minimum: 1, maximum: MAX_ADD_ON_PRICE })
  @ValidateIf((dto: LinePriceListDto) => dto.aiCredits !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_ADD_ON_PRICE)
  aiCredits: number | null;
}

export class SetAddOnPricesDto {
  @ApiProperty({ description: "The revision read; 0 when never saved. Another save in between: `conflict`.", example: 2, minimum: 0 })
  @IsInt()
  @Min(0)
  revision: number;

  @ApiProperty({ type: AddOnPriceListDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => AddOnPriceListDto)
  prices: AddOnPriceListDto;

  @ApiProperty({ type: Number, nullable: true, description: "Credits in one pack. Required when a pack has a price.", example: 500, minimum: 1, maximum: MAX_PACK_SIZE })
  @ValidateIf((dto: SetAddOnPricesDto) => dto.creditPackSize !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_PACK_SIZE)
  creditPackSize: number | null;

  @ApiProperty({ type: LinePriceListDto, required: false, description: "The renewing lines' monthly prices. Left out: they stay as they are." })
  @IsOptional()
  @ValidateNested()
  @Type(() => LinePriceListDto)
  linePrices?: LinePriceListDto;

  @ApiProperty({ type: Number, nullable: true, required: false, description: "Extra AI credits a month in one block, the same for every package. Saved with `linePrices`, and required when a block has a price.", example: 500, minimum: 1, maximum: MAX_PACK_SIZE })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PACK_SIZE)
  creditBlockSize?: number | null;
}

export class AddOnPriceSettingDto {
  @ApiProperty({ type: AddOnPriceListDto }) prices: AddOnPriceListDto;
  @ApiProperty({ type: LinePriceListDto, description: "The renewing lines' monthly prices; each null until set." }) linePrices: LinePriceListDto;
  @ApiProperty({ type: Number, nullable: true, example: 500 }) creditPackSize: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "Extra AI credits a month in one block.", example: 500 }) creditBlockSize: number | null;
  @ApiProperty({ example: 2 }) revision: number;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt: string;
  @ApiProperty({ type: String, nullable: true, description: "Staff display name; null when the account is gone." }) updatedBy: string | null;
}

/** Add-ons bought in the last 30 days, for one feature. */
export class AddOnSalesDto {
  @ApiProperty({ enum: BOUGHT_ADD_ON_FEATURES, enumName: "BoughtAddOnFeature" }) feature: BoughtAddOnFeature;
  @ApiProperty({ description: "Purchases confirmed.", example: 4 }) purchases: number;
  @ApiProperty({ description: "People, workspaces or packs in them.", example: 7 }) quantity: number;
}

export class CurrencyTotalDto {
  @ApiProperty({ enum: Currency, enumName: "Currency" }) currency: Currency;
  @ApiProperty({ description: "Smallest unit. Never summed across currencies.", example: 69_300 }) amount: number;
}

export class LineSlotNumbersDto {
  @ApiProperty({ description: "Slots paid for now, across all accounts.", example: 12 })
  paid: number;

  @ApiProperty({ description: "Of those, the ones the owner set to stop at the next renewal.", example: 1 })
  stopping: number;
}

/** The renewing lines' numbers to watch (renewing-lines.md, Admin controls). */
export class LineNumbersDto {
  @ApiProperty({ type: LineSlotNumbersDto })
  workspaces: LineSlotNumbersDto;

  @ApiProperty({ type: LineSlotNumbersDto })
  websites: LineSlotNumbersDto;

  @ApiProperty({ type: LineSlotNumbersDto, description: "Blocks of extra monthly credits." })
  aiCredits: LineSlotNumbersDto;

  @ApiProperty({ description: "Workspaces locked now: beyond what their account's plan and paid slots cover.", example: 3 })
  lockedWorkspaces: number;
}

/** A package that, with credit blocks, reaches the next package's credits for less than it costs. */
export class UndercutDto {
  @ApiProperty({ type: PackageNameDto, description: "The smaller package." }) package: PackageNameDto;
  @ApiProperty({ type: PackageNameDto, description: "The next one up by monthly credits." }) next: PackageNameDto;
  @ApiProperty({ enum: BillingPeriod, enumName: "BillingPeriod" }) period: BillingPeriod;
  @ApiProperty({ description: "The fewest blocks that reach the next package's credits.", example: 2 }) blocks: number;
  @ApiProperty({ description: "The smaller package and those blocks, for the period.", example: 54_700 }) amount: number;
  @ApiProperty({ description: "The next package, for the period.", example: 69_900 }) nextAmount: number;
}

/** The add-on prices page (add-ons-and-credits.md, Admin controls). */
export class AddOnPricesStateDto {
  @ApiProperty({ type: AddOnPriceSettingDto, nullable: true, description: "Null: never saved, so nothing can be bought." })
  setting: AddOnPriceSettingDto | null;

  @ApiProperty({ type: [AddOnSalesDto], description: "The last 30 days, per feature." })
  sales: AddOnSalesDto[];

  @ApiProperty({ type: [CurrencyTotalDto], description: "Add-on payments confirmed in the last 30 days, per currency." })
  totals: CurrencyTotalDto[];

  @ApiProperty({ type: [String], description: "The last 30 days, oldest first (YYYY-MM-DD)." })
  days: string[];

  @ApiProperty({ type: "object", additionalProperties: { type: "array", items: { type: "number" } }, description: "Per day: credits_spent, credits_refused." })
  credits: Record<string, number[]>;

  @ApiProperty({ description: "Accounts with a plan and no AI credits left in either balance.", example: 2 })
  accountsAtZero: number;

  @ApiProperty({ type: LineNumbersDto })
  lines: LineNumbersDto;

  @ApiProperty({ type: [UndercutDto], description: "Warnings on the saved prices, never a refusal: packages on sale that are cheaper with credit blocks than the next package up. Empty: none." })
  undercuts: UndercutDto[];
}
