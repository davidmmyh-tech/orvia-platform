import { Global, Module } from "@nestjs/common";
import { RETENTION_RULES, type ModelName, type RegisteredRule } from "@/infra/retention/retention-rule";
import { alertsRules } from "@/modules/admin/alerts/alerts.module";
import { auditRules } from "@/modules/admin/audit/audit.module";
import { retentionRules } from "@/modules/core/retention/retention.module";
import { sitesRules } from "@/modules/core/sites/sites.module";
import { inboxRules } from "@/modules/core/inbox/inbox.module";
import { supportRules } from "@/modules/core/support/support.module";
import { designsRules } from "@/modules/core/designs/designs.module";
import { pagesRules } from "@/modules/core/pages/pages.module";
import { commerceRules } from "@/modules/core/commerce/commerce.module";
import { outboxRules } from "@/modules/core/outbox/outbox.module";
import { recoveryRules } from "@/modules/core/recovery/recovery.module";
import { notificationsRules } from "@/modules/core/notifications/notifications.module";
import { staffRules } from "@/modules/admin/staff/staff.module";
import { packagesRules } from "@/modules/core/packages/packages.module";
import { adminAiRules } from "@/modules/admin/ai/ai.module";
import { flagsRules } from "@/modules/core/flags/flags.module";
import { contentRules } from "@/modules/core/content/content.module";
import { entitlementsRules } from "@/modules/core/entitlements/entitlements.module";
import { billingRules } from "@/modules/core/billing/billing.module";
import { accountsRules } from "@/modules/core/accounts/accounts.module";
import { aiRules } from "@/modules/core/ai/ai.module";
import { brandRules } from "@/modules/core/brand/brand.module";
import { briefRules } from "@/modules/core/brief/brief.module";
import { teamRules } from "@/modules/core/team/team.module";
import { socialRules } from "@/modules/core/social/social.module";
import { exportsRules } from "@/modules/core/exports/exports.module";
import { filesRules } from "@/modules/core/files/files.module";
import { customerAuthRules } from "@/modules/core/auth/auth.module";

/**
 * The retention registry (docs/features/data-retention.md): every module's rules, collected here.
 * A module declares its rules in its `retention.ts`, exports them from its
 * `<module>.module.ts`, and is added to this list. `retention.rules.spec.ts` fails while a model
 * of the schema has neither a rule nor a line in RETENTION_EXEMPT.
 */
export const RETENTION_RULE_LIST: readonly RegisteredRule[] = [
  ...customerAuthRules,
  ...accountsRules,
  ...recoveryRules,
  ...notificationsRules,
  ...entitlementsRules,
  ...billingRules,
  ...packagesRules,
  ...adminAiRules,
  ...contentRules,
  ...flagsRules,
  ...staffRules,
  ...auditRules,
  ...alertsRules,
  ...aiRules,
  ...briefRules,
  ...teamRules,
  ...socialRules,
  ...filesRules,
  ...brandRules,
  ...exportsRules,
  ...retentionRules,
  ...sitesRules,
  ...inboxRules,
  ...supportRules,
  ...designsRules,
  ...commerceRules,
  ...pagesRules,
  ...outboxRules,
];

/**
 * Models with no rule yet, and why. Each entry is work still owed: it is removed when the model's
 * rule is written, and the test refuses a model listed here that has one.
 */
export const RETENTION_EXEMPT: Partial<Record<ModelName, string>> = {
};

/**
 * Systems outside the database that must each have an `external` rule. A new one (object storage,
 * Runware's output files in plan 08) is added here by the part that starts using it.
 */
export const REQUIRED_EXTERNAL_SYSTEMS: readonly string[] = ["backups", "application-logs", "redis-jobs"];

/** Gives the registry to whoever injects RETENTION_RULES (the admin retention module and its job). */
@Global()
@Module({ providers: [{ provide: RETENTION_RULES, useValue: RETENTION_RULE_LIST }], exports: [RETENTION_RULES] })
export class RetentionRulesModule {}
