import type { MessageKey } from "@/lib/i18n";
import type { StaffRole } from "@/lib/session";

/**
 * Every staff role, once: its label. Typed against the API's StaffRole, so a role the API adds
 * is a type error here until it has a label. The schema and the select options come from this.
 */
export const STAFF_ROLE_LABELS = {
  editor: "staff.role.editor",
  admin: "staff.role.admin",
} as const satisfies Record<StaffRole, MessageKey>;

/** In display order; the first is the default for a new account. */
export const STAFF_ROLES = Object.keys(STAFF_ROLE_LABELS) as [StaffRole, ...StaffRole[]];
