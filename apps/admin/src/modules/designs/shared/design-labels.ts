/** The admin's words for a design request's status, and its badge tone (sites/custom-designs.md). English only. */
import type { DesignStatus } from "./designs.service";

export const STATUS_LABELS: Record<DesignStatus, string> = {
  submitted: "New",
  in_review: "In review",
  awaiting_payment: "Waiting for payment",
  in_progress: "In progress",
  ready: "Ready",
  changes_requested: "Changes asked",
  delivered: "Delivered",
  declined: "Declined",
  cancelled: "Cancelled",
};

export const STATUS_TONE: Record<DesignStatus, "info" | "ok" | "warn" | "bad" | "off"> = {
  submitted: "warn",
  in_review: "info",
  awaiting_payment: "off",
  in_progress: "warn",
  ready: "info",
  changes_requested: "warn",
  delivered: "ok",
  declined: "bad",
  cancelled: "off",
};

export const STATUS_ORDER: readonly DesignStatus[] = [
  "submitted",
  "in_review",
  "awaiting_payment",
  "in_progress",
  "changes_requested",
  "ready",
  "delivered",
  "declined",
  "cancelled",
];
