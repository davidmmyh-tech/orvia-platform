import { anonymise, keep, moduleRules, withParent } from "@/infra/retention/retention-rule";

const OPEN = "Which law applies and for how long is still open (docs/later-decisions.md); until it is answered the record has no end date.";

/** Billing's rows: what goes with the account, and the money records that stay after it. */
export const billingRules = moduleRules("billing", [
  withParent({ id: "billing.saved_cards", model: "SavedCard", parent: "Account", personalData: true, description: "A saved card (the provider's token, brand, last 4 digits, country) goes with the account, or when the card is removed." }),
  withParent({ id: "billing.subscriptions", model: "Subscription", parent: "Account", personalData: false, description: "A subscription goes with its account. What was paid for stays on the payment." }),
  withParent({ id: "billing.subscription_periods", model: "SubscriptionPeriod", parent: "Subscription", personalData: false, description: "A subscription's paid periods go with the subscription." }),
  keep({
    id: "billing.payments",
    model: "Payment",
    personalData: true,
    description: "Every charge and refund, with its receipt number. It stays after the account is purged, with the account link cleared.",
    reason: `The record of money received and refunded, and the receipt numbers given. ${OPEN}`,
    legalBasis: `An accounting record. ${OPEN}`,
    reviewBy: "2027-12-01",
  }),
  anonymise({
    id: "billing.payment_cards",
    model: "Payment",
    personalData: true,
    fields: ["cardBrand", "cardLast4"],
    trigger: { type: "account-deleted" },
    description: "The card's brand and last 4 digits are cleared from a payment when its account is purged. The card country stays: the region check and the tax note depend on it.",
  }),
  keep({
    id: "billing.refund_requests",
    model: "RefundRequest",
    personalData: true,
    description: "Each refund request with its decision. It stays with its payment; the person who asked is cleared when their user is deleted. The reason they typed stays.",
    reason: `It explains why a payment was or was not refunded, and by how much. ${OPEN}`,
    legalBasis: `Part of the accounting record of a refund. ${OPEN}`,
    reviewBy: "2027-12-01",
  }),
  keep({ id: "billing.payment_events", model: "PaymentEventReceipt", personalData: false, description: "The ids of the provider's events already handled.", reason: "A provider can send the same event again long after the first time; the id is how it is handled once. It holds the provider's name, the event id and a date.", reviewBy: "2027-12-01" }),
  keep({ id: "billing.receipt_counters", model: "ReceiptCounter", personalData: false, description: "The last receipt number of each year.", reason: "Receipt numbers run in sequence per year; without the row a number would be given twice. One row per year.", reviewBy: "2027-12-01" }),
  withParent({ id: "billing.subscription_lines", model: "SubscriptionLine", parent: "Subscription", personalData: false, description: "A subscription's paid slots (extra workspaces, websites) go with the subscription. What was charged for them stays on the payment's lines." }),
  keep({
    id: "billing.payment_lines",
    model: "PaymentLine",
    personalData: true,
    description: "What a payment charged, line by line: the plan and each slot, with the workspace's name as it was then. It stays with its payment.",
    reason: `Part of the payment it belongs to: it says what the money was for. ${OPEN}`,
    legalBasis: `An accounting record. ${OPEN}`,
    reviewBy: "2027-12-01",
  }),
  anonymise({
    id: "billing.payment_line_names",
    model: "PaymentLine",
    personalData: true,
    fields: ["workspaceName"],
    trigger: { type: "account-deleted" },
    description: "The workspace's name is cleared from a payment's lines when its account is purged. The amounts stay.",
  }),
  withParent({ id: "billing.add_ons", model: "AccountAddOn", parent: "Account", personalData: false, description: "Add-ons an account bought go with the account; the payment stays." }),
]);
