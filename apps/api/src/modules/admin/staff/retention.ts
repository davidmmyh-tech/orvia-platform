/**
 * Retention rules of staff accounts (data-retention.md): kept, because a staff member's name is the
 * author of what they published, priced or decided.
 */
import { keep, moduleRules } from "@/infra/retention/retention-rule";

export const staffRules = moduleRules("staff", [
  keep({
    id: "staff.users",
    model: "StaffUser",
    personalData: true,
    description: "Staff accounts are kept, disabled ones included (decided 2026-12-13).",
    reason: "A staff member's name is the record of who published content, changed a price or decided a request. Removing the row would leave those records without an author.",
    legalBasis: "A work record of Orvistra's own staff: a username and a display name, needed to say who acted.",
    reviewBy: "2027-12-01",
  }),
]);
