import { age, moduleRules } from "@/infra/retention/retention-rule";

/** The outbox (docs/features/outbox.md). */
export const outboxRules = moduleRules("outbox", [
  age({
    id: "outbox.sent",
    model: "OutboxMessage",
    personalData: false,
    field: "sentAt",
    days: 7,
    where: { sentAt: { not: null } },
    description: "A sent outbox row (what a change owed outside the database: ids only) is deleted 7 days after it was sent.",
  }),
  age({
    id: "outbox.failed",
    model: "OutboxMessage",
    personalData: false,
    field: "failedAt",
    days: 30,
    where: { failedAt: { not: null } },
    description: "An outbox row that stopped being tried is kept 30 days for staff to retry or discard, then deleted.",
  }),
]);
