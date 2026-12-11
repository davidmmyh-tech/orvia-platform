/** Log event names. Audit events once the audit module exists (docs/features/staff-login.md). */
export const StaffEvent = {
  created: "staff.created",
  passwordReset: "staff.password_reset",
  roleChanged: "staff.role_changed",
  disabled: "staff.disabled",
  enabled: "staff.enabled",
} as const;
