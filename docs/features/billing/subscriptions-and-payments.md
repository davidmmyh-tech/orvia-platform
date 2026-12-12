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

The account's billing is its own call (`customerAccounts_getBilling`), so the part D account page loads without it. `auth_me` adds, on each account, its region and its subscription's state and package key, so the dashboard knows what to show without another call. `subscriptions_get` also says whether new subscriptions are open, whether the region can take payments, and whether its slot is the simulator (the plan page labels the payment "test" before it is made).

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
9. The owner is emailed 7 days before a renewal whose price or limits change.
10. The plan page shows each period's discount, as on the landing (part A).

## Open questions

- **Legal invoices:** Egyptian e-invoicing and other invoice rules are not covered by the receipt numbering; confirm with an accountant before real money, and change the numbering then if needed.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Part A, which sets the prices charged here: [packages-and-prices.md](packages-and-prices.md)
- Provider research: `plans/payment-providers.md` (local); provider layout: `plans/04-provider-structure.md` (local)
