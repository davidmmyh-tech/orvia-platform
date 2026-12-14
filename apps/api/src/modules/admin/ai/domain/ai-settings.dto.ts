import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Max, Min, ValidateIf } from "class-validator";

/** A million US dollars, in micro-USD: the most any price may be. */
const MAX_MICRO_USD = 1_000_000_000_000;

export class AiSettingDto {
  @ApiProperty({ type: Number, nullable: true, description: "Cost of a million tokens sent to the model, in millionths of a US dollar.", example: 500_000 })
  inputMicroUsdPerMTok: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "Cost of a million tokens the model writes, in millionths of a US dollar.", example: 1_500_000 })
  outputMicroUsdPerMTok: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The cost one credit covers, in millionths of a US dollar.", example: 1_000 })
  creditMicroUsd: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "The most AI may cost Orvia in one UTC day, all accounts together, in millionths of a US dollar. Null: AI actions are refused.", example: 20_000_000 })
  dailyCapMicroUsd: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "Staff are alerted when the provider's balance is below this, in millionths of a US dollar. Null: only an empty balance alerts.", example: 10_000_000 })
  balanceAlertMicroUsd: number | null;

  @ApiProperty({ example: 2 })
  revision: number;

  @ApiProperty({ type: String, format: "date-time" })
  updatedAt: string;

  @ApiProperty({ type: String, nullable: true, example: "Test Admin" })
  updatedBy: string | null;
}

export class AiProviderDto {
  @ApiProperty({ type: String, nullable: true, description: "The text model provider in use (`AI_TEXT_PROVIDER`); null when disabled.", example: "ollama" })
  name: string | null;

  @ApiProperty({ type: String, nullable: true, example: "qwen3:4b" })
  model: string | null;
}

export class AiProviderUsageDto {
  @ApiProperty({ example: "ollama" })
  provider: string;

  @ApiProperty({ description: "Replies written in full.", example: 120 })
  complete: number;

  @ApiProperty({ description: "Replies stopped while written.", example: 4 })
  stopped: number;

  @ApiProperty({ description: "Replies that failed (charged nothing).", example: 1 })
  failed: number;

  @ApiProperty({ description: "Credits used.", example: 380 })
  credits: number;

  @ApiProperty({ description: "Cost, in millionths of a US dollar.", example: 380_000 })
  costMicroUsd: number;
}

export const AI_GATE_CLOSED = ["cap_unset", "cap_reached", "balance_empty"] as const;

export class AiTodayDto {
  @ApiProperty({ type: String, format: "date", description: "The UTC day counted.", example: "2026-12-13" })
  day: string;

  @ApiProperty({ description: "What AI cost today so far, all accounts together, in millionths of a US dollar.", example: 1_250_000 })
  spentMicroUsd: number;

  @ApiProperty({ type: Number, nullable: true, description: "The daily cap, in millionths of a US dollar. Null until set.", example: 20_000_000 })
  capMicroUsd: number | null;

  @ApiProperty({ enum: AI_GATE_CLOSED, enumName: "AiGateClosed", nullable: true, description: "Why new AI actions are refused now (`ai_unavailable`); null when they are not, as far as the cap and the balance go." })
  closed: (typeof AI_GATE_CLOSED)[number] | null;
}

export class AiAccountBalanceDto {
  @ApiProperty({ description: "Whose balance is watched (`AI_ACCOUNT_PROVIDER`).", example: "runware" })
  provider: string;

  @ApiProperty({ type: Number, nullable: true, description: "The balance last read, in millionths of a US dollar. Null until the first reading.", example: 48_500_000 })
  balanceMicroUsd: number | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When it was last read: hourly by the worker, or on request." })
  checkedAt: string | null;
}

export class AiSettingsStateDto {
  @ApiProperty({ type: AiSettingDto, nullable: true, description: "Null until first saved. Until every price is set, AI actions are refused (`ai_unavailable`)." })
  setting: AiSettingDto | null;

  @ApiProperty({ type: AiProviderDto })
  provider: AiProviderDto;

  @ApiProperty({ type: [AiProviderUsageDto], description: "Chat replies in the last 30 days, by provider." })
  usage: AiProviderUsageDto[];

  @ApiProperty({ type: AiTodayDto, description: "Today's cost against the daily cap." })
  today: AiTodayDto;

  @ApiProperty({ type: AiAccountBalanceDto, nullable: true, description: "The AI provider's prepaid balance. Null when none is watched (`AI_ACCOUNT_PROVIDER=disabled`)." })
  balance: AiAccountBalanceDto | null;
}

const price = (description: string, example: number) =>
  ApiProperty({ type: Number, nullable: true, minimum: 0, maximum: MAX_MICRO_USD, description: `${description} In millionths of a US dollar; null leaves it unset.`, example });

export class SetAiSettingsDto {
  @ApiProperty({ description: "The revision read; 0 when never saved. Another save in between: `conflict`.", example: 1, minimum: 0 })
  @IsInt()
  @Min(0)
  revision: number;

  @price("Cost of a million tokens sent to the model.", 500_000)
  @ValidateIf((dto: SetAiSettingsDto) => dto.inputMicroUsdPerMTok !== null)
  @IsInt()
  @Min(0)
  @Max(MAX_MICRO_USD)
  inputMicroUsdPerMTok: number | null;

  @price("Cost of a million tokens the model writes.", 1_500_000)
  @ValidateIf((dto: SetAiSettingsDto) => dto.outputMicroUsdPerMTok !== null)
  @IsInt()
  @Min(0)
  @Max(MAX_MICRO_USD)
  outputMicroUsdPerMTok: number | null;

  @price("The cost one credit covers; at least 1.", 1_000)
  @ValidateIf((dto: SetAiSettingsDto) => dto.creditMicroUsd !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_MICRO_USD)
  creditMicroUsd: number | null;

  @price("The most AI may cost Orvia in one UTC day, all accounts together; at least 1. Unset: AI actions are refused.", 20_000_000)
  @ValidateIf((dto: SetAiSettingsDto) => dto.dailyCapMicroUsd !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_MICRO_USD)
  dailyCapMicroUsd: number | null;

  @price("Staff are alerted when the provider's balance is below this.", 10_000_000)
  @ValidateIf((dto: SetAiSettingsDto) => dto.balanceAlertMicroUsd !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_MICRO_USD)
  balanceAlertMicroUsd: number | null;
}

export class AiBalanceCheckDto {
  @ApiProperty({ enum: ["read", "failed", "skipped"], enumName: "AiBalanceCheckStatus", description: "`skipped`: no provider balance is watched." })
  status: "read" | "failed" | "skipped";

  @ApiProperty({ type: String, nullable: true, description: "`failed`: a stable code, never the provider's message.", example: null })
  errorCode: string | null;

  @ApiProperty({ type: AiSettingsStateDto })
  state: AiSettingsStateDto;
}
