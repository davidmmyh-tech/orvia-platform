/** Log event names for subscriptions and payments (backend-logging skill). Ids, provider, slot, amounts and outcomes only. */
export const PaymentsEvent = {
  checkoutStarted: "payments.checkout_started",
  confirmed: "payments.confirmed",
  failed: "payments.failed",
  cardRegionRefused: "payments.card_region_refused",
  voidFailed: "payments.void_failed",
  eventReceived: "payments.event_received",
  eventRefused: "payments.event_refused",
  eventDuplicate: "payments.event_duplicate",
  reconciled: "payments.reconciled",
  reconcileRan: "payments.reconcile_ran",
  reconcileFailed: "payments.reconcile_failed",
} as const;

export const SubscriptionsEvent = {
  started: "subscriptions.started",
  activated: "subscriptions.activated",
  renewed: "subscriptions.renewed",
  pastDue: "subscriptions.past_due",
  canceled: "subscriptions.canceled",
  changeScheduled: "subscriptions.change_scheduled",
  changeCleared: "subscriptions.change_cleared",
  cancelAtPeriodEnd: "subscriptions.cancel_at_period_end",
  resumed: "subscriptions.resumed",
  noticeSent: "subscriptions.notice_sent",
  renewalsRan: "subscriptions.renewals_ran",
  renewalFailed: "subscriptions.renewal_job_failed",
} as const;

/** Add-ons (add-ons-and-credits.md). */
export const AddOnsEvent = {
  started: "add_ons.started",
  bought: "add_ons.bought",
  failed: "add_ons.failed",
  removed: "add_ons.removed",
} as const;

/** Renewing lines (renewing-lines.md). */
export const LinesEvent = {
  started: "line.purchase_started",
  bought: "line.bought",
  failed: "line.failed",
  ended: "line.ended",
  renewed: "line.renewed",
  renewalListChanged: "renewal_list.changed",
  workspaceLocked: "workspace.locked",
  workspaceUnlocked: "workspace.unlocked",
  settleFailed: "workspace.settle_failed",
  websiteOn: "workspace.website_on",
  websiteOff: "workspace.website_off",
} as const;

export const RefundsEvent = {
  requested: "refunds.requested",
  decided: "refunds.decided",
  billingCountryChanged: "billing.country_changed",
} as const;
