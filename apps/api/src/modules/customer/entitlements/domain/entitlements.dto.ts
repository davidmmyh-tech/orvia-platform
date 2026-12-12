import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsDateString, IsInt, IsString, Length, Max, Min, ValidateIf, ValidateNested } from "class-validator";
import { LimitFeature } from "../../../../generated/prisma/enums";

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

  @ApiProperty({ type: Number, nullable: true, description: "In use now: members plus invites still waiting, or workspaces. Null for AI credits until they are counted (billing part D).", example: 2 })
  used: number | null;

  @ApiProperty({ description: "Staff set this limit for the account; it replaces the plan's." })
  overridden: boolean;
}

/** What an account may add, and what it uses (trial-and-limits.md). */
export class UsageDto {
  @ApiProperty({ enum: ["subscription", "trial", "none"], enumName: "PlanSource", description: "Where the limits come from: a paying subscription, a running trial, or nothing (adding is refused).", example: "trial" })
  plan: "subscription" | "trial" | "none";

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "While the trial counts: when it ends." })
  trialEndsAt: Date | null;

  @ApiProperty({ description: "Limits are enforced (flag plan_limits). Off: shown, but nothing is refused." })
  enforced: boolean;

  @ApiProperty({ type: [UsageRowDto] })
  features: UsageRowDto[];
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

/** One account's trial, usage and overrides, on its admin page. */
export class AccountLimitsDto {
  @ApiProperty({ type: AccountTrialDto, nullable: true, description: "Null: the account never had a trial." })
  trial: AccountTrialDto | null;

  @ApiProperty({ type: UsageDto })
  usage: UsageDto;

  @ApiProperty({ type: [LimitOverrideDto] })
  overrides: LimitOverrideDto[];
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
