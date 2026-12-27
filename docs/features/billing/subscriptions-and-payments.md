# Subscriptions and payments (billing, part C)

**Apps:** api, dashboard, admin
**Status:** built (2026-12-12); the owner pays each period and nothing renews by itself since 2026-12-20 (plan 13); one provider since 2026-12-20 (plan 14): the xPay adapter is built and not yet switched on anywhere, so everything runs on the simulator

## Purpose

The account's owner subscribes it to a package (part A) for a billing period and pays; nothing renews by itself, the owner pays each period (Renewals). Payments go through a payment port with one provider, in EGP: xPay is built and not yet switched on, so **the simulator confirms every payment at once** wherever simulations are on, and subscribing activates the package directly. Payments are append-only records; the owner can ask for a refund, and staff decide it by hand.

The free account (every account before it pays; there is no trial since 2026-12-21) and enforcing limits are part B ([free-account.md](free-account.md)); add-ons and credits part D.

## Main flow: subscribing

```mermaid
sequenceDiagram
    participant O as Owner (dashboard)
    participant API
    participant Port as Payment port
    participant Sim as Simulator
    O->>API: subscribe (package, period)
    API->>API: price from the package's current version
    API->>API: subscription pending_payment, payment pending
    API->>Port: createCheckout(purchase)
    Port->>Sim: createCheckout
    Sim-->>Port: confirmed now (test)
    Port-->>API: confirmed
    API->>API: payment succeeded, period snapshot, subscription active
    API-->>O: active (labelled test)
```

- **The browser sends only the package and the period.** There is one price list in EGP and one provider (plan 14).
- **The price is read at that moment** from the package's current version (part A) and copied onto the period with the package's limits, monthly credits and rollover (the snapshot). Edits after that never touch the paid period.
- **With a real provider** (xPay, plan 13): `createCheckout` answers its hosted page instead, open for `CHECKOUT_MINUTES` (an hour less than we wait); the payment waits `pending` until the provider's signed event, or a check, says how it ended. The page sends the owner back to the payment's own page in the dashboard, which asks the API again every 5 seconds for 3 minutes; each read of a pending payment asks its provider first, so the result shows with no event. The rest is unchanged.

## States

```mermaid
stateDiagram-v2
    [*] --> pending_payment: subscriptions_start (owner)
    pending_payment --> active: payment confirmed
    pending_payment --> canceled: payment failed, not confirmed in 24 hours, or the owner canceled it
    active --> active: period ended, next one paid (new period)
    active --> canceled: period ended unpaid or with cancel-at-period-end, refund, lost chargeback, account deletion, a given plan ended by staff
    canceled --> [*]
```

- **A plan staff give** ([given-plans.md](given-plans.md)) starts here too, at 0 and with no payment to show.
- **One live subscription per account** (`pending_payment`, `active` or `past_due`; `past_due`, and the end reason `renewal_failed`, are kept for a provider that renews by itself, plan 13 stage 4, and nothing reaches them now). A canceled one stays as history; subscribing again starts a new one under the current price.
- **Cancel at period end** keeps the subscription `active` until its period ends, then `canceled`. **Resume** undoes it before then. Canceling clears a scheduled change.
- **Change package or period:** recorded as the scheduled change and applied at the next renewal. No proration.
- **Once the next period is paid** its terms are fixed until it starts: changing, cancelling and buying a line are refused (`subscription_state_invalid`, `line_unavailable` with `next_period_paid`). The owner asks for a refund instead.
- **The free account is not a subscription state:** an account with no paying subscription is the free account, or one whose plan ended (part B). `pending_payment` is not a plan either. The free credits given at activation stay when a plan starts and when it ends.
- Only the subscription service changes a status, each transition in one function with its own test; an invalid one is refused (`subscription_state_invalid`), never ignored.

## Renewals

Nothing renews by itself, and no card is kept (plan 13, decided 2026-12-20): the owner pays each period on the provider's page.

```mermaid
flowchart TD
    O[Owner: Pay for the next period, any time while active and not ending] --> Q[Renewal quote: scheduled change, else same package; archived: its replacement. Plan and kept slots]
    Q --> C[Checkout through the payments provider]
    C -- paid --> W[nextPeriod paid: receipt email now; terms fixed]
    C -- pending --> P[nextPeriod pending: paying again opens the same checkout]
    C -- failed --> O
    J[Daily renewal job] --> E{Period ended?}
    E -- no --> R[Reminders 7 days and 1 day before, unless paid]
    E -- yes --> K{Cancel at period end?}
    K -- yes --> X[canceled: canceled_by_owner]
    K -- no --> S{Next period paid?}
    S -- yes --> A[new period snapshot starts at the old end, active]
    S -- pending --> P2[waits: its event, reconciliation or 24-hour expiry decides]
    S -- no --> Y[canceled: renewal_unpaid, or package_ended. No grace; nothing deleted]
```

