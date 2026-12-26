# Add-ons and AI credits (billing, part D)

**Apps:** api, dashboard, admin
**Status:** built (2026-12-13), buying behind the flag `add_ons` (off)

## Purpose

An owner can buy more than the plan gives: extra people, or a pack of AI credits, paid like a subscription and theirs for good. An extra workspace is not an add-on: it is a renewing line ([renewing-lines.md](renewing-lines.md), decided 2026-12-18), and so are extra credits every month, sold in blocks beside the plan (same doc, decided 2026-12-26). A pack is bought once, and the apps say "once" beside it. Every account gets AI credits to spend: a monthly allowance from its plan, reset each month, plus the packs it bought and the free credits it was given at activation, which never expire ([free-account.md](free-account.md)). Credits pay for AI work at its real cost ([ai-and-chat.md](../ai-and-chat.md), Cost).

## Main flow: buying an add-on

```mermaid
flowchart TD
    U[Usage row at its limit] --> A{Owner, add-on price set, feature limited?}
    A -- no --> X[no Add more]
    A -- yes --> D[Add more: quantity, price]
    D --> P[pay: payment purpose add_on]
    P -- confirmed --> G[add-on saved for good]
    G --> L[limit = plan + add-ons + override]
    G --> C[credit pack: pack balance + size]
    P -- failed --> F[nothing added, try again]
```

- **Prices are shared by all packages**, in EGP, set by staff: a price per extra person, and per credit pack with its size. A feature without a price shows no **Add more**.
- **Only when the feature is limited** for the account: never on an unlimited feature, nor bought while the account has no plan (it chooses a plan first).
- **Only the owner buys**, at the price in force then; later price changes never touch it.
- **For good:** extra people add to whatever the plan allows (3 people + 2 bought = 5), across renewals, package changes and cancellations. They count with no plan too (decided 2026-12-15: people never expire). They end only when the account is deleted, or a refund removes them.
- **A workspace bought once, before 2026-12-18,** stays in the list and on its payment as history and no longer adds to the limit (owner, 2026-12-18).
- **Lower limits never delete anything** (as part B): a refunded add-on leaves the account above its limit; it keeps everything and cannot add more until it is under it.

## AI credits

```mermaid
stateDiagram-v2
    [*] --> monthly: a paid period starts (allowance set)
    monthly --> monthly: each month on the start day: reset to the allowance (plus rollover, up to its cap)
    monthly --> packs: monthly balance at 0, spending goes on to packs
    packs --> [*]: both at 0, new AI work refused
```

