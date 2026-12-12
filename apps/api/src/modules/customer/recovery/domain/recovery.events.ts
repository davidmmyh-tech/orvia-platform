/** Log event names (backend-logging skill). Ids and statuses only: never an address, a name or an answer. */
export const RecoveryEvent = {
  requested: "recovery.requested",
  confirmed: "recovery.confirmed",
  expired: "recovery.expired",
  linked: "recovery.linked",
  unlinked: "recovery.unlinked",
  approved: "recovery.approved",
  rejected: "recovery.rejected",
  canceled: "recovery.canceled",
} as const;