- **Paying ahead** (`subscriptions_payNext`) charges what the renewal quote says, the plan, every slot that renews and the blocks of extra credits (renewing-lines.md), at the prices in force when the owner pays. A number of blocks changed while the owner was paying refuses that payment (`subscription_state_invalid`), so what they saw is what is charged. The paid period waits and starts exactly when the current one ends; a payment confirmed after the end starts it at once, from the old end.
- **One renewal payment at a time:** while one is pending, paying again answers that payment's checkout page again (kept on the payment until it settles). A failed one changes nothing; the owner can pay again until the period ends.
- **Reminders:** 7 days and 1 day before the end, the owner is emailed what the next period costs, line by line (`renewal_due`); not once it is paid, not when the plan is set to end. When its package is no longer offered, one email says the plan ends (`subscription_ending`). The billing page is calm until the same 7 days (`endsSoon`), then warns.
- **Unpaid at the end, the plan ends** (`renewal_unpaid`): workspaces beyond the one kept are locked, nothing is deleted. A payment still pending at the end keeps the plan until it settles or expires (24 hours).
- **Refunding a period paid ahead** voids it: the current period runs to its end, and the plan ends then unless paid again. Refunding a period that started cancels the subscription, as before.
- **Payments disabled** (`PAYMENTS_PROVIDER=disabled`) refuse the payment (`payments_unavailable`); the plan ends at its end if nothing is paid.
- **Jobs:** renewals run daily (they first give up on payments pending over 24 hours, asking each one's provider first so one paid at the last minute is kept, then start or end each period that ended, then send the reminders, the one for a plan chosen and not paid for included); reconciliation runs every 10 minutes. Both record their last run, shown to staff.

## Payments

### The port

- **Port** (`infra/providers/payments/`, plan 04's layout): `createCheckout`, `refund`, `parseEvent`, `getPayment`, `closeCheckout`. An outcome carries the provider's ids only, never anything about the card. Only adapters touch a vendor (lint-enforced); every adapter, the simulator included, passes the payment contract tests.
- **One provider:** `PAYMENTS_PROVIDER` is `simulated`, `disabled` or `xpay`, with `PAYMENTS_PROVIDER_API_KEY` and `PAYMENTS_PROVIDER_WEBHOOK_SECRET`. **`simulated` needs `SIMULATIONS_ENABLED=true`** and `PAYMENTS_PROVIDER_SIMULATION_ENABLED=true`, off by default and refused in production; unset with them off it is `disabled`, so production runs with `disabled` until a provider is integrated; disabled, starting a payment is refused (`payments_unavailable`) and the rest of the app works.
- **The simulator is a function, not a page:** it confirms at once. Tests set it to fail, stay pending or be down.
- **The adapters:** `simulated`, `disabled`, and `xpay` ([docs/providers/xpay](../../providers/xpay/README.md)).
- **Events:** each provider has its own endpoint, `POST /v1/payments/events/{provider}`, with its own signature check. The simulator signs its events too, so tests go through the same path. Events are matched to the payment by provider and payment id, and each provider event id is handled once.

### Records

- **`payments` are append-only:** the account, subscription and period, provider and its payment id, kind (`charge` or `refund`), amount (integer, smallest unit) and currency, status (`pending`, `succeeded`, `failed`), the checkout page while pending, `simulated` (yes or no), and dates. **No card data:** no number, brand, last four, country or token (owner, 2026-12-20). A refund is a new row pointing at the payment it refunds.
- **Receipts** are views of succeeded payments: a number (sequential per year), date, package and period, amount and currency, the VAT note (part A), and **TEST: no money was taken** on simulated ones.
- On account deletion (plan 01, part C) personal details are removed from payments; the records stay.

### Rules

- **Pending never activates.** Only a confirmed payment moves a subscription to `active`.
- **Reconciliation:** a job asks the provider (`getPayment`) about any payment pending for 30 minutes, so a lost event never leaves a subscription stuck.
- **One currency:** every price and payment is in EGP; reports still say the currency with each total.
- **Cards only** for now; xPay's other ways (wallets) are switched on later.

## Refunds

```mermaid
stateDiagram-v2
    [*] --> requested: refunds_request (owner, reason)
    requested --> refunded: refundRequests_approve (staff admin, amount)
    requested --> refused: refundRequests_refuse (staff admin, reason)
    refunded --> [*]
    refused --> [*]
```

- **By request only.** The owner asks from a payment, with a reason. One open request per payment.
- **No amount is calculated.** Staff see the payment, its period and how much of it has passed (what the account used in it comes with usage, part B); they type the amount (up to what is left of the payment) or refuse, with a reason the owner does not see. How time and use set the amount is decided later.
- **Approving** refunds through the adapter that took the payment and writes a refund row. A refund of a subscription payment **cancels the subscription at once**; access ends then.
- **What a refund does besides** depends on what the payment bought: a line's payment ends only its slot (renewing-lines.md), an add-on's removes the add-on (add-ons-and-credits.md), a custom design's cancels its request if not delivered (sites/custom-designs.md), a period paid ahead is voided (Renewals).
- A lost chargeback (reported by a provider's event) is recorded as a refund row and cancels the subscription at once, whichever of its payments it was on, a period paid ahead included; on a line's payment it ends only that slot. xPay documents no dispute event, so today only the simulator can send one.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/accounts/{accountId}/billing` (package, period, renewal date, state) | members of the account; actions for the owner | not a member: home |
| dashboard | `/accounts/{accountId}/billing/plans` (a card per package, for the period on show) | the owner | others: `/accounts/{accountId}/billing` |
| dashboard | `/accounts/{accountId}/billing/customize` (put a plan together and pay, or change a live one: [customize-a-plan.md](customize-a-plan.md)) | the owner | others: told that the owner pays |
| dashboard | `/accounts/{accountId}/billing/payments` and `…/payments/{paymentId}` (receipt, Request a refund) | the owner | others: `/accounts/{accountId}/billing` |
| admin | `/billing/payments` (the billing numbers, then all payments, filtered by state) | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/billing/refunds` (requests waiting first) and `/billing/refunds/{requestId}` | staff, `admin` | as above |
| admin | `/accounts/{accountId}` (part D page) gains a Billing section: subscription (with its next period's payment), periods, payments, refund requests | staff, `admin` | as part D |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/subscription` | `subscriptions_get` | members |
| `POST /v1/accounts/{accountId}/subscription` | `subscriptions_start` | owner |
| `POST /v1/accounts/{accountId}/subscription/quote` | `subscriptions_quote` (what a first purchase would charge; renewing-lines.md) | members |
| `POST /v1/accounts/{accountId}/subscription/next-period` | `subscriptions_payNext` | owner |
| `PUT /v1/accounts/{accountId}/subscription/scheduled-change` | `subscriptions_scheduleChange` | owner |
| `DELETE /v1/accounts/{accountId}/subscription/scheduled-change` | `subscriptions_clearScheduledChange` | owner |
| `POST /v1/accounts/{accountId}/subscription/cancel-payment` | `subscriptions_cancelPayment` | owner |
| `POST /v1/accounts/{accountId}/subscription/cancel` | `subscriptions_cancel` | owner |
| `POST /v1/accounts/{accountId}/subscription/resume` | `subscriptions_resume` | owner |
| `GET /v1/accounts/{accountId}/payments` | `payments_list` | owner |
| `GET /v1/accounts/{accountId}/payments/{paymentId}` | `payments_get` (the receipt) | owner |
| `POST /v1/accounts/{accountId}/payments/{paymentId}/refund-request` | `refunds_request` | owner |
| `POST /v1/payments/events/{provider}` | `payments_receiveEvent` | the provider, signed (public route, signature checked) |
| `GET /v1/admin/payments` | `adminPayments_list` | staff, `admin` |
| `GET /v1/admin/billing/overview` | `billingOverview_get` | staff, `admin` |
| `GET /v1/admin/customer-accounts/{accountId}/billing` | `customerAccounts_getBilling` | staff, `admin` |
| `GET /v1/admin/refund-requests` | `refundRequests_list` | staff, `admin` |
| `GET /v1/admin/refund-requests/{requestId}` | `refundRequests_get` | staff, `admin` |
| `POST /v1/admin/refund-requests/{requestId}/approve` | `refundRequests_approve` | staff, `admin` |
| `POST /v1/admin/refund-requests/{requestId}/refuse` | `refundRequests_refuse` | staff, `admin` |

The account's billing is its own call (`customerAccounts_getBilling`), so the part D account page loads without it. `auth_me` adds, on each account, its subscription's state and package key, so the dashboard knows what to show without another call. `subscriptions_get` also says whether new subscriptions are open, whether payments can be taken, and whether the provider is the simulator (the plan page labels the payment "test" before it is made).

## Actions

```mermaid
flowchart LR
    billing["/accounts/{id}/billing"] -- "Choose a plan (owner)" --> plans["…/billing/plans"]
    plans -- "Customise, then Pay" --> active[active, test receipt]
    billing -- "Customise, or Change plan, then Save" --> scheduled[scheduled for renewal]
    billing -- "Cancel at period end: confirm" --> ending[ends on date]
    ending -- Resume --> billing
    billing -- "Cancel this payment: confirm (first payment waiting)" --> choose[ended: choose a plan again]
    payments["…/billing/payments/{id}"] -- "Request a refund: reason" --> requested
    queue["admin /billing/refunds/{id}"] -- "Approve: amount" --> refunded
    queue -- "Refuse: reason" --> refused
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Subscribe | `…/billing/plans`, pick a package and period (each period with its discount), then `…/billing/customize` (extras, total, VAT note, "test payment"), Pay; owner | `subscriptions_start` | waits; button busy | active, receipt; with a real provider, its page (the answer carries `checkoutUrl`); `subscriptions_closed`, `subscription_exists`, `package_unavailable` (not active, or period not sold), `payment_failed`, `payments_unavailable` |
| Change plan | `…/billing/customize` while active, another package or period, Save; owner | `subscriptions_scheduleChange` | waits | "From {date}: {package}, {period}"; `package_unavailable`, `subscription_state_invalid` |
| Undo a change | `…/billing`, scheduled change row; owner | `subscriptions_clearScheduledChange` | waits | cleared |
| Cancel this payment | `…/billing`, plan card, while the first payment waits, confirm (the page closes, nothing is charged); owner | `subscriptions_cancelPayment` | waits; dialog cannot close | the plan ended (`payment_failed`), or `active` if it was paid just before; `subscription_state_invalid` (nothing waiting, or the provider is still completing it), `payments_unavailable` |
| Pay for the next period | `…/billing`, plan card, while active and not ending, until it is paid ("Continue paying" while one is pending); owner | `subscriptions_payNext` | button busy | "Your next period is paid. It starts on {date}.", or the provider's page; `package_unavailable`, `payment_failed`, `payments_unavailable`, `subscription_state_invalid` |
| Cancel at period end | `…/billing`, confirm (what ends, and when); owner; not once the next period is paid | `subscriptions_cancel` | waits | "Ends on {date}"; `subscription_state_invalid` |
| Resume | `…/billing`; owner | `subscriptions_resume` | waits | can be paid again |
| Read receipts | `…/billing/payments`; owner | `payments_list`, `payments_get` | loading rows | list, receipt with the VAT note and the test label |
| Request a refund | receipt, dialog: reason; owner | `refunds_request` | waits; dialog cannot close | "We received your request"; `refund_request_open`, `refund_too_large` (nothing is left of the payment to refund) |
| Decide a refund | admin `/billing/refunds/{id}`, Approve (amount) or Refuse (reason) dialog; `admin` | `refundRequests_approve` / `_refuse` | waits; dialog cannot close | refunded (subscription canceled) or refused, owner emailed; `refund_too_large`, `conflict` (already decided), `payments_unavailable` |
| Watch payments | admin `/billing/payments`, a state filter, pages of 50 (`adminPayments_list` also takes a provider and a kind, which the page does not offer); `admin` | `billingOverview_get`, `adminPayments_list` | loading rows | numbers, then payments newest first |

## Rules and edge cases

- **The owner pays.** Admins and members see the package, its state and renewal date; every write and the payments are the owner's (`forbidden` for others).
- **Suspended accounts** (plan 01, part D) can still see billing, pay and subscribe, so a payment problem can be fixed, and a period paid ahead still starts. Suspension never changes the subscription. The subscription's routes and the refund request stay open during a suspension (`@WhenSuspended()`), not during a deletion; the reads stay open during both. Buying an add-on or a line, the renewal list, the website switch and unlocking a workspace are not marked so, and are refused (`account_suspended`) while suspended.
- **An account being deleted** cancels its subscription at once with no refund (plan 01, part C); billing writes are refused (`account_pending_deletion`), receipts stay readable until the purge.
- **Double submit:** starting a subscription while one is live is refused (`subscription_exists`). The start call is idempotent per `startKey`: a repeat answers as the first call did, the subscription with its payment page while the first payment waits, or `payment_failed` when it failed. After `payment_failed` the dialog uses a new key, so paying again is a new attempt.
- **A first payment still waiting:** the billing page says so and gives the owner "Continue paying" (the payment page, `checkoutUrl` on the subscription) and "Cancel this payment"; the plans page says to finish or cancel it first. Otherwise it ends when the provider says so, or after 24 hours.
- **Cancelling a first payment** (`subscriptions_cancelPayment`) closes the provider's page first (`closeCheckout` on the port; xPay expires the session), so nothing can be paid on it, then fails the payment (`checkout_canceled`) and ends the subscription (`payment_failed`, no email); the owner can subscribe again at once. Paid just before, the payment is kept and the plan starts. The provider still deciding (`pending`), or unreachable, changes nothing.
- **Webhook security:** the event endpoints skip session and CSRF, and are protected by the provider's signature, a size limit and the event-id rule.
- **After a plan changes, the dashboard reads everything again** (decided 2026-12-23). The plan decides much of what the API answers outside billing (the store's state, social channels, locked workspaces, credits, storage), so a subscription started, paid, switched or ended, a line or add-on bought, or a refund marks every cached read stale and reads again those on screen (`refreshBilling`). Back from the payment page, the receipt does it once the payment settles. Another open tab reads again when it is next looked at.
- **Simulated money is labelled** "test" in the dashboard, the admin, receipts, emails and logs.
- **Logs** hold ids, provider, amounts and outcomes; never card data, tokens or personal details.
- **Arabic:** every dashboard page, error and email exists in English and Arabic; amounts and dates are formatted in the reader's language. The admin is English only.

## Admin controls

- **Flag `customer_subscriptions`** (off by default): off, starting a subscription answers `subscriptions_closed`; existing ones can still pay for their next period.
- **Kill switch:** set `PAYMENTS_PROVIDER=disabled` (config); paying is refused (`payments_unavailable`) and the plan page says so.
- **Monitoring** (top of `/billing/payments`): live counts by state (active, past due, waiting for a first payment); refund requests waiting; a warning when payments are pending over 30 minutes; revenue of the last 30 days **per currency**, test payments apart; when the renewal and reconciliation jobs last ran. `billingOverview_get` also answers, per day for 30 days: subscriptions started, renewed and canceled, renewal payments that failed (named `subscriptions_past_due`), payments succeeded and failed, refunds requested and decided; the page does not draw these yet.
- **Recovery:** stuck payments are reconciled every 10 minutes and failed after 24 hours; an unpaid period ends its plan at its end. Refunds are decided by hand from `/billing/refunds`.

## Audit and log events

- **Audit:** `refund_request.approved` (staff; amount), `refund_request.refused` (staff). Subscriptions and payments are their own append-only history.
- **Log:** `payments.confirmed`, `payments.failed`, `payments.event_received`, `payments.event_refused`, `payments.event_duplicate`, `payments.reconciled`, `payments.reconcile_ran`, `payments.reconcile_failed`, `subscriptions.started`, `subscriptions.activated`, `subscriptions.renewed`, `subscriptions.pay_started`, `subscriptions.first_payment_canceled`, `subscriptions.renewal_paid`, `subscriptions.reminder_sent`, `subscriptions.change_scheduled`, `subscriptions.change_cleared`, `subscriptions.cancel_at_period_end`, `subscriptions.resumed`, `subscriptions.canceled`, `subscriptions.renewals_ran`, `subscriptions.renewal_job_failed`, `refunds.requested`, `refunds.decided`. (`payments.checkout_started` is named in `billing.events.ts` and never logged.)

## Emails (to the owner, English and Arabic)

| Email | When |
| --- | --- |
| Subscription started, with the receipt | first payment confirmed |
| Pay for the next period: the plan, each slot by its workspace's name, the extra monthly credits as one line ([renewing-lines.md](renewing-lines.md)), the total, what would be locked | 7 days and 1 day before the end, unless paid |
| Subscription ending (package archived, no replacement) | once, from 7 days before |
| Next period paid, with the receipt and its dates | when the payment is confirmed |
| Subscription canceled | at the end (unpaid, or set to end), or at once (refund, chargeback) |
| Refund request received, refunded ({amount}), refused | at each step |
| Add-on bought, slot bought, each with its receipt ([add-ons-and-credits.md](add-ons-and-credits.md), [renewing-lines.md](renewing-lines.md)) | when that payment is confirmed |

## Decided

Agreed 2026-12-20 (plan 13): no card data in our database; nothing renews by itself: the owner pays each period through an xPay checkout; the next period can be paid at any time; unpaid at the end, the plan ends with no grace; a period paid ahead fixes the plan's terms until it starts, and refunding it voids it.

Agreed 2026-12-12:

1. The owner pays; admins and members see the plan read-only.
2. Until a provider is integrated, a simulated function confirms every payment at once and activates the package directly.
3. Two provider slots: Egypt (EGP) and global (USD). Replaced 2026-12-20 (plan 14): one provider, xPay, in EGP; Paddle and the global slot are dropped.
4. Refunds by request only; staff decide the amount by hand. No calculated or automatic refunds for now.
5. Cards only for now.
6. Subscriptions come before the limits (part B). The trial of part B was removed 2026-12-21: an account with no plan is the free account.
7. A suspended account can still see billing, pay and subscribe.
8. Receipts are numbered in sequence per year, for now; legal invoices are reviewed before real money.
9. A renewal is one payment for the plan and the slots, and every reminder to pay shows its list ([renewing-lines.md](renewing-lines.md)). A first purchase can include slots and blocks of extra credits the same way (chosen on the package's card, 2026-12-26), a receipt lists each part with its amount, and when it is confirmed workspaces beyond what was paid for are locked.
10. The plan page shows each period's discount, as on the landing (part A).

## Open questions

- **Legal invoices:** Egyptian e-invoicing and other invoice rules are not covered by the receipt numbering; confirm with an accountant before real money, and change the numbering then if needed.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Part A, which sets the prices charged here: [packages-and-prices.md](packages-and-prices.md)
- Paying each period, no card data: `plans/13-payment-providers.md` (local); one provider: `plans/14-egypt-only.md` (local); the provider: [docs/providers/xpay](../../providers/xpay/README.md)
- Provider research: `plans/payment-providers.md` (local); provider layout: `plans/04-provider-structure.md` (local)

## Code map

<!-- code-map
start: apps/api/src/modules/core/billing/domain/subscriptions.ts
files:
  apps/api/prisma/schema/payments.prisma
  apps/api/src/infra/providers/payments/**
  apps/api/src/modules/core/billing/**
  !apps/api/src/modules/core/billing/domain/add-ons/**
  !apps/api/src/modules/core/billing/domain/lines/**
  !apps/api/src/modules/core/billing/domain/better-deal*
  !apps/api/src/modules/core/billing/domain/chosen-plans.ts
  !apps/api/src/modules/core/billing/domain/given-plans.ts
  apps/api/src/modules/customer/billing/**
  !apps/api/src/modules/customer/billing/features/add-ons/**
  !apps/api/src/modules/customer/billing/features/lines/**
  !apps/api/src/modules/customer/billing/features/chosen-plan/**
  !apps/api/src/modules/customer/billing/features/gift-notices/**
  !apps/api/src/modules/customer/billing/features/usage/**
  !apps/api/src/modules/customer/billing/features/plan-request/**
  apps/api/src/modules/admin/billing/**
  !apps/api/src/modules/admin/billing/features/account-limits/**
  !apps/api/src/modules/admin/billing/features/given-plans/**
  apps/admin/src/modules/billing/**
  !apps/admin/src/modules/billing/features/account-limits/**
  !apps/admin/src/modules/billing/features/account-lines/**
  !apps/admin/src/modules/billing/features/give-plan/**
  apps/dashboard/src/modules/billing/**
  !apps/dashboard/src/modules/billing/features/overview/add-ons.section.tsx
  !apps/dashboard/src/modules/billing/features/overview/buy-add-on.*
  !apps/dashboard/src/modules/billing/features/overview/use-add-ons.ts
  !apps/dashboard/src/modules/billing/features/overview/use-buy-add-on.ts
  !apps/dashboard/src/modules/billing/features/overview/usage-list.tsx
  !apps/dashboard/src/modules/billing/shared/use-add-on-text.ts
  !apps/dashboard/src/modules/billing/shared/use-line-text.ts
  !apps/dashboard/src/modules/billing/shared/bill-lines.tsx
  !apps/dashboard/src/modules/billing/shared/credits.rules.ts
  !apps/dashboard/src/modules/billing/features/customize/**
  !apps/dashboard/src/modules/billing/features/plans/**
  !apps/dashboard/src/modules/billing/features/overview/finish-plan.card.tsx
  !apps/dashboard/src/modules/billing/features/overview/next-payment.card.tsx
  !apps/dashboard/src/modules/billing/features/overview/locked-workspaces.tsx
  apps/api/test/integration/subscriptions-and-payments.int-spec.ts
  apps/dashboard/e2e/billing.spec.ts
uses:
  core/accounts: who is a member of the account or workspace, and with which role
  core/auth: the signed-in person who acts
  core/notifications: the owner's emails: a payment received, the plan started, cancelled or ending, a renewal due, and a refund asked, paid back or refused
  core/entitlements: a paid period sets the limits and the credits
  core/flags: `customer_subscriptions` turns subscribing on
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/billing/domain/subscriptions.ts`. Subscriptions (subscriptions-and-payments.md).

**`apps/admin/src/modules/billing/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the billing module. Other code imports only from here. |
| `routes.tsx` | The admin's billing pages: payments at `/billing/payments`, refund requests at `/billing/refunds` and one request (subscriptions-and-payments.md). Admins only. |

**`apps/admin/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `account-billing/account-billing.section.tsx` | An account's billing on its admin page: subscription, periods and payments. |
| `payments/billing-overview.tsx` | The numbers to watch: subscriptions by state, stuck payments, open refunds, revenue per currency, and the jobs' last runs. |
| `payments/payments.page.tsx` | Every payment and refund, newest first, filtered by state, under the billing numbers. Staff admins only. |
| `refund-detail/decide-refund.dialogs.tsx` | The dialogs that approve or reject a refund request (subscriptions-and-payments.md, Refunds). UI only. |
| `refund-detail/decide-refund.schema.ts` | Pure rules, the same as the API's. Amounts are typed in the main unit ("150" or "49.90"). |
| `refund-detail/refund-detail.page.tsx` | One refund request: what was paid, how much of the period was used, and the decision. Staff admins only. |
| `refund-detail/use-decide-refund.ts` | Approving or rejecting a refund request (subscriptions-and-payments.md, Refunds). Approving moves money, so it waits for the API. |
| `refunds/refunds.page.tsx` | Refund requests, waiting ones first. Nothing is refunded until staff approve. |

**`apps/admin/src/modules/billing/shared/`**

| File | What it is for |
| --- | --- |
| `billing-labels.ts` | English labels and formats: the admin is English only. |
| `billing-queries.ts` | The billing module's reads with their cache keys, and what is read again after a change. |
| `billing.service.ts` | API calls of the billing module. Hooks and queries call these, never `api` directly. |
| `change.dialog.tsx` | A dialog that keeps its confirmation until closed, and cannot close mid-save. UI only. |
| `test-data.ts` | Test data for the billing module's tests. No real names or prices. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `payments.prisma` | Subscriptions and payments (docs/features/billing/subscriptions-and-payments.md, part C). |

**`apps/api/src/infra/providers/payments/`**

| File | What it is for |
| --- | --- |
| `payment-provider.port.ts` | Taking payments, in our words (plans/04; docs/features/billing/subscriptions-and-payments.md). Modules inject PAYMENT_ADAPTERS and import only this file. |
| `payment-provider.registry.ts` | Builds the adapter config names. A simulator needs SIMULATIONS_ENABLED, which production refuses. |

**`apps/api/src/infra/providers/payments/adapters/`**

| File | What it is for |
| --- | --- |
| `simulated-payments.adapter.ts` | Takes no money: a function, not a page (subscriptions-and-payments.md, The port). Confirms every payment at once unless a test queued another outcome with `willAnswer`. |
| `xpay.adapter.ts` | xPay over its HTTP API (https://docs.xpay.app/en/api-reference), the one payments provider (plan 13, stage 3; plan 14). The only file that talks to xPay. |

**`apps/api/src/infra/providers/payments/contract/`**

| File | What it is for |
| --- | --- |
| `payment-provider.contract.ts` | One suite every payment adapter passes (plans/04, "Every adapter passes the same contract tests"). |

**`apps/api/src/modules/admin/billing/`**

| File | What it is for |
| --- | --- |
| `billing.module.ts` | Staff's side of subscriptions and payments: payments, refund requests, one account's billing, numbers. |

**`apps/api/src/modules/admin/billing/domain/`**

| File | What it is for |
| --- | --- |
| `payments-query.dto.ts` | The filters of staff's payments list (subscriptions-and-payments.md). |

**`apps/api/src/modules/admin/billing/features/`**

| File | What it is for |
| --- | --- |
| `account-billing/account-billing.controller.ts` | One account's billing, on its admin page (subscriptions-and-payments.md, Routes). Staff admins. |
| `payments/payments.controller.ts` | Every payment, and billing's numbers (subscriptions-and-payments.md, Admin controls). Staff admins. |
| `refund-requests/refund-requests.controller.ts` | Owners' refund requests, decided by hand (subscriptions-and-payments.md, Refunds). Staff admins. |

**`apps/api/src/modules/core/billing/`**

| File | What it is for |
| --- | --- |
| `billing.jobs.module.ts` | Public surface, for tests. |
| `billing.module.ts` | Subscriptions, payments, refunds and add-on purchases (docs/features/billing/subscriptions-and-payments.md), for the customer and admin groups and the worker's jobs. |
| `retention.ts` | Billing's rows: what goes with the account, and the money records that stay after it. |

**`apps/api/src/modules/core/billing/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `billing-mail.ts` | Billing emails go to the account's owner, who pays (subscriptions-and-payments.md, Emails). |  |
| `billing-records.ts` | Reading payments and billing facts: the owner's receipts, and staff's lists and numbers. |  |
| `billing-rules.ts` | Egypt only (plan 14): every price and payment is in EGP. The one value is @orvistra/content's. |  |
| `billing-views.ts` | The dates a payment's period covers: its period's, or for a renewal paid ahead, the ones it will cover. |  |
| `billing.dto.ts` | Slots and credit blocks bought with the plan in a first purchase (renewing-lines.md). |  |
| `billing.events.ts` | Log event names for subscriptions and payments (backend-logging skill). Ids, provider, slot, amounts and outcomes only. |  |
| `errors.ts` | The refusals of billing, each with its `errorCode`. |  |
| `subscriptions.ts` | Subscriptions (subscriptions-and-payments.md). | `ChosenPlan`, `Subscription`, `SubscriptionLine`, `SubscriptionPeriod`, `Workspace` |

**`apps/api/src/modules/core/billing/domain/payments/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `paid-purposes.ts` | The purchases billing takes payment for on another module's behalf: a custom design (docs/features/sites/custom-designs.md). That module adds itself at start: it builds on billing, so billing cannot ask it by name. |  |
| `payment-events.ts` | What providers tell us (subscriptions-and-payments.md, The port): signed events, each handled once, and the reconciliation job for events that never came. | `PaymentEventReceipt` |
| `payments.ts` | Payment rows and the payment adapter (subscriptions-and-payments.md, Payments). Rows are append-only: a pending row settles once, to succeeded or failed, and never changes again. | `Payment` |
| `refunds.ts` | Refunds by request only (subscriptions-and-payments.md, Refunds): the owner asks, staff decide the amount by hand. Nothing is refunded by itself, and no amount is worked out. | `RefundRequest` |

**`apps/api/src/modules/core/billing/jobs/`**

| File | What it is for |
| --- | --- |
| `reconcile-payments.processor.ts` | Asks providers about payments pending for over 30 minutes, every 10 minutes (Rules, Reconciliation). |
| `renewals.processor.ts` | Starts paid periods, ends unpaid ones and sends the reminders to pay, once a day (subscriptions-and-payments.md, Renewals; customize-a-plan.md, Finish your plan). |

**`apps/api/src/modules/customer/billing/`**

| File | What it is for |
| --- | --- |
| `billing.module.ts` | Dashboard routes for the plan, payments, usage, add-ons and renewing lines, and the payment provider's events. |

**`apps/api/src/modules/customer/billing/features/`**

| File | What it is for |
| --- | --- |
| `payment-events/payment-events.controller.ts` | Payment providers tell us about payments (subscriptions-and-payments.md, The port). |
| `payments/payments.controller.ts` | The owner's payments, receipts and refund requests (subscriptions-and-payments.md, Payments). |
| `subscription/subscription.controller.ts` | The account's plan (subscriptions-and-payments.md). Everyone in the account sees it; the owner, who pays, changes it. |

**`apps/dashboard/src/modules/billing/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the billing module. Other code imports only from here. |
| `messages.ts` | Billing module strings (`billing.*`): the plan, choosing one, payments and receipts. Arabic copy needs native review before launch. |
| `routes.tsx` | Billing: anyone in the account reads the plan; anyone else goes home (subscriptions-and-payments.md, Routes). |

**`apps/dashboard/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `overview/billing.page.tsx` | Billing in three parts (billing/customize-a-plan.md, Billing): the plan, the next payment, and what is used. Everyone in the account reads it; only the owner acts. |
| `overview/cancel-payment.dialog.tsx` | Gives up on a first payment still waiting: says the payment page closes and nothing is charged, then waits for the API. The plan page shows how it ended. |
| `overview/cancel-plan.dialog.tsx` | Cancel at period end: says what ends and when, then waits for the API. UI only. |
| `overview/plan.card.tsx` | The live plan: what it is, what it costs, and changing, customising or ending it. The next payment has its own card. |
| `overview/use-billing-overview.ts` | The account's plan and usage, and the owner's actions on it: pay the next period, cancel, give up on a waiting first payment, resume, undo a scheduled change. Each waits for the API. |
| `payments/payments.page.tsx` | Every payment and refund of the account, newest first, each opening its receipt. The owner only. |
| `receipt/receipt.page.tsx` | One payment's receipt, with the VAT note and the test label. The owner only. |
| `receipt/use-receipt.ts` | One payment, asked about again while it is pending (each read has the API check with the provider), for a few minutes. Once it settles, the rest of billing is read again: the plan may have changed. |
| `refund/refund.dialog.tsx` | Request a refund: a reason, then a note that staff decide. Cannot close while it waits. |
| `refund/refund.schema.ts` | Why the owner asks for a refund: staff read it. Same limit as the API. |
| `refund/use-refund.ts` | Asks staff for a refund; nothing is refunded until they decide. The receipt refreshes when the dialog closes (`done`): refreshing at once would hide the dialog before its confirmation shows. |

**`apps/dashboard/src/modules/billing/shared/`**

| File | What it is for |
| --- | --- |
| `billing-queries.ts` | The billing module's reads with their cache keys, and what is read again after a billing change. |
| `billing.fixtures.ts` | Test data for the billing module's tests: one Egypt account on a test (simulated) plan. |
| `billing.service.ts` | API calls of the billing module. Hooks and queries call these, never `api` directly. |
| `status-badge.tsx` | A subscription's status as a badge, one tone per status (design skill, Status tones). |
| `test-badge.tsx` | Marks anything paid through the simulator: no money moved. |
| `use-billing-format.ts` | Money and dates in the reader's language. No markup. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account or workspace, and with which role | `AccountAccess`, `AccountLifecycle`, `CurrentMember`, `DuringDeletion`, `Membership`, `WhenSuspended` |
| `core/auth` | the signed-in person who acts | `AuthenticatedUser`, `CurrentUser`, `DashboardLinks` |
| `core/entitlements` | a paid period sets the limits and the credits | `AccountAddOnDto`, `BOUGHT_ADD_ON_FEATURES`, `BoughtAddOnFeature`, `Credits` |
| `core/flags` | `customer_subscriptions` turns subscribing on | `FeatureFlags` |
| `core/notifications` | the owner's emails: a payment received, the plan started, cancelled or ending, a renewal due, and a refund asked, paid back or refused | `EmailMessage`, `Notifications` |

**Tests**

- `apps/admin/src/modules/billing/features/account-billing/account-billing.section.test.tsx`
- `apps/admin/src/modules/billing/features/refund-detail/refund-detail.page.test.tsx`
- `apps/api/src/infra/providers/payments/adapters/simulated-payments.adapter.spec.ts`
- `apps/api/src/infra/providers/payments/adapters/xpay.adapter.spec.ts`
- `apps/api/src/modules/core/billing/domain/billing-rules.spec.ts`
- `apps/api/test/integration/subscriptions-and-payments.int-spec.ts`
- `apps/dashboard/e2e/billing.spec.ts`
- `apps/dashboard/src/modules/billing/features/overview/add-ons.section.test.tsx`
- `apps/dashboard/src/modules/billing/features/overview/billing.page.test.tsx`
- `apps/dashboard/src/modules/billing/features/receipt/receipt.page.test.tsx`
- `apps/dashboard/src/modules/billing/features/refund/refund.dialog.test.tsx`
- `apps/dashboard/src/modules/billing/shared/billing-queries.test.ts`
<!-- /code-map -->
