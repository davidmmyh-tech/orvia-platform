# Add-ons and AI credits (billing, part D)

**Apps:** api, dashboard, admin
**Status:** built (2026-12-13), buying behind the flag `add_ons` (off)

## Purpose

An owner can buy more than the plan gives: extra people, extra workspaces, or a pack of AI credits, paid like a subscription and theirs for good. Every account gets AI credits to spend: a monthly allowance from its plan or trial, reset each month, plus the packs it bought, which never expire. Credits pay for AI work at its real cost ([ai-and-chat.md](../ai-and-chat.md), Cost).

## Main flow: buying an add-on

```mermaid
flowchart TD
    U[Usage row at its limit] --> A{Owner, add-on price in the region, feature limited?}
    A -- no --> X[no Add more]
    A -- yes --> D[Add more: quantity, price]
    D --> P[pay: payment purpose add_on]
    P -- confirmed --> G[add-on saved for good]
    G --> L[limit = plan or trial + add-ons + override]
    G --> C[credit pack: pack balance + size]
    P -- failed --> F[nothing added, try again]
```

- **Prices are shared by all packages**, per region (EGP for `egypt`, USD for `global`), set by staff: a price per extra person, per extra workspace, and per credit pack with its size (the same size in both regions). A feature without a price in the account's region shows no **Add more**.
- **Only when the feature is limited** for the account: never on an unlimited feature, nor when the account has no plan (it chooses a plan first).
- **Only the owner buys**, in the account's region, at the price in force then; later price changes never touch it.
- **For good:** extra people and workspaces add to whatever the plan allows (3 workspaces + 2 bought = 5), across renewals, package changes and cancellations. While the account has no plan they wait, unused, and count again when it subscribes. They end only when the account is deleted, or a refund removes them.
- **Lower limits never delete anything** (as part B): a refunded add-on leaves the account above its limit; it keeps everything and cannot add more until it is under it.

## AI credits

```mermaid
stateDiagram-v2
    [*] --> monthly: period or trial starts (allowance set)
    monthly --> monthly: each month on the start day: reset to the allowance (plus rollover, up to its cap)
    monthly --> packs: monthly balance at 0, spending goes on to packs
    packs --> [*]: both at 0, new AI work refused
```

