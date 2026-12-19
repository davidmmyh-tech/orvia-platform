/**
 * Retention rules of email records (data-retention.md): a suppression is kept, as a hash, so a bounced
 * address is never emailed again.
 */
import { keep, moduleRules } from "@/infra/retention/retention-rule";

export const notificationsRules = moduleRules("notifications", [
  keep({
    id: "notifications.suppressions",
    model: "EmailSuppression",
    personalData: true,
    description: "Addresses Orvistra must not email again (bounce or complaint), as a hash of the address. Staff can remove one.",
    reason: "Deleting a suppression would let Orvistra email an address that bounced or complained again. Only a hash is stored, never the address.",
    legalBasis: "Needed to keep honouring a complaint or a dead address; the row holds a hash, not the address.",
    reviewBy: "2027-12-01",
  }),
]);
