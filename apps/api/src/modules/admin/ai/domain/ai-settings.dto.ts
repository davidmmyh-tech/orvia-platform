import { ApiProperty } from "@nestjs/swagger";
import { IsInt, IsString, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";

/** A million US dollars, in micro-USD: the most any price may be. */
const MAX_MICRO_USD = 1_000_000_000_000;

export class AiSettingDto {
  @ApiProperty({ type: String, nullable: true, description: "The text model that answers, in the provider's naming. Null: the provider's default.", example: "anthropic:claude@haiku-4.5" })
  textModel: string | null;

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
  @ApiProperty({ type: String, nullable: true, description: "The text model provider in use (`AI_TEXT_PROVIDER`); null when disabled.", example: "simulated" })
  name: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The model that answers now: the one staff chose, else the default.", example: "anthropic:claude@haiku-4.5" })
  model: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The provider's default model, used while none is chosen.", example: "anthropic:claude@haiku-4.5" })
  defaultModel: string | null;
}

export class AiModelRatesDto {
  @ApiProperty({ example: "anthropic:claude@haiku-4.5" })
  model: string;

  @ApiProperty({ description: "A million tokens sent to the model, in millionths of a US dollar.", example: 1_000_000 })
  inputMicroUsdPerMTok: number;

  @ApiProperty({ description: "A million tokens the model writes.", example: 5_000_000 })
  outputMicroUsdPerMTok: number;

  @ApiProperty({ type: Number, nullable: true, description: "A million input tokens read from the provider's cache. Null: the model lists no such price.", example: 100_000 })
  cachedInputMicroUsdPerMTok: number | null;

  @ApiProperty({ type: Number, nullable: true, description: "A million input tokens written into the provider's cache. Null: the model lists no such price.", example: 1_250_000 })
  cacheWriteMicroUsdPerMTok: number | null;

  @ApiProperty({ description: "The model can keep the system turn in the provider's cache." })
  cache: boolean;

  @ApiProperty({ type: String, format: "date-time", description: "When the prices were last read from the provider." })
  fetchedAt: string;

  @ApiProperty({ type: String, format: "date-time", description: "When a price last differed from the reading before." })
  changedAt: string;
}

export class AiModelUsageDto {
  @ApiProperty({ example: "anthropic:claude@haiku-4.5" })
  model: string;

  @ApiProperty({ description: "Calls that were charged.", example: 120 })
  calls: number;

  @ApiProperty({ description: "Input tokens, cached ones included.", example: 96_000 })
  inputTokens: number;

  @ApiProperty({ description: "Input tokens the provider read from its cache.", example: 60_000 })
  cachedTokens: number;

  @ApiProperty({ description: "Output tokens.", example: 30_000 })
  outputTokens: number;

  @ApiProperty({ description: "Cost, in millionths of a US dollar.", example: 380_000 })
  costMicroUsd: number;

  @ApiProperty({ description: "Calls whose cost is an estimate: replies stopped before the provider counted them.", example: 4 })
  estimated: number;
}

export class AiProviderUsageDto {
  @ApiProperty({ example: "simulated" })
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
  @ApiProperty({ description: "Whose balance is watched (`AI_ACCOUNT_PROVIDER`).", example: "simulated" })
  provider: string;

  @ApiProperty({ type: Number, nullable: true, description: "The balance last read, in millionths of a US dollar. Null until the first reading.", example: 48_500_000 })
  balanceMicroUsd: number | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When it was last read: hourly by the worker, or on request." })
  checkedAt: string | null;
}

export class AiSettingsStateDto {
  @ApiProperty({ type: AiSettingDto, nullable: true, description: "Null until first saved. Until what a credit covers and the daily cap are set, AI actions are refused (`ai_unavailable`)." })
  setting: AiSettingDto | null;

  @ApiProperty({ type: AiProviderDto })
  provider: AiProviderDto;

  @ApiProperty({ type: [AiProviderUsageDto], description: "Chat replies in the last 30 days, by provider." })
  usage: AiProviderUsageDto[];

  @ApiProperty({ type: AiModelRatesDto, nullable: true, description: "The published prices of the model in use, as last read. Null until read: AI actions are refused." })
  rates: AiModelRatesDto | null;

  @ApiProperty({ type: [AiModelUsageDto], description: "Charged calls in the last 30 days, by model: tokens, how much input came from the cache, and cost." })
  models: AiModelUsageDto[];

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

  @ApiProperty({ type: String, nullable: true, maxLength: 120, description: "The text model that answers, in the provider's naming (for example an AIR id). Null: the provider's default. It must be a live text model priced by the token, else `validation_failed` on `textModel` (rule `unknown_model`).", example: "anthropic:claude@sonnet-4.6" })
  @ValidateIf((dto: SetAiSettingsDto) => dto.textModel !== null)
  @IsString()
  @MaxLength(120)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9:@._-]*$/)
  textModel: string | null;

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

export class AiModelOptionDto {
  @ApiProperty({ description: "The id to save as `textModel`.", example: "anthropic:claude@haiku-4.5" })
  model: string;

  @ApiProperty({ example: "Claude Haiku 4.5" })
  name: string;

  @ApiProperty({ type: String, nullable: true, description: "Who makes it, when the provider says.", example: "Anthropic" })
  creator: string | null;
}

export class AiModelOptionsDto {
  @ApiProperty({ type: [AiModelOptionDto], description: "The text models the provider offers now (live ones only), by name. Empty when no provider is configured." })
  text: AiModelOptionDto[];
}

export class AiRatesRefreshDto {
  @ApiProperty({ enum: ["read", "failed", "skipped"], enumName: "AiRatesRefreshStatus", description: "`skipped`: no AI provider is configured." })
  status: "read" | "failed" | "skipped";

  @ApiProperty({ type: String, nullable: true, description: "`failed`: a stable code, never the provider's message.", example: null })
  errorCode: string | null;

  @ApiProperty({ type: AiSettingsStateDto })
  state: AiSettingsStateDto;
}

export class AiBalanceCheckDto {
  @ApiProperty({ enum: ["read", "failed", "skipped"], enumName: "AiBalanceCheckStatus", description: "`skipped`: no provider balance is watched." })
  status: "read" | "failed" | "skipped";

  @ApiProperty({ type: String, nullable: true, description: "`failed`: a stable code, never the provider's message.", example: null })
  errorCode: string | null;

  @ApiProperty({ type: AiSettingsStateDto })
  state: AiSettingsStateDto;
}
