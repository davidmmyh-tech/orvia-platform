/**
 * What the retention routes answer (data-retention.md): a rule as staff see it, a run, and the
 * overview. The shapes are here so the admin group and the worker agree on them.
 */
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { CursorPageDto } from "@/common/responses/cursor-page";
import type { RetentionRun } from "@/generated/prisma/client";
import { RetentionRunMode, RetentionRunStatus } from "@/generated/prisma/enums";
import { isScheduled, RETENTION_RULE_KINDS, type RegisteredRule, type RetentionRuleKind } from "@/infra/retention/retention-rule";
import type { RuleState } from "./retention";

const TRIGGERS = ["age", "account-deleted"] as const;

export class RetentionRunDto {
  @ApiProperty({ format: "uuid", example: "8d0f7c3e-1a2b-4c5d-9e8f-0a1b2c3d4e5f" }) id: string;
  @ApiProperty({ description: "The rule's id in the registry.", example: "retention.runs" }) ruleId: string;
  @ApiProperty({ enum: RetentionRunMode, enumName: "RetentionRunMode", description: "`dry` counted what a live run would touch and changed nothing.", example: "dry" }) mode: RetentionRunMode;
  @ApiProperty({ enum: RetentionRunStatus, enumName: "RetentionRunStatus", description: "`paused`: skipped because `retention_paused` was on.", example: "ok" }) status: RetentionRunStatus;
  @ApiProperty({ format: "date-time" }) startedAt: string;
  @ApiProperty({ format: "date-time" }) finishedAt: string;
  @ApiProperty({ minimum: 0, description: "Rows deleted; for a dry run, the rows a live run would delete.", example: 12 }) rowsDeleted: number;
  @ApiProperty({ minimum: 0, description: "Rows whose fields were cleared; for a dry run, the rows a live run would clear.", example: 0 }) rowsAnonymised: number;
  @ApiProperty({ description: "The run stopped at its time budget with rows left; the next run continues.", example: false }) moreLeft: boolean;
  @ApiProperty({ type: String, nullable: true, description: "A stable code when the run failed, never the error text.", example: null }) errorCode: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The staff member who started it; null for the daily run." }) requestedById: string | null;
}

export const toRun = (run: RetentionRun): RetentionRunDto => ({
  id: run.id,
  ruleId: run.ruleId,
  mode: run.mode,
  status: run.status,
  startedAt: run.startedAt.toISOString(),
  finishedAt: run.finishedAt.toISOString(),
  rowsDeleted: run.rowsDeleted,
  rowsAnonymised: run.rowsAnonymised,
  moreLeft: run.moreLeft,
  errorCode: run.errorCode,
  requestedById: run.requestedById,
});

export class RetentionRuleDto {
  @ApiProperty({ description: "Dotted and unique.", example: "retention.runs" }) id: string;
  @ApiProperty({ description: "The module that owns the rule.", example: "retention" }) module: string;
  @ApiProperty({ enum: RETENTION_RULE_KINDS, enumName: "RetentionRuleKind", example: "age" }) kind: RetentionRuleKind;
  @ApiProperty({ description: "The model the rule covers, or for `external` the system that holds the data.", example: "RetentionRun" }) target: string;
  @ApiProperty({ description: "Whether the data can identify a person.", example: false }) personalData: boolean;
  @ApiProperty({ example: "The record of each retention run (counts only) is deleted 12 months after the run." }) description: string;
  @ApiProperty({ description: "Whether the daily run applies it. The others are done by the database, by the account purge, or by nobody (`keep`, `external`).", example: true })
  scheduled: boolean;

  @ApiProperty({ type: String, nullable: true, description: "`expire`, `age` and `anonymise` by age: the date field counted from.", example: "startedAt" }) field: string | null;
  @ApiProperty({ type: Number, nullable: true, description: "`age` and `anonymise` by age: the days after which it applies.", example: 365 }) days: number | null;
  @ApiProperty({ type: String, nullable: true, description: "`withParent`: the model whose removal removes these rows.", example: null }) parent: string | null;
  @ApiProperty({ type: [String], nullable: true, description: "`anonymise`: the fields cleared.", example: null }) fields: string[] | null;
  @ApiProperty({ enum: TRIGGERS, enumName: "RetentionTrigger", nullable: true, description: "`anonymise`: by age, or inside the account purge.", example: null }) trigger: (typeof TRIGGERS)[number] | null;
  @ApiProperty({ type: String, nullable: true, description: "`keep`: why it is kept.", example: null }) reason: string | null;
  @ApiProperty({ type: String, format: "date", nullable: true, description: "`keep`: when the reason is looked at again.", example: null }) reviewBy: string | null;
  @ApiProperty({ type: String, nullable: true, description: "`keep`: the law or duty behind it.", example: null }) legalBasis: string | null;
  @ApiProperty({ type: String, nullable: true, description: "`external`: how long the system keeps it.", example: null }) period: string | null;
  @ApiProperty({ type: String, nullable: true, description: "`external`: where the period is set.", example: null }) setBy: string | null;

  @ApiProperty({ type: RetentionRunDto, nullable: true, description: "The last live run, the daily one or one started by staff. Null: never ran." }) lastRun: RetentionRunDto | null;
  @ApiProperty({ type: RetentionRunDto, nullable: true, description: "The last dry run. Null: never asked." }) lastDryRun: RetentionRunDto | null;
}

const settingOf = (rule: RegisteredRule) => ({
  field: rule.kind === "expire" || rule.kind === "age" ? rule.field : rule.kind === "anonymise" && rule.trigger.type === "age" ? rule.trigger.field : null,
  days: rule.kind === "age" ? rule.days : rule.kind === "anonymise" && rule.trigger.type === "age" ? rule.trigger.days : null,
  parent: rule.kind === "withParent" ? rule.parent : null,
  fields: rule.kind === "anonymise" ? rule.fields : null,
  trigger: rule.kind === "anonymise" ? rule.trigger.type : null,
  reason: rule.kind === "keep" ? rule.reason : null,
  reviewBy: rule.kind === "keep" ? rule.reviewBy : null,
  legalBasis: rule.kind === "keep" ? (rule.legalBasis ?? null) : null,
  period: rule.kind === "external" ? rule.period : null,
  setBy: rule.kind === "external" ? rule.setBy : null,
});

export const toRule = ({ rule, lastRun, lastDryRun }: RuleState): RetentionRuleDto => ({
  id: rule.id,
  module: rule.module,
  kind: rule.kind,
  target: rule.kind === "external" ? rule.system : rule.model,
  personalData: rule.personalData,
  description: rule.description,
  scheduled: isScheduled(rule),
  ...settingOf(rule),
  lastRun: lastRun ? toRun(lastRun) : null,
  lastDryRun: lastDryRun ? toRun(lastDryRun) : null,
});

export class RetentionOverviewDto {
  @ApiProperty({ description: "`retention_paused` is on: the daily run deletes and clears nothing.", example: false }) paused: boolean;
  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When the daily run next starts. Null until a worker has started once." }) nextRunAt: string | null;
  @ApiProperty({ type: [RetentionRuleDto], description: "Every rule, in registry order." }) rules: RetentionRuleDto[];
}

export class RetentionRunPageDto extends CursorPageDto(RetentionRunDto) {}

export class ListRetentionRunsQueryDto {
  @ApiPropertyOptional({ description: "Only runs of this rule.", example: "retention.runs" })
  @IsOptional()
  @Matches(/^[a-z0-9_.]{1,100}$/)
  ruleId?: string;

  @ApiPropertyOptional({ description: "nextCursor from the previous page." })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
