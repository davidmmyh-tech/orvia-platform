# Subscriptions and payments (billing, part C)

**Apps:** api, dashboard, admin
**Status:** built (2026-12-12), with the simulator in both slots; no real provider yet

## Purpose

The account's owner subscribes it to a package (part A) for a billing period and pays; the subscription renews each period until canceled. Payments go through a payment port with two provider slots, one for Egypt (EGP) and one for every other country (USD). **Until a real provider is integrated, both slots run a simulator that confirms every payment at once**, so subscribing activates the package directly. Payments are append-only records; the owner can ask for a refund, and staff decide it by hand.

The trial and enforcing limits are part B ([trial-and-limits.md](trial-and-limits.md)); add-ons and credits part D.

## Main flow: subscribing

```mermaid
sequenceDiagram
    participant O as Owner (dashboard)
    participant API
    participant Port as Payment port (slot by region)
    participant Sim as Simulator
    O->>API: subscribe (package, period)
    API->>API: price from the package's current version, account's region
    API->>API: subscription pending_payment, payment pending
    API->>Port: createCheckout(purchase)
    Port->>Sim: egypt or global slot
    Sim-->>Port: confirmed now, saved card token (test)
    Port-->>API: confirmed
    API->>API: payment succeeded, period snapshot, subscription active
    API-->>O: active (labelled test)
```

- **The region picks the slot:** the account's billing country gives its region (`egypt` or `global`), which gives the currency, the price row and the provider slot. The browser sends only the package and the period.
- **The price is read at that moment** from the package's current version (part A) and copied onto the period with the package's limits, monthly credits and rollover (the snapshot). Edits after that never touch the paid period.
- **With a real provider later,** `createCheckout` returns a hosted checkout URL instead; the subscription waits in `pending_payment` until the provider's signed event confirms the payment, and a dashboard return page shows success, failure or pending. The rest is unchanged.

## States

```mermaid
stateDiagram-v2
    [*] --> pending_payment: subscriptions_start (owner)
    pending_payment --> active: payment confirmed
    pending_payment --> canceled: payment failed, or not confirmed in 24 hours
    active --> active: renewal paid (new period)
    active --> past_due: renewal charge failed
    past_due --> active: retry paid
    past_due --> canceled: last retry failed (day 7)
    active --> canceled: period ended with cancel-at-period-end, refund, lost chargeback, account deletion
    canceled --> [*]
```

- **One live subscription per account** (`pending_payment`, `active` or `past_due`). A canceled one stays as history; subscribing again starts a new one under the current price.
- **Cancel at period end** keeps the subscription `active` until its period ends, then `canceled`. **Resume** undoes it before then. Canceling clears a scheduled change.
- **Change package or period:** recorded as the scheduled change and applied at the next renewal. No proration.
- **The trial is not a subscription state.** Part B keeps it on the account (`account_trials`); the first confirmed payment ends it.
- Only the subscription service changes a status, each transition in one function with its own test; an invalid one is refused (`subscription_state_invalid`), never ignored.

## Renewals

```mermaid
flowchart TD
    J[Daily renewal job] --> D{Period ended?}
    D -- no --> X[nothing]
    D -- yes --> C{Cancel at period end?}
    C -- yes --> K[canceled]
    C -- no --> N[Next period: scheduled change, else same package; archived: its replacement, else end]
    N --> P[Price and limits from the current version, current region]
    P --> Q[chargeSavedPaymentMethod through the account's slot]
    Q -- paid --> A[new period snapshot, active, receipt email]
    Q -- failed --> F[past_due: retry days 1, 3, 7; access continues]
```