- **Two balances:** the monthly balance and the pack balance. Spending takes from the monthly balance first, then from packs.
- **Monthly allowance:** the `aiCredits` of the current period's locked limits, plus the plan's blocks of extra monthly credits (renewing-lines.md). They are one allowance: one reset, one rollover, one cap, the package's. Unlimited: nothing is counted against it, but every use is still recorded.
- **The monthly reset** sets the monthly balance to the allowance (it does not add), on the same day of the month as the subscription started (the last day in shorter months), also on 3, 6 and 12-month billing. An hourly job finds the accounts due. With rollover on, unused monthly credits carry into the next month, at most the package's cap. Packs are never touched by the reset. When a new paid period starts after its first month was already granted at the old allowance (the hourly job can come before the daily renewal), the difference is settled then, never below zero (`Credits.renewCycle`), so a period always opens with the credits it was paid for.
- **One record of every change:** an append-only credit ledger, per account: resets, rollover, the free credits given (`free_given`), packs bought, gifts given and taken back, spending (a hold before each AI action and what it settled at, with its cost and the provider's token counts), packs removed by a refund. The balances are always what the ledger adds up to.
- **Spending is checked and recorded at once**, locking the account's balance row, so two AI calls at once cannot both pass the last credit. An AI action holds the most it may cost before it runs and settles its real cost after, giving the rest back to packs first ([ai-and-chat.md](../ai-and-chat.md), Cost).
- **At 0:** new AI work is refused (`credits_exhausted`); work already running finishes. The owner can buy a pack.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/accounts/{accountId}/billing`: credits (monthly and packs, next reset), add-ons bought, **Add more** on limited rows. `?buy=users\|aiCredits` opens that add-on's dialog | members; buying: owner | not a member: home |
| dashboard | every signed-in page: the top bar's usage button shows the current account's AI credits left ([free-account.md](free-account.md)) | members | |
| dashboard | `/accounts/{accountId}/billing/payments`: add-on payments listed with the others | owner | as part C |
| admin | `/packages/add-ons`: add-on prices, and the sizes of a pack and of a monthly block | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/accounts/{accountId}` Plan limits section gains add-ons, credit balances and the ledger | staff, `admin` | as part B |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/add-ons` | `addOns_list` | members |
| `POST /v1/accounts/{accountId}/add-ons` | `addOns_buy` | owner |
| `GET /v1/admin/add-on-prices` | `addOnPrices_get` | staff, `admin` |
| `PUT /v1/admin/add-on-prices` | `addOnPrices_update` | staff, `admin` |
| `GET /v1/admin/customer-accounts/{accountId}/credit-ledger` | `customerAccounts_listCreditLedger` | staff, `admin` |

`addOns_list` returns what the account bought and what it can buy. `usage_get` adds the two credit balances and the next reset. `customerAccounts_getLimits` adds the add-ons and balances. Buying pays through the payment port as part C does (`add_on` purpose), with the same pending, confirmed and failed outcomes and the "test" label on the simulator.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Add more | billing page, "Add to your plan" (shown while `add_ons` is on and a price is set) → dialog: quantity, total, pay; owner | `addOns_buy` | waits; with a real provider, its page | added, usage updates, the owner is emailed the receipt (`add_on_bought`); `add_on_unavailable` (no plan, unlimited for the account, or not sold), `payment_failed`, `payments_unavailable`, `add_ons_closed` |
| See credits | billing page, stat cards, with a line that each action uses credits for what it costs; and the top bar's usage button ("AI credits: 820", its panel splits month and packs); members | `usage_get`, `auth_me` | loading | "320 left of 500", resets on its day; packs, which never expire. In the usage panel the owner buys credit packs (`?buy=aiCredits`) while packs are on sale to the account, and otherwise opens billing, as an admin does; a member has neither; no credits left marks the button |
| Buy more | at a limit, where the add button was (free-account.md); owner | none: billing with the dialog open; for a workspace, the customise page ([customize-a-plan.md](customize-a-plan.md)) | none | as Add more |
| Set add-on prices | admin `/packages/add-ons`, one Prices section (each feature's price, and the pack size) from a locked summary; `admin` | `addOnPrices_update` | waits | saved, applies to purchases from now; `validation_failed`, `conflict` |
| Read the credit ledger | admin account page, "Show the credit ledger", then "Load older entries"; `admin` | `customerAccounts_listCreditLedger` | loading rows | every change, newest first, 100 at a time |

A refund of an add-on payment (part C's request and staff decision) removes the add-on: for a credit pack, the part not yet spent.

## Rules and edge cases

- **Checked in the API only**: buying, and spending credits. The UI may hide **Add more**; the API decides.
- **Quantity** is a whole number from 1 to a cap in code, priced as quantity × the unit price, in one payment.
- **The free account** (no trial since 2026-12-21, [free-account.md](free-account.md)) has no monthly allowance: the free credits staff set are given once, at activation, into the pack balance (ledger `free_given`), never renewed and never expiring. A first payment adds the plan's allowance; the free credits left stay.
- **No plan:** the monthly balance is 0 and is not reset. Packs, the free credits and given credits never expire, so they stay spendable (decided 2026-12-15).
- **A package change at renewal** applies the new allowance from that renewal's reset.
- **Overrides** (part B) can replace the monthly allowance for one account; they never touch packs.
- **Running low** (2026-12-26): the account's credits answer `low`, and the owner is offered a pack or more every month: [customize-a-plan.md](customize-a-plan.md), Low credits.
- **Gifts from staff** ([gifts.md](gifts.md)) add on top the same way, and gifted credits join the pack balance.
- **Add-ons add on top** of the limit in force, an override included. They count with no plan too.
- **Arabic:** the billing page, the dialog, errors and receipts in English and Arabic.

## Admin controls

- **Flag `add_ons`** (off by default): off, nothing can be bought; add-ons already bought keep counting. The kill switch for add-on payments.
- **Credits are always enforced**, like limits: with none left, new AI work is refused with `credits_exhausted`, with a plan or with none (decided 2026-12-23: an account with no plan has credits of its own, so running short is said as that, never as needing a plan).
- **Monitoring** (on `/packages/add-ons`): add-ons bought in the last 30 days per feature, totals in EGP, credits spent and AI work refused for credits (each a 30-day total; the API answers them per day), accounts at 0 credits; and the lines' numbers (renewing-lines.md).

## Audit and log events

- **Audit:** `add_on_prices.updated` (before, after). Purchases and refunds keep their own payment records.
- **Log:** `add_ons.started`, `add_ons.bought`, `add_ons.failed`, `add_ons.removed` (refund), `packages.add_on_prices_saved`, `credits.reset` (one account's reset), `credits.job_ran` (job summary: accounts, failures) and `credits.job_failed`, `credits.spent` and `credits.refused` (account, amount, reason), `credits.pack_bought`, `credits.pack_removed`.

## Decided

From plan 05 (2026-12-12): add-on prices shared by all packages and set per region (one EGP list since plan 14, 2026-12-20); bought by the owner, for good; credit packs never expire and are spent after the monthly balance; the monthly balance resets (never adds) on the start day, with optional rollover up to a cap; credits charged by each action's real cost (plan 06); spending checked and recorded together; refunds remove the add-on.

## Open questions

None. Agreed 2026-12-13: credits were built first (balances, reset, ledger, spending service) and AI work has spent them since plan 06; several of an add-on in one purchase (up to 100); the global daily AI usage cap and its staff alert come with the AI plan ([later-decisions](../../later-decisions.md)). Buying ships behind `add_ons`, off by default.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- The free account, limits and overrides: [free-account.md](free-account.md)
- Payments and refunds: [subscriptions-and-payments.md](subscriptions-and-payments.md)

## Code map

<!-- code-map
start: apps/api/src/modules/core/entitlements/domain/credits.ts
files:
  apps/api/src/modules/core/billing/domain/add-ons/**
  apps/api/src/modules/core/entitlements/domain/credit*
  apps/api/src/modules/core/entitlements/jobs/credit-resets.processor.ts
  apps/api/src/modules/core/packages/domain/add-on-prices*
  apps/api/src/modules/customer/billing/features/add-ons/**
  apps/api/src/modules/admin/packages/features/add-on-prices/**
  apps/admin/src/modules/packages/features/add-on-prices/**
  apps/dashboard/src/modules/billing/features/overview/add-ons.section.tsx
  apps/dashboard/src/modules/billing/features/overview/buy-add-on.*
  apps/dashboard/src/modules/billing/features/overview/use-add-ons.ts
  apps/dashboard/src/modules/billing/features/overview/use-buy-add-on.ts
  apps/dashboard/src/modules/billing/shared/use-add-on-text.ts
  apps/dashboard/src/lib/add-ons-query.ts
  apps/api/test/integration/add-ons-and-credits.int-spec.ts
uses:
  providers/payments: what a payment for a pack ended as
  core/flags: `add_ons` turns buying packs on
  core/accounts: who is a member of the account or workspace, and with which role
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/entitlements/domain/credits.ts`. AI credits (add-ons-and-credits.md): the monthly balance and packs, and the ledger that records every change.

**`apps/admin/src/modules/packages/features/`**

| File | What it is for |
| --- | --- |
| `add-on-prices/add-on-prices.page.tsx` | Add-on prices for every package (billing/add-ons-and-credits.md), and the numbers to watch. Buying opens with the flag add_ons. |
| `add-on-prices/add-on-prices.schema.ts` | Add-on prices (billing/add-ons-and-credits.md): one unit price per feature, typed as the final amount in EGP; empty is not sold. And the credits in one pack, and in one monthly block. |
| `add-on-prices/use-add-on-prices.ts` | The add-on prices page: prices and pack size from a locked summary, saved with the revision read. Waits for the API. |

**`apps/api/src/modules/admin/packages/features/`**

| File | What it is for |
| --- | --- |
| `add-on-prices/add-on-prices.controller.ts` | Add-on prices shared by all packages (billing/add-ons-and-credits.md). |

**`apps/api/src/modules/core/billing/domain/add-ons/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `add-on-purchases.ts` | Applies add-on payments (add-ons-and-credits.md): a confirmed one adds the add-on for good, a refund removes it. | `AccountAddOn` |
| `add-on-rules.ts` | Pure rules of add-on prices (add-ons-and-credits.md): the caps, reading the stored prices, and an order's total. A missing or malformed price reads as not sold, so it never charges a wrong amount. |  |
| `add-ons.ts` | Add-ons (add-ons-and-credits.md): what an account can buy on top of its plan, and buying it. |  |

**`apps/api/src/modules/core/entitlements/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `credit-rules.ts` | AI credit rules (add-ons-and-credits.md, AI credits): pure, so each is tested on its own. Two balances: the monthly one, reset to the allowance each month, and packs, which never expire. |  |
| `credits.ts` | AI credits (add-ons-and-credits.md): the monthly balance and packs, and the ledger that records every change. | `CreditBalance`, `CreditEntry` |

**`apps/api/src/modules/core/entitlements/jobs/`**

| File | What it is for |
| --- | --- |
| `credit-resets.processor.ts` | Monthly credit resets, checked every hour (add-ons-and-credits.md, AI credits). |

**`apps/api/src/modules/core/packages/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `add-on-prices.dto.ts` | Each add-on's unit price. |  |
| `add-on-prices.ts` | Add-on prices for every package (add-ons-and-credits.md): a unit price in EGP for an extra person and a credit pack, and the pack's size. Applies to purchases from now; nothing bought before changes. | `AddOnSetting` |

**`apps/api/src/modules/customer/billing/features/`**

| File | What it is for |
| --- | --- |
| `add-ons/add-ons.controller.ts` | Add-ons (add-ons-and-credits.md): more people or AI credits, on top of the plan, for good. |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `add-ons-query.ts` | What the account can add to its plan, at today's prices, and what it bought. Here, not in billing, because "Buy more" across the app asks whether there is anything to buy. |

**`apps/dashboard/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `overview/add-ons.section.tsx` | Adding to the plan: each limited feature with its price and, for the owner, "Add more"; then what was bought. Hidden while buying is closed and nothing was bought. |
| `overview/buy-add-on.dialog.tsx` | Choose how many, see the total, pay. Cannot close while it waits. |
| `overview/buy-add-on.schema.ts` | How many people, workspaces or packs to buy at once. Same rule as the API. |
| `overview/use-add-ons.ts` | What the account can add to its plan, and what it bought. No markup. |
| `overview/use-buy-add-on.ts` | Buys an add-on and pays at once. Waits for the API. |

**`apps/dashboard/src/modules/billing/shared/`**

| File | What it is for |
| --- | --- |
| `use-add-on-text.ts` | What an add-on adds, in words: "2 extra workspaces", "1 credit pack (500 credits)". No markup. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account or workspace, and with which role | `AccountAccess`, `CurrentMember`, `DuringDeletion`, `Membership` |
| `core/flags` | `add_ons` turns buying packs on | `FeatureFlags` |
| `providers/payments` | what a payment for a pack ended as | `PaymentOutcome` |

**Tests**

- `apps/admin/src/modules/packages/features/add-on-prices/add-on-prices.page.test.tsx`
- `apps/api/src/modules/core/billing/domain/add-ons/add-on-rules.spec.ts`
- `apps/api/src/modules/core/entitlements/domain/credit-rules.spec.ts`
- `apps/api/test/integration/add-ons-and-credits.int-spec.ts`
<!-- /code-map -->
