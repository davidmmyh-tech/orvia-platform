/** Log event names for subscriptions and payments (backend-logging skill). Ids, provider, slot, amounts and outcomes only. */
export const PaymentsEvent = {
  checkoutStarted: "payments.checkout_started",
  confirmed: "payments.confirmed",
  failed: "payments.failed",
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
  canceled: "subscriptions.canceled",
  changeScheduled: "subscriptions.change_scheduled",
  changeCleared: "subscriptions.change_cleared",
  cancelAtPeriodEnd: "subscriptions.cancel_at_period_end",
  resumed: "subscriptions.resumed",
  payStarted: "subscriptions.pay_started",
  firstPaymentCanceled: "subscriptions.first_payment_canceled",
  reminderSent: "subscriptions.reminder_sent",
  renewalPaid: "subscriptions.renewal_paid",
  renewalsRan: "subscriptions.renewals_ran",
  renewalFailed: "subscriptions.renewal_job_failed",
  given: "subscriptions.given",
  endedByStaff: "subscriptions.ended_by_staff",
} as const;

/** Plans chosen and not paid for (customize-a-plan.md, Finish your plan). */
export const ChosenPlansEvent = {
  remindersRan: "chosen_plans.reminders_ran",
  reminderFailed: "chosen_plans.reminder_failed",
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
  creditsChosen: "line.credits_chosen",
  workspaceLocked: "workspace.locked",
  workspaceUnlocked: "workspace.unlocked",
  settleFailed: "workspace.settle_failed",
  websiteOn: "workspace.website_on",
  websiteOff: "workspace.website_off",
} as const;

export const RefundsEvent = {
  requested: "refunds.requested",
  decided: "refunds.decided",
} as const;
