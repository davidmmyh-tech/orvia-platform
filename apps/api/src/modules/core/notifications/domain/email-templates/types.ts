import type { AccountSuspensionReason, BillingPeriod, Currency, LimitFeature, LineFeature, Locale, SubscriptionEndReason } from "@/generated/prisma/enums";

/** A renewing line that is a place: a workspace, or a workspace's website. */
type SlotFeature = Exclude<LineFeature, "aiCredits">;

/**
 * Customer emails, in English and Arabic. The one place the backend writes display text
 * (customer-accounts/README.md, Emails). Arabic copy needs native review before launch.
 * Voice: calm, clear, in control.
 */
export type EmailParams = {
  verify_email: { name: string; link: string };
  signup_attempt_existing: { name: string; signInLink: string; resetLink: string };
  password_reset: { name: string; link: string };
  password_changed: { name: string };
  sign_in_blocked: { name: string; resetLink: string };
  confirm_email_change: { name: string; link: string };
  email_change_existing: { name: string };
  email_changed: { name: string };
  /** `workspaces`: the names the invite gives, joined for display. */
  invite: { inviterName: string; workspaces: string; link: string };
  member_removed: { name: string; workspaces: string };
  role_changed: { name: string; fromName: string; role: "admin" | "member" };
  workspace_deleted: { name: string; workspace: string };
  /** To the owner, when staff suspend a workspace's store (sites/abuse-controls.md). Never the reason. `address`: the store's host. */
  store_suspended: { name: string; workspace: string; address: string };
  store_restored: { name: string; workspace: string; address: string };
  /** To the owner, when staff take a store's address back. `address`: the one taken. */
  store_address_taken_back: { name: string; workspace: string; address: string };
  /** To the owner: the store is at its own domain, no longer is, or did not get there in time (sites/own-domains.md). */
  store_domain_live: { name: string; workspace: string; domain: string; link: string };
  store_domain_lost: { name: string; workspace: string; domain: string; link: string };
  store_domain_stopped: { name: string; workspace: string; domain: string; link: string };
  /** To the owner who asked. `workspaces`: the account's workspace names, joined. `dueAt`: ISO date. `userGoes`: their user goes with it. */
  account_deletion_started: { name: string; workspaces: string; dueAt: string; userGoes: boolean; link: string };
  account_deletion_canceled: { name: string; workspaces: string };
  account_deleted: { name: string; workspaces: string };
  user_deleted: { name: string };
  /** To the owner who asked for the account's data. `expiresOn`: ISO date the file is deleted. */
  export_ready: { name: string; link: string; expiresOn: string };
  /** Lost owner recovery (admin-views-bounces-and-recovery.md). To the new address: confirm it. */
  recovery_confirm: { name: string; link: string };
  /** To the owner's current address, when a request is linked to their account. */
  recovery_requested: { name: string; link: string };
  /** To the new address: approved, set a password (link: 24 hours). */
  recovery_approved: { name: string; link: string };
  /** To the new address: rejected. Never the reason. */
  recovery_not_verified: { name: string };
  /** To the account's other members: the owner now signs in with another address. */
  owner_email_changed: { name: string; ownerName: string };
  /** To the owner, when staff suspend the account (by hand). `message`: staff's words, as written. */
  account_suspended: { name: string; reason: AccountSuspensionReason; message: string | null };
  account_suspension_lifted: { name: string };
  /**
   * Billing (subscriptions-and-payments.md, Emails). To the owner. `packageName` in the reader's
   * language; amounts in the smallest unit; dates ISO. `test`: simulated money, labelled as such.
   */
  subscription_started: { name: string; packageName: string; period: BillingPeriod; amount: number; currency: Currency; receiptNumber: string; endsOn: string; test: boolean; link: string };
  payment_received: { name: string; packageName: string; period: BillingPeriod; amount: number; currency: Currency; receiptNumber: string; startsOn: string; endsOn: string; test: boolean; link: string };
  /** `retryOn`: the next try, or null after the last one (the subscription then ends). */
  subscription_ending: { name: string; packageName: string; endsOn: string; link: string };
  /** To the owner: staff gave the account something on top of its plan (gifts.md). `message`: staff's words, as written. */
  /** To a user, when support answered and they had no dashboard open (support-chat.md). Never the answer's words. */
  support_replied: { name: string; link: string };
  // Custom designs (sites/custom-designs.md), to the owner. `amount`: null when a free design pays for it. `reason`: staff's words, as written.
  design_accepted: { name: string; amount: number | null; currency: Currency; link: string };
  design_declined: { name: string; reason: string; link: string };
  design_ready: { name: string; link: string };
  /** To the owner: staff gave the account a plan, free (given-plans.md). `message`: staff's words, as written. */
  plan_given: { name: string; packageName: string; period: BillingPeriod; endsOn: string; message: string | null; link: string };
  gift_received: { name: string; feature: LimitFeature; quantity: number; message: string | null; link: string };
  /** To the owner: a plan chosen a day ago and not paid for (customize-a-plan.md). Once. `extras`: something was added to it. */
  plan_unfinished: { name: string; packageName: string; period: BillingPeriod; extras: boolean; total: number; currency: Currency; link: string };
  // Someone asked the owner to choose a plan (free-account.md). `requester`: their name.
  plan_requested: { name: string; requester: string; link: string };
  subscription_canceled: { name: string; packageName: string; reason: SubscriptionEndReason; link: string };
  refund_requested: { name: string; receiptNumber: string };
  refund_refunded: { name: string; receiptNumber: string; amount: number; currency: Currency; test: boolean };
  refund_refused: { name: string; receiptNumber: string };
  // Add-ons (docs/features/billing/add-ons-and-credits.md). `credits`: a pack's credits in all.
  add_on_bought: { name: string; feature: LimitFeature; quantity: number; credits: number | null; amount: number; currency: Currency; receiptNumber: string; test: boolean; link: string };
  // A renewal that charges slots (docs/features/billing/renewing-lines.md): the list, 7 days ahead. `locking`: workspaces it would lock.
  /** A reminder to pay the next period; `last`: the one the day before the end. */
  renewal_due: { name: string; packageName: string; period: BillingPeriod; endsOn: string; last: boolean; planAmount: number; lines: ({ feature: SlotFeature; workspaceName: string | null; amount: number } | { feature: "aiCredits"; credits: number; amount: number })[]; locking: number; total: number; currency: Currency; link: string };
  // A renewing line bought inside a period (docs/features/billing/renewing-lines.md). `days`: the days charged, to `endsOn`.
  /** How many of each kind were added, in one payment. */
  line_bought: { name: string; workspaces: number; websites: number; days: number; endsOn: string; amount: number; currency: Currency; receiptNumber: string; test: boolean; link: string };
  // Sent for a store about an order (docs/features/commerce/orders.md). Amounts written in the reader's language; `link`: the order's page for the shopper, the dashboard's for the owner.
  store_order_received: StoreOrderMail;
  store_order_approved: StoreOrderMail;
  store_order_shipped: StoreOrderMail & { courier: string | null; trackingNumber: string | null };
  store_order_delivered: StoreOrderMail;
  store_order_changed: StoreOrderMail;
  /** `refund`: it was paid online, so the store gives the money back through its gateway (online-payment.md). */
  store_order_ended: StoreOrderMail & { how: "cancelled" | "declined" | "refused_at_delivery" | "returned"; refund?: boolean };
  /** To the store's owner: their gateway refused its keys, so the store takes cash only until they connect it again. */
  store_gateway_stopped: { name: string; store: string; link: string };
  /** To the store's owner. */
  store_order_new: StoreOrderMail & { name: string };
  // Sent for a store to a shopper signing in (docs/features/commerce/shopper-accounts.md). `minutes`: how long the code works.
  store_sign_in_code: { store: string; code: string; minutes: number };
};

/** What every email about a store's order says. */
export interface StoreOrderMail {
  store: string;
  reference: string;
  shopper: string;
  link: string;
  lines: { title: string; quantity: number; total: string }[];
  total: string;
}

/** Who an email is sent for: a store's emails go under its name, and replies reach the merchant. */
export interface EmailSender {
  name: string;
  replyTo: string | null;
}

export type EmailTemplate = keyof EmailParams;

/** One email to send: which template, to whom, in which language, with its values. */
export type EmailMessage = { [K in EmailTemplate]: { template: K; to: string; locale: Locale; params: EmailParams[K]; sender?: EmailSender } }[EmailTemplate];

export type Copy = { subject: string; paragraphs: string[]; button?: { label: string; link: string } };
export type Catalog = { [K in EmailTemplate]: Record<Locale, (p: EmailParams[K]) => Copy> };
