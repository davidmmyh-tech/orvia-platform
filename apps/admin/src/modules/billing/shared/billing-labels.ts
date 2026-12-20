import { formatMoney } from "@orvistra/content";
import type { components } from "@orvistra/api-client";

/** English labels and formats: the admin is English only. */

export const money = (amount: number, currency: string) => formatMoney(amount, currency, "en");

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const date = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
export const when = (iso: string | null | undefined) =>
  iso ? dateTime.format(new Date(iso)) : "Never";
export const day = (iso: string) => date.format(new Date(iso));

export const SLOT_LABELS: Record<components["schemas"]["PriceRegion"], string> = {
  egypt: "Egypt",
  global: "Global",
};

/** A renewing line (billing/renewing-lines.md). */
export const LINE_LABELS: Record<components["schemas"]["LineFeature"], string> = {
  workspaces: "Extra workspace",
  websites: "Website",
};

export const PAYMENT_STATUS: Record<
  components["schemas"]["PaymentStatus"],
  { label: string; tone: "info" | "ok" | "bad" }
> = {
  pending: { label: "Pending", tone: "info" },
  succeeded: { label: "Succeeded", tone: "ok" },
  failed: { label: "Failed", tone: "bad" },
};

export const SUBSCRIPTION_STATUS: Record<
  components["schemas"]["SubscriptionStatus"],
  { label: string; tone: "info" | "ok" | "warn" | "off" }
> = {
  pending_payment: { label: "Waiting for payment", tone: "info" },
  active: { label: "Active", tone: "ok" },
  past_due: { label: "Past due", tone: "warn" },
  canceled: { label: "Canceled", tone: "off" },
};

export const REFUND_STATUS: Record<
  components["schemas"]["RefundRequestStatus"],
  { label: string; tone: "warn" | "ok" | "off" }
> = {
  requested: { label: "Waiting", tone: "warn" },
  refunded: { label: "Refunded", tone: "ok" },
  refused: { label: "Refused", tone: "off" },
};

export const PERIOD_LABELS: Record<components["schemas"]["BillingPeriod"], string> = {
  month_1: "1 month",
  month_3: "3 months",
  month_6: "6 months",
  month_12: "12 months",
};

export const END_REASON_LABELS: Record<components["schemas"]["SubscriptionEndReason"], string> = {
  payment_failed: "First payment failed",
  canceled_by_owner: "Canceled by the owner",
  renewal_failed: "Renewal failed after retries",
  renewal_unpaid: "Next period not paid",
  package_ended: "Package ended",
  refunded: "Refunded",
  chargeback: "Chargeback",
  account_deleted: "Account deleted",
};
