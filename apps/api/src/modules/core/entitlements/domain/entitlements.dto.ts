import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsDateString, IsInt, IsString, Length, Max, Min, ValidateIf, ValidateNested } from "class-validator";
import { CreditEntryKind, LimitFeature } from "@/generated/prisma/enums";
import { ADD_ON_FEATURES, type AddOnFeature, PLAN_SOURCES, type PlanSource } from "./limit-rules";

/** The largest number a limit can hold, as on packages. */
export const MAX_LIMIT = 1_000_000;

export class LimitValueDto {
  @ApiProperty({ description: "Unlimited is a flag, never a number. True: `max` is ignored.", example: false })
  @IsBoolean()
  unlimited: boolean;

  @ApiProperty({ type: Number, nullable: true, description: "The maximum when not unlimited. Null when unlimited.", example: 3, minimum: 0, maximum: MAX_LIMIT })
  @ValidateIf((dto: LimitValueDto) => !dto.unlimited)
  @IsInt()
  @Min(0)
  @Max(MAX_LIMIT)
  max: number | null;
}

export class UsageRowDto {
  @ApiProperty({ enum: LimitFeature, enumName: "LimitFeature", example: "workspaces" })
  feature: LimitFeature;

  @ApiProperty({ type: LimitValueDto, nullable: true, description: "Null when the account has no plan." })
  limit: LimitValueDto | null;

  @ApiProperty({ type: Number, nullable: true, description: "In use now: members plus invites still waiting, workspaces, or whole MB of storage (rounded up; `storage` has the bytes). Null for AI credits: see `credits`.", example: 2 })
  used: number | null;

  @ApiProperty({ description: "Staff set this limit for the account; it replaces the plan's." })
  overridden: boolean;

  @ApiProperty({ description: "People or workspaces bought as add-ons, included in `limit`. Credit packs are in `credits`.", example: 0 })
  addOns: number;
}

/** The account's two AI credit balances (add-ons-and-credits.md, AI credits). */
export class CreditsDto {
  @ApiProperty({ description: "Monthly credits are unlimited: nothing is counted against them." })
  unlimited: boolean;

  @ApiProperty({ type: Number, nullable: true, description: "This month's allowance; null when unlimited.", example: 500 })
  allowance: number | null;

  @ApiProperty({ description: "Left this month, rollover included.", example: 320 })
  monthly: number;

  @ApiProperty({ description: "Left in packs bought, which never expire. Spent after the monthly balance.", example: 1000 })
  packs: number;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When the monthly balance resets; null while there is no plan." })
  nextResetAt: Date | null;

}

/** The account's file storage, in bytes (files-and-storage.md, Storage limit). */
export class StorageUsageDto {
  @ApiProperty({ description: "Bytes its workspaces' files take, variants and uploads in progress included.", example: 52_428_800 })
  usedBytes: number;

  @ApiProperty({ type: Number, nullable: true, description: "The plan's storage in bytes. Null: unlimited, or no plan (see `unlimited`).", example: 1_073_741_824 })
  limitBytes: number | null;

  @ApiProperty({ description: "Storage is unlimited: nothing is refused for space." })
  unlimited: boolean;
}

/** What an account may add, and what it uses (trial-and-limits.md). */
export class UsageDto {
  @ApiProperty({ enum: PLAN_SOURCES, enumName: "PlanSource", description: "Where the limits come from: a paying subscription, a running trial, or nothing (adding is refused).", example: "trial" })
  plan: PlanSource;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "While the trial counts: when it ends." })
  trialEndsAt: Date | null;

  @ApiProperty({ type: [UsageRowDto] })
  features: UsageRowDto[];

  @ApiProperty({ type: CreditsDto })
  credits: CreditsDto;

  @ApiProperty({ type: StorageUsageDto })
  storage: StorageUsageDto;
}

