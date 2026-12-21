import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsDateString, IsDefined, IsIn, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min, ValidateIf, ValidateNested } from "class-validator";
import { CreditEntryKind, LimitFeature } from "@/generated/prisma/enums";
import { BOUGHT_ADD_ON_FEATURES, type BoughtAddOnFeature, GIFT_FEATURES, PLAN_SOURCES, type PlanSource } from "./limit-rules";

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

  @ApiProperty({ type: LimitValueDto, description: "With no plan: people and workspaces as the last plan stated them, 0 monthly credits, and the base storage with what was given." })
  limit: LimitValueDto;

  @ApiProperty({ type: Number, nullable: true, description: "In use now: members plus invites still waiting, workspaces, or whole MB of storage (rounded up; `storage` has the bytes). Null for AI credits: see `credits`.", example: 2 })
  used: number | null;

  @ApiProperty({ description: "Staff set this limit for the account; it replaces the plan's." })
  overridden: boolean;

  @ApiProperty({ description: "What was paid for on top of the plan, included in `limit`: people bought as add-ons, or paid workspace slots (renewing lines). Credit packs are in `credits`.", example: 0 })
  addOns: number;

  @ApiProperty({ description: "People, workspaces or MB of storage given by Orvistra, included in `limit`. Given credits are in `credits.packs`.", example: 0 })
  gifts: number;
}

/** A gift as the account's people see it: what was given, and staff's words if any. Never the reason. */
export class GiftDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: LimitFeature, enumName: "LimitFeature" }) feature: LimitFeature;
  @ApiProperty({ description: "Credits, MB of storage, people or workspaces.", example: 500 }) quantity: number;
  @ApiProperty({ type: String, nullable: true, description: "Staff's words to the customer, as written." }) message: string | null;
  @ApiProperty({ type: String, format: "date-time" }) givenAt: Date;
}

/** The account's two AI credit balances (add-ons-and-credits.md, AI credits). */
export class CreditsDto {
  @ApiProperty({ description: "Monthly credits are unlimited: nothing is counted against them." })
  unlimited: boolean;

  @ApiProperty({ type: Number, nullable: true, description: "This month's allowance; null when unlimited.", example: 500 })
  allowance: number | null;

  @ApiProperty({ description: "Left this month, rollover included.", example: 320 })
  monthly: number;

  @ApiProperty({ description: "Left of the credits that never expire: packs bought, and credits given by Orvistra. Spent after the monthly balance.", example: 1000 })
  packs: number;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When the monthly balance resets; null while there is no plan." })
  nextResetAt: Date | null;

}

/** The account's file storage, in bytes (files-and-storage.md, Storage limit). */
export class StorageUsageDto {
  @ApiProperty({ description: "Bytes its workspaces' files take, variants and uploads in progress included.", example: 52_428_800 })
  usedBytes: number;

  @ApiProperty({ type: Number, nullable: true, description: "The storage limit in bytes; with no plan, the base storage and what was given. Null: unlimited.", example: 1_073_741_824 })
  limitBytes: number | null;

  @ApiProperty({ description: "Storage is unlimited: nothing is refused for space." })
  unlimited: boolean;

  @ApiProperty({ description: "Bytes every account has, with or without a plan, included in `limitBytes`.", example: 104_857_600 })
  baseBytes: number;
}

/** What an account may add, and what it uses (trial-and-limits.md). */
export class UsageDto {
  @ApiProperty({ enum: PLAN_SOURCES, enumName: "PlanSource", description: "Where the limits come from: a paying subscription, a running trial, or nothing (people and workspaces keep the last plan's limits; monthly credits and the plan's storage are gone).", example: "trial" })
  plan: PlanSource;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "While the trial counts: when it ends." })
  trialEndsAt: Date | null;

  @ApiProperty({ description: "Whether the plan includes the marketing team (the AI team and social posting). The app shows a notice on those pages when it does not.", example: true })
  includesMarketing: boolean;

  @ApiProperty({ type: [UsageRowDto] })
  features: UsageRowDto[];

  @ApiProperty({ type: CreditsDto })
  credits: CreditsDto;

  @ApiProperty({ type: StorageUsageDto })
  storage: StorageUsageDto;

  @ApiProperty({ type: [GiftDto], description: "What Orvistra gave this account on top of its plan (gifts.md), newest first, the 50 newest. Ones taken back are left out." })
  gifts: GiftDto[];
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
  @ApiProperty({ enum: BOUGHT_ADD_ON_FEATURES, enumName: "BoughtAddOnFeature", description: "workspaces: bought before extra workspaces became renewing lines; kept as history, it no longer counts." }) feature: BoughtAddOnFeature;
  @ApiProperty({ description: "How many: people, workspaces or packs.", example: 2 }) quantity: number;
  @ApiProperty({ type: Number, nullable: true, description: "Credit packs: the credits bought." }) credits: number | null;
  @ApiProperty({ format: "uuid" }) paymentId: string;
  @ApiProperty({ type: String, format: "date-time" }) boughtAt: Date;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "A refund of its payment removed it." }) removedAt: Date | null;
}

export class GiftNoticesDto {
  @ApiProperty({ type: [GiftDto], description: "Oldest first." })
  gifts: GiftDto[];
}

/** A gift as staff see it (gifts.md). */
export class AccountGiftDto extends GiftDto {
  @ApiProperty({ description: "Staff's reason. Never shown to the customer." }) reason: string;
  @ApiProperty({ type: String, nullable: true, description: "Who gave it; null if their staff account is gone." }) givenByName: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Taken back: it no longer counts." }) revokedAt: Date | null;
  @ApiProperty({ type: String, nullable: true }) revokedByName: string | null;
  @ApiProperty({ type: String, nullable: true }) revokeReason: string | null;
  @ApiProperty({ type: Number, nullable: true, description: "Credits taken back: how many really left the balance; the rest were already used." }) takenBack: number | null;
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

  @ApiProperty({ type: [AccountGiftDto], description: "Newest first, ones taken back included." })
  gifts: AccountGiftDto[];
}

export class GiveGiftDto {
  @ApiProperty({ enum: LimitFeature, enumName: "LimitFeature", description: "What is given: `aiCredits` (credits that never expire), `storageMb`, `users` or `workspaces` (added to the plan's limit)." })
  @IsIn([...GIFT_FEATURES])
  feature: LimitFeature;

  @ApiProperty({ description: "How much: credits, MB, people or workspaces.", minimum: 1, maximum: MAX_LIMIT, example: 500 })
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  quantity: number;

  @ApiProperty({ description: "Why, for the audit record. Never shown to the customer.", minLength: 3, maxLength: 500 })
  @IsString()
  @Length(3, 500)
  reason: string;

  @ApiProperty({ type: String, required: false, nullable: true, maxLength: 500, description: "Words to the customer, shown and emailed as written. Left out or empty: none." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string | null;
}

export class RevokeGiftDto {
  @ApiProperty({ description: "Why, for the audit record.", minLength: 3, maxLength: 500 })
  @IsString()
  @Length(3, 500)
  reason: string;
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
  @IsDefined()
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
