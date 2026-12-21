import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsDefined, IsInt, IsObject, IsOptional, Max, Min, ValidateNested } from "class-validator";
import { LimitValueDto } from "@/modules/core/entitlements/entitlements.module";

export const MAX_TRIAL_DAYS = 365;

export class TrialLimitsDto {
  @ApiProperty({ type: LimitValueDto, description: "Members plus pending invites." })
  @IsDefined()
  @ValidateNested()
  @Type(() => LimitValueDto)
  users: LimitValueDto;

  @ApiProperty({ type: LimitValueDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => LimitValueDto)
  workspaces: LimitValueDto;

  @ApiProperty({ type: LimitValueDto, description: "Monthly AI credits during the trial (add-ons-and-credits.md)." })
  @IsDefined()
  @ValidateNested()
  @Type(() => LimitValueDto)
  aiCredits: LimitValueDto;

  @ApiProperty({ type: LimitValueDto, description: "Storage for the account's files during the trial, in MB (files-and-storage.md)." })
  @IsDefined()
  @ValidateNested()
  @Type(() => LimitValueDto)
  storageMb: LimitValueDto;
}

export class SetTrialSettingDto {
  @ApiProperty({ description: "The revision read; 0 when never saved. Another save in between: `conflict`.", example: 3, minimum: 0 })
  @IsInt()
  @Min(0)
  revision: number;

  @ApiProperty({ description: "Off: accounts activated from now get no trial. Trials already started keep running." })
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ minimum: 1, maximum: MAX_TRIAL_DAYS, example: 14 })
  @IsInt()
  @Min(1)
  @Max(MAX_TRIAL_DAYS)
  days: number;

  @ApiProperty({ type: TrialLimitsDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => TrialLimitsDto)
  limits: TrialLimitsDto;

  @ApiProperty({
    type: "object",
    additionalProperties: true,
    description: "TrialCard: name, description, headline (may use `{days}`), features (up to 12), cta; each `{ en, ar }`. Every string filled when `showOnLanding`.",
  })
  @IsObject()
  card: Record<string, unknown>;

  @ApiProperty({ description: "Show the trial's card in the landing pricing section while the trial is on." })
  @IsBoolean()
  showOnLanding: boolean;

  @ApiPropertyOptional({ description: "Whether the trial includes the marketing team (the AI team and social posting). Left out: as it was, or yes on the first save.", example: true })
  @IsOptional()
  @IsBoolean()
  includesMarketing?: boolean;
}

export class TrialSettingDto {
  @ApiProperty() enabled: boolean;
  @ApiProperty({ example: 14 }) days: number;
  @ApiProperty({ type: TrialLimitsDto }) limits: TrialLimitsDto;
  @ApiProperty({ type: "object", additionalProperties: true, description: "TrialCard (see SetTrialSettingDto)." }) card: Record<string, unknown>;
  @ApiProperty() showOnLanding: boolean;
  @ApiProperty({ description: "Whether the trial includes the marketing team." }) includesMarketing: boolean;
  @ApiProperty({ example: 3 }) revision: number;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt: string;
  @ApiProperty({ type: String, nullable: true, description: "Staff display name; null when the account is gone." }) updatedBy: string | null;
}

/** The trial page: the setting, and the numbers staff watch. */
export class TrialSettingStateDto {
  @ApiProperty({ type: TrialSettingDto, nullable: true, description: "Null: never saved, so no account gets a trial." })
  setting: TrialSettingDto | null;

  @ApiProperty({ description: "The landing shows the trial's card now: on, shown, and the card complete." })
  onLanding: boolean;

  @ApiProperty({ description: "Trials counting now.", example: 12 })
  running: number;

  @ApiProperty({ description: "Trials that ended in the last 30 days without a subscription.", example: 3 })
  endedWithoutPlan: number;

  @ApiProperty({ type: [String], description: "The last 30 days, oldest first (YYYY-MM-DD)." })
  days: string[];

  @ApiProperty({ type: "object", additionalProperties: { type: "array", items: { type: "number" } }, description: "Per day: limit_refused_users, limit_refused_workspaces, plan_required_refused." })
  refusals: Record<string, number[]>;
}

export class PublicTrialDto {
  @ApiProperty({ example: 14 }) days: number;
  @ApiProperty({ type: "object", additionalProperties: true, description: "{ users, workspaces, aiCredits, storageMb }, each `{ unlimited: true }` or `{ unlimited: false, max }`." }) limits: Record<string, unknown>;
  @ApiProperty({ type: "object", additionalProperties: true, description: "TrialCard." }) card: Record<string, unknown>;
}