- **Seven days before** a renewal whose price or limits differ from the current period's, the owner is emailed what changes.
- A package archived without a replacement ends the subscription at period end; the owner is emailed seven days before.
- The simulator's charge succeeds unless a test tells it otherwise.
- **No card to charge** (none saved in the account's current region, after a billing country change) or a **disabled slot** fails the renewal like a declined card: `past_due` and the same retries.
- **Jobs:** renewals run daily (they also expire first payments pending over 24 hours and send the 7-day emails); reconciliation runs every 10 minutes. Both record their last run, shown to staff.

## Payments

### The port and its slots

- **Port** (`infra/providers/payments/`, plan 04's layout): `createCheckout`, `chargeSavedPaymentMethod`, `refund`, `parseEvent`, `getPayment`. Only adapters touch a vendor (lint-enforced); every adapter, the simulator included, passes the payment contract tests.
- **Two fixed slots:** `egypt` and `global`. Config sets each slot's adapter: `simulated`, `disabled`, or later a real provider's name. **`simulated` needs `SIMULATIONS_ENABLED=true`**, the one switch for every simulator, which is off by default and refused in production; with it off an unset slot is `disabled`, so production runs with `disabled` until a provider is integrated; a disabled slot refuses to start payments (`payments_unavailable`) and the rest of the app works.
- **The simulator is a function, not a page:** it confirms at once and returns a fake saved card (`test`, with the slot's country). Tests set it to fail, stay pending or report a foreign card.
- **Events:** each provider has its own endpoint, `POST /v1/payments/events/{provider}`, with its own signature check. The simulator signs its events too, so tests go through the same path. Events are matched to the payment by provider and payment id, and each provider event id is handled once.

### Records

- **`payments` are append-only:** the account, subscription and period, slot, provider and its payment id, kind (`charge` or `refund`), amount (integer, smallest unit) and currency, status (`pending`, `succeeded`, `failed`), the card's brand, last four digits and country as the provider reports them, `simulated` (yes or no), and dates. A refund is a new row pointing at the payment it refunds.
- **Saved card:** one per account and slot: the provider's token, brand, last four, country. Never card numbers. Replaced when the owner pays with a new card.
- **Receipts** are views of succeeded payments: a number (sequential per year), date, package and period, amount and currency, the region's VAT note (part A), and **TEST: no money was taken** on simulated ones.
- On account deletion (plan 01, part C) personal details are removed from payments; the records stay.

### Rules

- **Pending never activates.** Only a confirmed payment moves a subscription to `active`.
- **Reconciliation:** a job asks the provider (`getPayment`) about any payment pending for 30 minutes, so a lost event never leaves a subscription stuck.
- **Card country check:** on an `egypt` payment, a card the provider reports as issued outside Egypt is refused (`card_region_mismatch`): the payment is voided (refunded in full through the same adapter), marked failed, and the card is not saved. The owner can ask support to move the account to the global region. Checked when a card is first used; renewals reuse a checked card. A real gateway should authorize before capturing, so nothing is taken (see `docs/later-decisions.md`).
- **Billing country** is changed only by staff, with a reason; it takes effect at the next renewal.
- **Money never mixes:** reports show totals per currency; nothing converts.
- **Cards only** for now; wallets come with a chosen gateway.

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
- A lost chargeback (reported by a provider's event) cancels the same way, recorded as a refund row.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/accounts/{accountId}/billing` (package, period, renewal date, state) | members of the account; actions for the owner | not a member: home |
| dashboard | `/accounts/{accountId}/billing/plans` (choose package and period, subscribe or schedule a change) | the owner | others: `/accounts/{accountId}/billing` |
| dashboard | `/accounts/{accountId}/billing/payments` and `…/payments/{paymentId}` (receipt, Request a refund) | the owner | others: `/accounts/{accountId}/billing` |
| admin | `/billing/payments` (the billing numbers, then all payments, by slot and state) | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/billing/refunds` (requests waiting first) and `/billing/refunds/{requestId}` | staff, `admin` | as above |
| admin | `/accounts/{accountId}` (part D page) gains a Billing section: subscription, periods, payments, saved cards, refund requests, billing country | staff, `admin` | as part D |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/subscription` | `subscriptions_get` | members |
| `POST /v1/accounts/{accountId}/subscription` | `subscriptions_start` | owner |
| `PUT /v1/accounts/{accountId}/subscription/scheduled-change` | `subscriptions_scheduleChange` | owner |
| `DELETE /v1/accounts/{accountId}/subscription/scheduled-change` | `subscriptions_clearScheduledChange` | owner |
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
| `PUT /v1/admin/customer-accounts/{accountId}/billing-country` | `customerAccounts_setBillingCountry` | staff, `admin` |

The account's billing is its own call (`customerAccounts_getBilling`), so the part D account page loads without it. `auth_me` adds, on each account, its subscription's state and package key, so the dashboard knows what to show without another call. `subscriptions_get` also says whether new subscriptions are open, whether the region can take payments, and whether its slot is the simulator (the plan page labels the payment "test" before it is made).

## Actions

```mermaid
flowchart LR
    billing["/accounts/{id}/billing"] -- "Choose a plan (owner)" --> plans["…/billing/plans"]
    plans -- "Subscribe: confirm dialog" --> active[active, test receipt]
    billing -- "Change plan: confirm" --> scheduled[scheduled for renewal]
    billing -- "Cancel at period end: confirm" --> ending[ends on date]
    ending -- Resume --> billing
    payments["…/billing/payments/{id}"] -- "Request a refund: reason" --> requested
    queue["admin /billing/refunds/{id}"] -- "Approve: amount" --> refunded
    queue -- "Refuse: reason" --> refused
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Subscribe | `…/billing/plans`, pick package and period (each period with its discount), confirm dialog (price, region, VAT note, "test payment"); owner | `subscriptions_start` | waits; dialog cannot close | active, receipt; `subscriptions_closed`, `subscription_exists`, `package_unavailable` (not active, or period not sold in the region), `card_region_mismatch`, `payment_failed`, `payments_unavailable` |
| Change plan | `…/billing/plans` while active, confirm; owner | `subscriptions_scheduleChange` | waits | "From {date}: {package}, {period}"; `package_unavailable`, `subscription_state_invalid` |
| Undo a change | `…/billing`, scheduled change row; owner | `subscriptions_clearScheduledChange` | waits | cleared |
| Cancel at period end | `…/billing`, confirm (what ends, and when); owner | `subscriptions_cancel` | waits | "Ends on {date}"; `subscription_state_invalid` |
| Resume | `…/billing`; owner | `subscriptions_resume` | waits | renews again |
| Read receipts | `…/billing/payments`; owner | `payments_list`, `payments_get` | loading rows | list, receipt with the VAT note and the test label |
| Request a refund | receipt, dialog: reason; owner | `refunds_request` | waits; dialog cannot close | "We received your request"; `refund_request_open` |
| Decide a refund | admin `/billing/refunds/{id}`, Approve (amount) or Refuse (reason) dialog; `admin` | `refundRequests_approve` / `_refuse` | waits; dialog cannot close | refunded (subscription canceled) or refused, owner emailed; `refund_too_large`, `conflict` (already decided), `payments_unavailable` |
| Change billing country | admin `/accounts/{id}`, dialog: country, reason; `admin` | `customerAccounts_setBillingCountry` | waits | takes effect at the next renewal; `validation_failed` |
| Watch payments | admin `/billing/payments`, slot and state filters, pages; `admin` | `billingOverview_get`, `adminPayments_list` | loading rows | numbers, then payments newest first |

## Rules and edge cases

- **The owner pays.** Admins and members see the package, its state and renewal date; every write and the payments are the owner's (`forbidden` for others).
- **Suspended accounts** (plan 01, part D) can still see billing, pay and subscribe, so a payment problem can be fixed; renewals keep charging. Suspension never changes the subscription. Billing routes open during a suspension (`@WhenSuspended()`), not during a deletion.
- **An account being deleted** cancels its subscription at once with no refund (plan 01, part C); billing writes are refused (`account_pending_deletion`), receipts stay readable until the purge.
- **Double submit:** starting a subscription while one is live is refused (`subscription_exists`); the start call is idempotent per request.
- **Webhook security:** the event endpoints skip session and CSRF, and are protected by the provider's signature, a size limit and the event-id rule.
- **Simulated money is labelled** "test" in the dashboard, the admin, receipts, emails and logs.
- **Logs** hold ids, provider, slot, amounts and outcomes; never card data, tokens or personal details.
- **Arabic:** every dashboard page, error and email exists in English and Arabic; amounts and dates are formatted in the reader's language. The admin is English only.

## Admin controls

- **Flag `customer_subscriptions`** (off by default): off, starting a subscription answers `subscriptions_closed`; existing subscriptions keep renewing.
- **Kill switch per slot:** set a slot's provider to `disabled` (config); paying in that region is refused (`payments_unavailable`) and the plan page says so.
- **Monitoring** (top of `/billing/payments`, per day for 30 days): subscriptions started, renewed, past due and canceled; payments succeeded and failed per slot; refunds requested and decided; revenue **per currency**, marked when it includes test payments; live counts by state; payments pending over 30 minutes; refund requests waiting; when the renewal and reconciliation jobs last ran.
- **Recovery:** stuck payments are reconciled every 10 minutes and failed after 24 hours; past-due subscriptions retry on their own. Refunds are decided by hand from `/billing/refunds`.

## Audit and log events

- **Audit:** `refund_request.approved` (staff; amount), `refund_request.refused` (staff), `account.billing_country_changed` (staff; before, after, reason). Subscriptions and payments are their own append-only history.
- **Log:** `payments.checkout_started`, `payments.confirmed`, `payments.failed`, `payments.event_received`, `payments.event_refused`, `payments.event_duplicate`, `payments.reconciled`, `subscriptions.activated`, `subscriptions.renewed`, `subscriptions.past_due`, `subscriptions.canceled`, `refunds.requested`, `refunds.decided`.

## Emails (to the owner, English and Arabic)

| Email | When |
| --- | --- |
| Subscription started, with the receipt | first payment confirmed |
| Renewal coming with a different price or limits | 7 days before |
| Renewal coming that charges a slot ([renewing-lines.md](renewing-lines.md)): the list instead | 7 days before |
| Subscription ending (package archived, no replacement) | 7 days before |
| Payment received, with the receipt | each renewal |
| Payment failed, retrying on {date} | each failed renewal charge |
| Subscription canceled | at the end, or at once (refund, chargeback, last retry failed) |
| Refund request received, refunded ({amount}), refused | at each step |

## Decided

Agreed 2026-12-12:

1. The owner pays; admins and members see the plan read-only.
2. Until a provider is integrated, a simulated function confirms every payment at once and activates the package directly.
3. Two provider slots: Egypt (EGP) and global (USD).
4. Refunds by request only; staff decide the amount by hand. No calculated or automatic refunds for now.
5. Cards only for now.
6. Subscriptions come before the trial and limits (part B).
7. A suspended account can still see billing, pay and subscribe; renewals keep charging.
8. Receipts are numbered in sequence per year, for now; legal invoices are reviewed before real money.
9. The owner is emailed 7 days before a renewal whose price or limits change. A renewal that charges a slot is one payment for the plan and the slots, and is always announced with its list ([renewing-lines.md](renewing-lines.md)). A first purchase can include slots the same way, and when it is confirmed workspaces beyond what was paid for are locked.
10. The plan page shows each period's discount, as on the landing (part A).

## Open questions

- **Legal invoices:** Egyptian e-invoicing and other invoice rules are not covered by the receipt numbering; confirm with an accountant before real money, and change the numbering then if needed.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Part A, which sets the prices charged here: [packages-and-prices.md](packages-and-prices.md)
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
  apps/api/src/modules/customer/billing/**
  !apps/api/src/modules/customer/billing/features/add-ons/**
  !apps/api/src/modules/customer/billing/features/lines/**
  !apps/api/src/modules/customer/billing/features/gift-notices/**
  !apps/api/src/modules/customer/billing/features/usage/**
  !apps/api/src/modules/customer/billing/features/plan-request/**
  apps/api/src/modules/admin/billing/**
  !apps/api/src/modules/admin/billing/features/account-limits/**
  apps/admin/src/modules/billing/**
  !apps/admin/src/modules/billing/features/account-limits/**
  !apps/admin/src/modules/billing/features/account-lines/**
  apps/dashboard/src/modules/billing/**
  !apps/dashboard/src/modules/billing/features/overview/add-ons.section.tsx
  !apps/dashboard/src/modules/billing/features/overview/buy-add-on.*
  !apps/dashboard/src/modules/billing/features/overview/use-add-ons.ts
  !apps/dashboard/src/modules/billing/features/overview/use-buy-add-on.ts
  !apps/dashboard/src/modules/billing/features/overview/usage-list.tsx
  !apps/dashboard/src/modules/billing/shared/use-add-on-text.ts
  !apps/dashboard/src/modules/billing/shared/use-line-text.ts
  !apps/dashboard/src/modules/billing/features/lines/**
  apps/api/test/integration/subscriptions-and-payments.int-spec.ts
  apps/dashboard/e2e/billing.spec.ts
uses:
  core/accounts: who is a member of the account or workspace, and with which role
  core/auth: the signed-in person who acts
  core/notifications: receipts, failed-payment and renewal emails
  core/entitlements: a paid period sets the limits and the credits; a first payment ends the trial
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
| `account-billing/account-billing.section.tsx` | An account's billing on its admin page: subscription, periods, payments, saved cards and the billing country. |
| `account-billing/billing-country.dialog.tsx` | Staff change an account's billing country, with a reason. UI only; see useBillingCountry. |
| `account-billing/billing-country.schema.ts` | Pure rules, the same as the API's: a two-letter country code and a reason for the audit record. |
| `account-billing/use-billing-country.ts` | Changing the billing country: audited, and prices follow at the next renewal. Waits for the API. |
| `payments/billing-overview.tsx` | The numbers to watch: subscriptions by state, stuck payments, open refunds, revenue per currency, and the jobs' last runs. |
| `payments/payments.page.tsx` | Every payment and refund, newest first, filtered by slot and state, under the billing numbers. Staff admins only. |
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
| `test-data.ts` | Test data for the billing module's tests. No real names or prices. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `payments.prisma` | Subscriptions and payments (docs/features/billing/subscriptions-and-payments.md, part C). |

**`apps/api/src/infra/providers/payments/`**

| File | What it is for |
| --- | --- |
| `payment-provider.port.ts` | Taking payments, in our words (plans/04; docs/features/billing/subscriptions-and-payments.md). Modules inject PAYMENT_SLOTS and import only this file. |
| `payment-provider.registry.ts` | Fills each slot from config. A simulator needs SIMULATIONS_ENABLED, which production refuses. |

**`apps/api/src/infra/providers/payments/adapters/`**

| File | What it is for |
| --- | --- |
| `simulated-payments.adapter.ts` | Takes no money: a function, not a page (subscriptions-and-payments.md, The port and its slots). Confirms every payment at once unless a test queued another outcome with `willAnswer`. |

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
| `billing-records.ts` | Reading payments and billing facts: the owner's receipts, and staff's lists and numbers. | `Account` |
| `billing-rules.ts` | Billing rules with no database (docs/features/billing/subscriptions-and-payments.md). The subscription service applies them; each is tested on its own. |  |
| `billing-views.ts` | How a subscription is read for its views: its packages' current names and its latest period. |  |
| `billing.dto.ts` | Slots bought with the plan in a first purchase (renewing-lines.md). |  |
| `billing.events.ts` | Log event names for subscriptions and payments (backend-logging skill). Ids, provider, slot, amounts and outcomes only. |  |
| `errors.ts` | The refusals of billing, each with its `errorCode`. |  |
| `subscriptions.ts` | Subscriptions (subscriptions-and-payments.md). | `Subscription`, `SubscriptionLine`, `SubscriptionPeriod`, `Workspace` |

**`apps/api/src/modules/core/billing/domain/payments/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `payment-events.ts` | What providers tell us (subscriptions-and-payments.md, The port and its slots): signed events, each handled once, and the reconciliation job for events that never came. | `PaymentEventReceipt` |
| `payments.ts` | Payment rows and the slot adapters (subscriptions-and-payments.md, Payments). Rows are append-only: a pending row settles once, to succeeded or failed, and never changes again. | `Payment`, `SavedCard` |
| `refunds.ts` | Refunds by request only (subscriptions-and-payments.md, Refunds): the owner asks, staff decide the amount by hand. Nothing is refunded by itself, and no amount is worked out. | `RefundRequest` |

**`apps/api/src/modules/core/billing/jobs/`**

| File | What it is for |
| --- | --- |
| `reconcile-payments.processor.ts` | Asks providers about payments pending for over 30 minutes, every 10 minutes (Rules, Reconciliation). |
| `renewals.processor.ts` | Renews, retries and ends subscriptions, and sends 7-day notices, once a day (subscriptions-and-payments.md, Renewals). |

**`apps/api/src/modules/customer/billing/`**

| File | What it is for |
| --- | --- |
| `billing.module.ts` | Dashboard routes for the plan, payments, usage, add-ons and renewing lines, and the payment provider's events. |

**`apps/api/src/modules/customer/billing/features/`**

| File | What it is for |
| --- | --- |
| `payment-events/payment-events.controller.ts` | Payment providers tell us about payments (subscriptions-and-payments.md, The port and its slots). |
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
| `overview/billing.page.tsx` | The account's plan: package, period, renewal and state. Everyone in the account reads it; only the owner acts. |
| `overview/cancel-plan.dialog.tsx` | Cancel at period end: says what ends and when, then waits for the API. UI only. |
| `overview/use-billing-overview.ts` | The account's plan and usage, and the owner's changes to it: cancel, resume, undo a scheduled change. Each waits for the API. |
| `payments/payments.page.tsx` | Every payment and refund of the account, newest first, each opening its receipt. The owner only. |
| `plans/first-purchase.rules.ts` | The request for a package, a period and the extras. Nothing extra is sent when none was chosen. |
| `plans/plans.page.tsx` | Choosing a package and period, at the account's region prices (the API picks the region). With a live plan, a choice switches at renewal. |
| `plans/subscribe.dialog.tsx` | Confirms the price and period before paying, or before switching at renewal. Cannot close while it waits. |
| `plans/use-first-purchase.ts` | What a first purchase comes to (billing/renewing-lines.md): the plan and the slots the owner adds, as the API quotes it, and which workspaces keep their place. Asked only while the dialog is open. |
| `plans/use-plans.ts` | The packages on sale in the account's region, and the period being looked at. No markup. |
| `plans/use-subscribe.ts` | Subscribing, or switching at the next renewal when a plan is live. Waits for the API. |
| `receipt/receipt.page.tsx` | One payment's receipt, with the region's VAT note and the test label. The owner only. |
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
| `core/entitlements` | a paid period sets the limits and the credits; a first payment ends the trial | `AccountAddOnDto`, `BOUGHT_ADD_ON_FEATURES`, `BoughtAddOnFeature`, `Credits`, `Trials` |
| `core/flags` | `customer_subscriptions` turns subscribing on | `FeatureFlags` |
| `core/notifications` | receipts, failed-payment and renewal emails | `EmailMessage`, `Notifications` |

**Tests**

- `apps/admin/src/modules/billing/features/account-billing/billing-country.dialog.test.tsx`
- `apps/admin/src/modules/billing/features/refund-detail/refund-detail.page.test.tsx`
- `apps/api/src/infra/providers/payments/adapters/simulated-payments.adapter.spec.ts`
- `apps/api/src/modules/core/billing/domain/billing-rules.spec.ts`
- `apps/api/test/integration/subscriptions-and-payments.int-spec.ts`
- `apps/dashboard/e2e/billing.spec.ts`
- `apps/dashboard/src/modules/billing/features/overview/add-ons.section.test.tsx`
- `apps/dashboard/src/modules/billing/features/overview/billing.page.test.tsx`
- `apps/dashboard/src/modules/billing/features/plans/first-purchase.rules.test.ts`
- `apps/dashboard/src/modules/billing/features/plans/plans.page.test.tsx`
- `apps/dashboard/src/modules/billing/features/receipt/receipt.page.test.tsx`
- `apps/dashboard/src/modules/billing/features/refund/refund.dialog.test.tsx`
<!-- /code-map -->
