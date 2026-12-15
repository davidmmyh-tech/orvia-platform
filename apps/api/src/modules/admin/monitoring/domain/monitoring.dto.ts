/**
 * What the monitoring routes answer (server-monitoring.md): the process, the host, the database,
 * requests by route, the alert rules and the samples of the chart.
 */
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { CursorPageDto } from "@/common/responses/cursor-page";
import { LOG_LEVELS, type LogLevel } from "@/infra/logger/recent-logs";
import { ALERT_RULES } from "./alert-rules";

const RULE_IDS = ALERT_RULES.map((rule) => rule.id);

export class ProcessStatsDto {
  @ApiProperty({ example: 86_400 }) uptimeSeconds: number;
  @ApiProperty({ description: "Share of one core since the previous sample.", example: 12.5 }) cpuPercent: number;
  @ApiProperty({ example: 120.4 }) heapUsedMb: number;
  @ApiProperty({ example: 2048 }) heapLimitMb: number;
  @ApiProperty({ example: 5.9 }) heapPercent: number;
  @ApiProperty({ example: 210.3 }) rssMb: number;
  @ApiProperty({ example: 10.2 }) eventLoopLagP50Ms: number;
  @ApiProperty({ example: 21.1 }) eventLoopLagP99Ms: number;
  @ApiProperty({ example: "v22.12.0" }) nodeVersion: string;
}

export class HostStatsDto {
  @ApiProperty({ example: "linux" }) platform: string;
  @ApiProperty({ example: 4 }) cpuCount: number;
  @ApiProperty({ description: "1, 5 and 15 minutes. Zeros on Windows.", type: [Number], example: [0.4, 0.3, 0.2] }) loadAverage: number[];
  @ApiProperty({ example: 8192 }) memoryTotalMb: number;
  @ApiProperty({ example: 41.2 }) memoryUsedPercent: number;
  @ApiProperty({ nullable: true, type: Number, example: 80 }) diskTotalGb: number | null;
  @ApiProperty({ description: "null when the disk could not be read.", nullable: true, type: Number, example: 37.5 })
  diskUsedPercent: number | null;
}

export class DatabaseStatusDto {
  @ApiProperty({ example: true }) up: boolean;
  @ApiProperty({ description: "null when the database did not answer in time.", nullable: true, type: Number, example: 3 })
  pingMs: number | null;
}

export class RequestTotalsDto {
  @ApiProperty({ description: "Requests in the last minute.", example: 84 }) requestsPerMinute: number;
  @ApiProperty({ example: 2 }) errors4xx: number;
  @ApiProperty({ example: 0 }) errors5xx: number;
  @ApiProperty({ description: "5xx share of the last minute's requests.", example: 0 }) errorRatePercent: number;
  @ApiProperty({ description: "Bucket upper bound.", example: 25 }) p50Ms: number;
  @ApiProperty({ example: 100 }) p95Ms: number;
  @ApiProperty({ example: 250 }) p99Ms: number;
  @ApiProperty({ example: 1 }) inFlight: number;
}

export class RouteStatDto {
  @ApiProperty({ example: "GET" }) method: string;
  @ApiProperty({ description: "The route pattern, never the raw URL.", example: "/v1/admin/content/entries/:key" }) route: string;
  @ApiProperty({ description: "Since the API started.", example: 120 }) count: number;
  @ApiProperty({ example: 0 }) errors5xx: number;
  @ApiProperty({ example: 50 }) p95Ms: number;
  @ApiProperty({ example: 180 }) maxMs: number;
}

export class RuleStatusDto {
  @ApiProperty({ enum: RULE_IDS, enumName: "MonitoringRuleId", example: "heap" }) id: (typeof RULE_IDS)[number];
  @ApiProperty({ enum: ["ok", "pending", "firing"], enumName: "MonitoringRuleState", example: "ok" }) state: "ok" | "pending" | "firing";
  @ApiProperty({ description: "The newest value; null when not measured.", nullable: true, type: Number, example: 5.9 })
  value: number | null;
  @ApiProperty({ description: "When the current breach started (ISO 8601 UTC).", nullable: true, type: String, example: null })
  since: string | null;
}

