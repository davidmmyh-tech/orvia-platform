import { age, moduleRules } from "../../../infra/retention/retention-rule";

/** Account recovery requests hold a name, two emails and the answers (docs/features/customer-accounts/admin-views-bounces-and-recovery.md). */
export const recoveryRules = moduleRules("recovery", [
  age({
    id: "recovery.decided",
    model: "AccountRecoveryRequest",
    personalData: true,
    field: "decidedAt",
    days: 90,
    description: "A recovery request is deleted 90 days after it was approved, rejected or canceled.",
  }),
  age({
    id: "recovery.unconfirmed",
    model: "AccountRecoveryRequest",
    personalData: true,
    field: "requestedAt",
    days: 90,
    where: { status: { in: ["unconfirmed", "expired"] } },
    description: "A recovery request whose email link was never opened is deleted 90 days after it was sent. Requests waiting for staff stay until decided.",
  }),
]);
