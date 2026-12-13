import { age, anonymise, moduleRules } from "../../../infra/retention/retention-rule";

const YEAR = 365;

/** The audit trail (docs/features/feature-flags-and-audit.md), decided 2026-12-13. */
export const auditRules = moduleRules("audit", [
  anonymise({
    id: "audit.details",
    model: "AuditEvent",
    personalData: true,
    fields: ["before", "after"],
    trigger: { type: "age", field: "occurredAt", days: YEAR },
    description: "What a change was (before and after) is cleared 1 year after it. Who did what, to what and when stays.",
  }),
  age({ id: "audit.events", model: "AuditEvent", personalData: true, field: "occurredAt", days: 2 * YEAR, description: "An audit event is deleted 2 years after it happened." }),
]);
