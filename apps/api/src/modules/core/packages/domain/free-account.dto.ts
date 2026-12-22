import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Max, Min } from "class-validator";

/** The most free AI credits staff can set: a typo should not give away a fortune. */
export const MAX_FREE_AI_CREDITS = 1_000_000;

export class SetFreeAccountSettingDto {
  @ApiProperty({ description: "The revision read; 0 when never saved. Another save in between: `conflict`.", example: 3, minimum: 0 })
  @IsInt()
  @Min(0)
  revision: number;

  @ApiProperty({ description: "AI credits a new account gets once, when it is activated. 0: none. Accounts already activated keep what they got.", minimum: 0, maximum: MAX_FREE_AI_CREDITS, example: 200 })
  @IsInt()
  @Min(0)
  @Max(MAX_FREE_AI_CREDITS)
  aiCredits: number;
}

export class FreeAccountSettingDto {
  @ApiProperty({ example: 200 }) aiCredits: number;
  @ApiProperty({ example: 3 }) revision: number;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt: string;
  @ApiProperty({ type: String, nullable: true, description: "Staff display name; null when the account is gone." }) updatedBy: string | null;
}

/** The free account page: the setting, and the numbers staff watch. */
export class FreeAccountStateDto {
  @ApiProperty({ type: FreeAccountSettingDto, nullable: true, description: "Null: never saved, so new accounts get no free credits." })
  setting: FreeAccountSettingDto | null;

  @ApiProperty({ description: "MB every account has, plan or not: the storage setting's base storage (files-and-storage.md), shown here, changed there.", example: 100 })
  baseStorageMb: number;

  @ApiProperty({ description: "Activated accounts with no paying subscription now.", example: 40 })
  freeAccounts: number;

  @ApiProperty({ description: "Accounts given free credits in the last 30 days.", example: 12 })
  givenLast30Days: number;

  @ApiProperty({ type: [String], description: "The last 30 days, oldest first (YYYY-MM-DD)." })
  days: string[];

  @ApiProperty({ type: "object", additionalProperties: { type: "array", items: { type: "number" } }, description: "Per day: limit_refused_users, limit_refused_workspaces, plan_required_refused." })
  refusals: Record<string, number[]>;
}
