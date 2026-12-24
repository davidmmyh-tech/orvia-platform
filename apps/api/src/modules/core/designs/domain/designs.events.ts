/** Log event names of custom design requests (docs/features/sites/custom-designs.md): ids, statuses and amounts only, never what anyone wrote. */
export const DesignsEvent = {
  submitted: "designs.submitted",
  accepted: "designs.accepted",
  declined: "designs.declined",
  reviewing: "designs.reviewing",
  paymentStarted: "designs.payment_started",
  paid: "designs.paid",
  paymentFailed: "designs.payment_failed",
  /** Paid for a request no longer waiting for payment: staff refund it. */
  paidLate: "designs.paid_late",
  refunded: "designs.refunded",
  ready: "designs.ready",
  changesAsked: "designs.changes_requested",
  delivered: "designs.delivered",
  cancelled: "designs.cancelled",
  priceSet: "designs.price_set",
  timersRan: "designs.timers_ran",
  picturesRemoved: "designs.pictures_removed",
} as const;