export class MonitoringRuleDto {
  @ApiProperty({ enum: RULE_IDS, enumName: "MonitoringRuleId", example: "heap" }) id: (typeof RULE_IDS)[number];
  @ApiProperty({ description: "Fires above this value.", example: 85 }) threshold: number;
  @ApiProperty({ description: "For this long without a break.", example: 300 }) forSeconds: number;
}

export class MonitoringSampleDto {
  @ApiProperty({ example: "2026-12-11T09:00:00.000Z" }) at: string;
  @ApiProperty({ example: 12.5 }) cpuPercent: number;
  @ApiProperty({ example: 5.9 }) heapPercent: number;
  @ApiProperty({ example: 210.3 }) rssMb: number;
  @ApiProperty({ example: 41.2 }) hostMemoryPercent: number;
  @ApiProperty({ nullable: true, type: Number, example: 37.5 }) diskPercent: number | null;
  @ApiProperty({ example: 21.1 }) eventLoopLagP99Ms: number;
  @ApiProperty({ nullable: true, type: Number, example: 3 }) dbPingMs: number | null;
  @ApiProperty({ example: 84 }) requestsPerMinute: number;
  @ApiProperty({ example: 0 }) serverErrorRatePercent: number;
}

export class MonitoringOverviewDto {
  @ApiProperty({ description: "The newest sample; null in the first seconds after a start.", nullable: true, type: String })
  sampledAt: string | null;
  @ApiProperty({ example: 5 }) sampleIntervalSeconds: number;
  @ApiProperty({ type: ProcessStatsDto, nullable: true }) process: ProcessStatsDto | null;
  @ApiProperty({ type: HostStatsDto, nullable: true }) host: HostStatsDto | null;
  @ApiProperty({ type: DatabaseStatusDto, nullable: true }) database: DatabaseStatusDto | null;
  @ApiProperty({ type: RequestTotalsDto }) requests: RequestTotalsDto;
  @ApiProperty({ type: [RouteStatDto], description: "Slowest p95 first, at most 10." }) routes: RouteStatDto[];
  @ApiProperty({ type: [RuleStatusDto] }) rules: RuleStatusDto[];
  @ApiProperty({ type: [MonitoringRuleDto], description: "The rules and their thresholds." }) ruleSettings: MonitoringRuleDto[];
  @ApiProperty({ type: [MonitoringSampleDto], description: "The live history, oldest first: up to 30 minutes." })
  series: MonitoringSampleDto[];
}

export class ListLogsQueryDto {
  @ApiProperty({ enum: LOG_LEVELS, enumName: "LogLevel", required: false, default: "info", description: "This level and above." })
  @IsOptional()
  @IsIn(LOG_LEVELS)
  level?: LogLevel;

  @ApiProperty({ required: false, maxLength: 200, description: "Lines whose message, event or request id contain every word, case ignored.", example: "login failed" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiProperty({ required: false, description: "The previous page's nextCursor: lines older than it.", example: "1042" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  before?: number;

  @ApiProperty({ required: false, default: 50, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class LogEntryDto {
  @ApiProperty({ description: "The line's number in this process; newer lines have higher ones.", example: "1043" }) id: string;
  @ApiProperty({ example: "2026-12-11T09:00:00.000Z" }) time: string;
  @ApiProperty({ enum: LOG_LEVELS, enumName: "LogLevel", example: "warn" }) level: LogLevel;
  @ApiProperty({ description: "The log call's message (English, for developers).", example: "Staff login failed" }) message: string;
  @ApiProperty({ nullable: true, type: String, example: "auth.login_failed" }) event: string | null;
  @ApiProperty({ nullable: true, type: String, example: "4f1c9a2e-7b1d-4c55-9f2e-0a1b2c3d4e5f" }) requestId: string | null;
  @ApiProperty({
    description: "The line's other fields, redacted as written to the log.",
    type: "object",
    additionalProperties: true,
    example: { reason: "wrong_password" },
  })
  fields: Record<string, unknown>;
}

export class LogPageDto extends CursorPageDto(LogEntryDto) {}
