import type { Type } from "@nestjs/common";
import type { Prisma } from "@/generated/prisma/client";
import type { PrismaService } from "@/infra/database/prisma.service";

/**
 * Retention rules (docs/features/data-retention.md). A rule is a declaration: each module exports
 * its rules from `modules/<module>/retention.ts`, and `src/bootstrap/retention.rules.ts` collects them.
 * The runner (retention-runner.ts) applies the scheduled kinds once a day.
 */

export type ModelName = Prisma.ModelName;

interface RuleBase {
  /** Dotted and unique, for example `chat.messages`. Used in logs, audit and the admin: treat it as an API. */
  id: string;
  /** Whether the data can identify a person. */
  personalData: boolean;
  /** One English sentence for the admin. */
  description: string;
}

/** Delete rows whose date field has passed. */
export interface ExpireRule extends RuleBase {
  kind: "expire";
  model: ModelName;
  field: string;
}

/** Delete rows older than `days`, counted from a date field. */
export interface AgeRule extends RuleBase {
  kind: "age";
  model: ModelName;
  field: string;
  days: number;
  /** Narrows the rows, as a Prisma `where` on the model. */
  where?: Record<string, unknown>;
}

/** Rows go when their parent goes. The database does it (`onDelete: Cascade`); the rule states it. */
export interface WithParentRule extends RuleBase {
  kind: "withParent";
  model: ModelName;
  parent: ModelName;
}

/** Clear named fields and keep the row. */
export interface AnonymiseRule extends RuleBase {
  kind: "anonymise";
  model: ModelName;
  fields: string[];
  /** By age, or inside the account purge. */
  trigger: { type: "age"; field: string; days: number } | { type: "account-deleted" };
}

/** Keep indefinitely, on purpose. */
export interface KeepRule extends RuleBase {
  kind: "keep";
  model: ModelName;
  /** Why it is kept: at least 40 characters. */
  reason: string;
  /** When someone looks at the reason again, `YYYY-MM-DD`. */
  reviewBy: string;
  /** The law or duty behind it. Needed to keep personal data. */
  legalBasis?: string;
}

export interface RuleCounts {
  rowsDeleted: number;
  rowsAnonymised: number;
  /** True when rows are left for the next run. */
  moreLeft?: boolean;
}

export interface CustomRuleContext {
  prisma: PrismaService;
  now: Date;
  /** `dry`: count only, change nothing. */
  mode: "live" | "dry";
  /** True once the rule's time budget is used: stop and report `moreLeft`. */
  outOfTime: () => boolean;
  /** A service of the running process, for a rule whose logic lives in one (the account purge). */
  get: <T>(service: Type<T>) => T;
}

/** Anything the other kinds cannot say: a function in the owning module, with the same report. */
export interface CustomRule extends RuleBase {
  kind: "custom";
  model: ModelName;
  /** Other models the same logic removes, so they need no rule of their own. */
  alsoCovers?: ModelName[];
  run: (ctx: CustomRuleContext) => Promise<RuleCounts>;
}

/** Data kept outside the database (logs, backups, files at a provider): stated here, set elsewhere. */
export interface ExternalRule extends RuleBase {
  kind: "external";
  /** The system that holds it, for example `backups`. */
  system: string;
  /** For example `30 days`. */
  period: string;
  /** Where the period is set, for example `deploy/backup/backup.sh`. */
  setBy: string;
}

export type RetentionRule = ExpireRule | AgeRule | WithParentRule | AnonymiseRule | KeepRule | CustomRule | ExternalRule;
export type RetentionRuleKind = RetentionRule["kind"];
export const RETENTION_RULE_KINDS = ["expire", "age", "withParent", "anonymise", "keep", "custom", "external"] as const satisfies readonly RetentionRuleKind[];

/** A rule with the module that owns it. */
export type RegisteredRule = RetentionRule & { module: string };

export const expire = (rule: Omit<ExpireRule, "kind">): ExpireRule => ({ kind: "expire", ...rule });
export const age = (rule: Omit<AgeRule, "kind">): AgeRule => ({ kind: "age", ...rule });
export const withParent = (rule: Omit<WithParentRule, "kind">): WithParentRule => ({ kind: "withParent", ...rule });
export const anonymise = (rule: Omit<AnonymiseRule, "kind">): AnonymiseRule => ({ kind: "anonymise", ...rule });
export const keep = (rule: Omit<KeepRule, "kind">): KeepRule => ({ kind: "keep", ...rule });
export const custom = (rule: Omit<CustomRule, "kind">): CustomRule => ({ kind: "custom", ...rule });
export const external = (rule: Omit<ExternalRule, "kind">): ExternalRule => ({ kind: "external", ...rule });

/** Tags a module's rules with its name, for the registry. */
export const moduleRules = (module: string, rules: RetentionRule[]): RegisteredRule[] => rules.map((rule) => ({ ...rule, module }));

/**
 * Whether the daily runner applies the rule. The others are done elsewhere: `withParent` by the
 * database, `account-deleted` inside the account purge, `keep` and `external` by nobody.
 */
export const isScheduled = (rule: RetentionRule): rule is ExpireRule | AgeRule | AnonymiseRule | CustomRule =>
  rule.kind === "expire" || rule.kind === "age" || rule.kind === "custom" || (rule.kind === "anonymise" && rule.trigger.type === "age");

/** The registry, as an injected list (provided by src/bootstrap/retention.rules.ts). */
export const RETENTION_RULES = Symbol("RETENTION_RULES");