/** One change to an account's credits, with the balances after it. */
export class CreditEntryDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ type: String, format: "date-time" }) at: Date;
  @ApiProperty({ enum: CreditEntryKind, enumName: "CreditEntryKind" }) kind: CreditEntryKind;
  @ApiProperty({ example: -1 }) monthlyDelta: number;
  @ApiProperty({ example: 0 }) packsDelta: number;
  @ApiProperty({ example: 319 }) monthlyAfter: number;
  @ApiProperty({ example: 1000 }) packsAfter: number;
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "Packs bought or removed: their payment." }) paymentId: string | null;
  @ApiProperty({ type: Object, nullable: true, description: "Resets: { allowance, carried }; spending: what used it." }) detail: Record<string, unknown> | null;
}

export class CreditLedgerDto {
  @ApiProperty({ type: [CreditEntryDto], description: "Newest first." }) items: CreditEntryDto[];
  @ApiProperty({ type: String, nullable: true, description: "Pass as `before` for older entries; null at the start." }) nextCursor: string | null;
}

/** The account's trial as staff see it. */
export class AccountTrialDto {
  @ApiProperty({ type: String, format: "date-time" }) startsAt: Date;
  @ApiProperty({ type: String, format: "date-time" }) endsAt: Date;
  @ApiProperty({ description: "The length copied from the setting at activation.", example: 14 }) days: number;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "The first subscription payment ended the trial early." }) replacedAt: Date | null;
}

export class LimitOverrideDto {
  @ApiProperty({ enum: LimitFeature, enumName: "LimitFeature" }) feature: LimitFeature;
  @ApiProperty({ type: LimitValueDto }) limit: LimitValueDto;
  @ApiProperty({ description: "Staff's reason. Never shown to the customer." }) reason: string;
  @ApiProperty({ type: String, format: "date-time" }) setAt: Date;
  @ApiProperty({ type: String, nullable: true, description: "Who set it; null if their staff account is gone." }) setByName: string | null;
}

/** An add-on an account bought (add-ons-and-credits.md). */
export class AccountAddOnDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: ADD_ON_FEATURES, enumName: "AddOnFeature" }) feature: AddOnFeature;
  @ApiProperty({ description: "How many: people, workspaces or packs.", example: 2 }) quantity: number;
  @ApiProperty({ type: Number, nullable: true, description: "Credit packs: the credits bought." }) credits: number | null;
  @ApiProperty({ format: "uuid" }) paymentId: string;
  @ApiProperty({ type: String, format: "date-time" }) boughtAt: Date;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "A refund of its payment removed it." }) removedAt: Date | null;
}

/** One account's trial, usage and overrides, on its admin page. */
export class AccountLimitsDto {
  @ApiProperty({ type: AccountTrialDto, nullable: true, description: "Null: the account never had a trial." })
  trial: AccountTrialDto | null;

  @ApiProperty({ type: UsageDto })
  usage: UsageDto;

  @ApiProperty({ type: [LimitOverrideDto] })
  overrides: LimitOverrideDto[];

  @ApiProperty({ type: [AccountAddOnDto], description: "Newest first, removed ones included." })
  addOns: AccountAddOnDto[];
}

export class SetTrialEndDto {
  @ApiProperty({ type: String, format: "date-time", description: "After the trial's start. Earlier than now ends it at once." })
  @IsDateString({ strict: true })
  endsAt: string;

  @ApiProperty({ description: "Why, for the audit record.", minLength: 3, maxLength: 500 })
  @IsString()
  @Length(3, 500)
  reason: string;
}

export class SetLimitOverrideDto {
  @ApiProperty({ type: LimitValueDto })
  @ValidateNested()
  @Type(() => LimitValueDto)
  limit: LimitValueDto;

  @ApiProperty({ description: "Why, for the audit record.", minLength: 3, maxLength: 500 })
  @IsString()
  @Length(3, 500)
  reason: string;
}

export class ClearLimitOverrideDto {
  @ApiProperty({ description: "Why, for the audit record.", minLength: 3, maxLength: 500 })
  @IsString()
  @Length(3, 500)
  reason: string;
}