- **Two balances:** the monthly balance and the pack balance. Spending takes from the monthly balance first, then from packs.
- **Monthly allowance:** the `aiCredits` of the current period's locked limits, or of the trial. Unlimited: nothing is counted against it, but every use is still recorded.
- **The monthly reset** sets the monthly balance to the allowance (it does not add), on the same day of the month as the subscription or trial started (the last day in shorter months), also on 3, 6 and 12-month billing. A daily job finds the accounts due. With rollover on, unused monthly credits carry into the next month, at most the package's cap. Packs are never touched by the reset.
- **One record of every change:** an append-only credit ledger, per account: resets, rollover, packs bought, spending (with the provider's token counts once AI work exists), packs removed by a refund. The balances are always what the ledger adds up to.
- **Spending is checked and recorded at once**, locking the account's balance row, so two AI calls at once cannot both pass the last credit. An AI action holds the most it may cost before it runs and settles its real cost after, giving the rest back to packs first ([ai-and-chat.md](../ai-and-chat.md), Cost).
- **At 0:** new AI work is refused (`credits_exhausted`); work already running finishes. The owner can buy a pack.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/accounts/{accountId}/billing`: credits (monthly and packs, next reset), add-ons bought, **Add more** on limited rows. `?buy=users\|workspaces\|aiCredits` opens that add-on's dialog | members; buying: owner | not a member: home |
| dashboard | every signed-in page: the top bar shows the current account's AI credits left | members | |
| dashboard | `/accounts/{accountId}/billing/payments`: add-on payments listed with the others | owner | as part C |
| admin | `/packages/add-ons`: add-on prices per region, and the pack size | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/accounts/{accountId}` Plan limits section gains add-ons, credit balances and the ledger | staff, `admin` | as part B |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/add-ons` | `addOns_list` | members |
| `POST /v1/accounts/{accountId}/add-ons` | `addOns_buy` | owner |
| `GET /v1/admin/add-on-prices` | `addOnPrices_get` | staff, `admin` |
| `PUT /v1/admin/add-on-prices` | `addOnPrices_update` | staff, `admin` |
| `GET /v1/admin/customer-accounts/{accountId}/credit-ledger` | `customerAccounts_listCreditLedger` | staff, `admin` |

`addOns_list` returns what the account bought and what it can buy in its region. `usage_get` adds the two credit balances and the next reset. `customerAccounts_getLimits` adds the add-ons and balances. Buying pays through the payment port as part C does (`add_on` purpose), with the same pending, confirmed and failed outcomes and the "test" label on the simulator.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Add more | billing page, "Add to your plan" (shown while `add_ons` is on and a price is set) → dialog: quantity, total, pay; owner | `addOns_buy` | waits | added, usage updates; `add_on_unavailable`, `plan_required`, `payment_failed`, `add_ons_closed` |
| See credits | billing page, stat cards, with a line that each action uses credits for what it costs; and the top bar ("AI credits: 820", a tooltip splits month and packs); members | `usage_get`, `auth_me` | loading | "320 left of 500", resets on its day; packs, which never expire. In the top bar the owner opens credit packs (`?buy=aiCredits`), others billing |
| Buy more | at a limit, where the add button was (trial-and-limits.md); owner | none: billing with the dialog open | none | as Add more |
| Set add-on prices | admin `/packages/add-ons`, one Prices section (each feature in both regions, and the pack size) from a locked summary; `admin` | `addOnPrices_update` | waits | saved, applies to purchases from now; `validation_failed`, `conflict` |
| Read the credit ledger | admin account page, "Show the credit ledger", then "Load older entries"; `admin` | `customerAccounts_listCreditLedger` | loading rows | every change, newest first, 100 at a time |

A refund of an add-on payment (part C's request and staff decision) removes the add-on: for a credit pack, the part not yet spent.

## Rules and edge cases

- **Checked in the API only**: buying, and spending credits. The UI may hide **Add more**; the API decides.
- **Quantity** is a whole number from 1 to a cap in code, priced as quantity × the unit price, in one payment.
- **Trials** get the trial's monthly allowance, reset on the trial's start day; no rollover. A first payment replaces it with the plan's allowance at once.
- **No plan:** the monthly balance is 0 and is not reset; packs stay and are usable again once the account subscribes.
- **A package change at renewal** applies the new allowance from that renewal's reset.
- **Overrides** (part B) can replace the monthly allowance for one account; they never touch packs.
- **Gifts from staff** ([gifts.md](gifts.md)) add on top the same way, and gifted credits join the pack balance. Unlike add-ons, they also work while the account has no plan.
- **Add-ons add on top** of the limit in force, an override included. They count only while the account has a plan.
- **Arabic:** the billing page, the dialog, errors and receipts in English and Arabic.

## Admin controls

- **Flag `add_ons`** (off by default): off, nothing can be bought; add-ons already bought keep counting. The kill switch for add-on payments.
- **Credits are always enforced**, like limits: with none left, new AI work is refused (`credits_exhausted`); with no plan, `plan_required`.
- **Monitoring** (on `/packages/add-ons`): add-ons bought in the last 30 days per feature and region, totals per currency (never summed across currencies), credits spent per day, accounts at 0 credits.

## Audit and log events

- **Audit:** `add_on_prices.updated` (before, after). Purchases and refunds keep their own payment records.
- **Log:** `add_ons.bought`, `add_ons.removed` (refund), `credits.reset` (job summary: accounts, failures), `credits.spent` and `credits.refused` (account, amount, reason), `credits.pack_removed`.

## Decided

From plan 05 (2026-12-12): add-on prices shared by all packages and set per region; bought by the owner, for good; credit packs never expire and are spent after the monthly balance; the monthly balance resets (never adds) on the start day, with optional rollover up to a cap; credits charged by each action's real cost (plan 06); spending checked and recorded together; refunds remove the add-on.

## Open questions

None. Agreed 2026-12-13: credits are built now (balances, reset, ledger, spending service), with no caller until AI work exists; several of an add-on in one purchase; the global daily AI usage cap and its staff alert come with the AI plan ([later-decisions](../../later-decisions.md)). Buying ships behind `add_ons`, off by default.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Limits, trial and overrides: [trial-and-limits.md](trial-and-limits.md)
- Payments and refunds: [subscriptions-and-payments.md](subscriptions-and-payments.md)
