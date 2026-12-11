/** Log event names. Each change is also an audit event (infra/audit/audit-actions.ts). */
export const StaffEvent = {
  created: "staff.created",
  passwordReset: "staff.password_reset",
  roleChanged: "staff.role_changed",
  disabled: "staff.disabled",
  enabled: "staff.enabled",
} as const;
