# Given plans (billing, part H)

**Apps:** api, admin, dashboard
**Status:** built (2026-12-27), no flag (only staff give)

## Purpose

A staff admin puts an account on a plan, free: a pilot customer, a partner, making up for something. It is chosen as an owner would choose it, with the same extras (workspaces, websites, blocks of monthly credits), and works exactly like a plan that was paid for. What staff add on top of a plan an account already has is a gift ([gifts.md](gifts.md)).

## Main flow

```mermaid
flowchart TD
    S[Staff admin: account page, Give a plan] --> C[package, period, extras, who stays when there is no room]
    C --> Q[quote: the normal price, line by line]
    Q --> R[reason, optional message]
    R --> G[subscription active now, period 1 at 0]
    G --> U[limits, credits, places and publishing as with any plan]
    G --> A[audit account.plan_given]
    G --> E[email to the owner: plan_given]
    U --> N{period ends}
    N -- owner paid the next one --> P[period 2 at the normal price]
    N -- not paid --> X[ends, renewal_unpaid]
    U -- staff end it early --> Y[ends, ended_by_staff; audit account.plan_ended]
```

- **It is a subscription like any other** (`Subscriptions.startGiven`), so everything that reads a plan needs no case for it. Its first charge is written as 0 taken by `staff` instead of a provider (`GIVEN`), and the database refuses 0 for anything else.
- **It is no payment.** No provider is asked, no receipt number is used, and it is in no list of payments, no receipt, no refund and no number or revenue.
- **Its end is the usual one:** the owner is reminded 7 days and 1 day before, pays the price of that day for the same package and extras, or it ends. Nothing is deleted.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/accounts/{accountId}/give-plan` | staff, `admin` | editors go to the CMS |
| admin | `/accounts/{accountId}`, Billing: "Give a plan" while it has none; who gave it, why, and "End plan" | staff, `admin` | as above |
| dashboard | `/accounts/{accountId}/billing`: the plan as a gift, with no price, and what the next period costs | members | as subscriptions-and-payments.md |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `POST /v1/admin/customer-accounts/{accountId}/given-plan/quote` | `customerAccounts_quoteGivenPlan` | staff, `admin` |
| `POST /v1/admin/customer-accounts/{accountId}/given-plan` | `customerAccounts_givePlan` | staff, `admin` |
| `POST /v1/admin/customer-accounts/{accountId}/given-plan/end` | `customerAccounts_endGivenPlan` | staff, `admin` |

`customerAccounts_getBilling` carries `givenPlan` (who, when, why, whether it can be ended); a period says `given`. The packages offered are the public list (`packages_listPublic`).

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Choose | the give-plan page; `admin` | `customerAccounts_quoteGivenPlan` at each change | the last amounts, dimmed; the button waits | the normal price; `line_unavailable`, `package_unavailable` with "Try again" |
| Give this plan | same page; `admin` | `customerAccounts_givePlan` | waits | back on the account's page, read again; `subscription_exists`, `account_pending_deletion` |
| End plan | account page → dialog with a reason; `admin` | `customerAccounts_endGivenPlan` | waits; dialog cannot close | "The plan ended."; `subscription_state_invalid` |

## Rules and edge cases

- **Refused** while the account has a live plan, or one waiting for its first payment, and while it is being deleted. A suspended account can be given one; it stays suspended.
- **Only what is on sale** can be given: an active package, for a period it has a price for, with extras the package offers while `add_ons` (and `sites`, for websites) is on. The flag `customer_subscriptions` is about owners buying and does not stop staff.
- **No room for every workspace:** staff see which stay and choose; the rest are locked, as when an owner buys.
- **One `startKey` per choice:** a retry after a lost answer gives nothing twice.
- **Ending early** works only during the given period. Once the owner has paid for the next one, or opened its payment, it is refused: a refund ends it ([subscriptions-and-payments.md](subscriptions-and-payments.md), Refunds). Places the owner bought during the given period end with it, so they are refunded first.
- **The reason** (3 to 500 characters) is for staff only; **the message** (up to 500) goes in the email as written.

## Admin controls

No flag: nothing here is customer-started or calls an outside service beyond the owner's email. Each gift of a plan is on the account's page with who, when and why.

## Audit and log events

- **Audit:** `account.plan_given` (subscription, package, period, extras, the normal price, reason, whether a message was written; never the message), `account.plan_ended` (subscription, reason).
- **Log:** `subscriptions.given`, `subscriptions.ended_by_staff` (ids and counts; no text).

## Data retention

No new kind of data: the reason and the staff id are on the subscription and go with the account.

## Decided

2026-12-27: free always; money received outside Orvistra (cash, a transfer) is not recorded here.

## Code map

<!-- code-map
start: apps/api/src/modules/core/billing/domain/given-plans.ts
files:
  apps/api/src/modules/core/billing/domain/given-plans.ts
  apps/api/src/modules/admin/billing/features/given-plans/**
  apps/admin/src/modules/billing/features/give-plan/**
  apps/api/test/integration/given-plans.int-spec.ts
uses:
  core/accounts: an account being deleted is given nothing
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/billing/domain/given-plans.ts`. Plans staff give (docs/features/billing/given-plans.md): an account gets a package for a period, with the same extras an owner could buy, free. Each needs a reason and is audited.

**`apps/admin/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `give-plan/end-given-plan.dialog.tsx` | Staff end a plan they gave, before its period is over (given-plans.md). UI only; see useEndGivenPlan. |
| `give-plan/give-plan.page.tsx` | Staff give an account a plan, free, with everything an owner could add to it (given-plans.md). UI only; see useGivePlan. |
| `give-plan/give-plan.schema.ts` | Pure rules, the same as the API's (GivePlanDto): a reason always, a message to the owner if any. |
| `give-plan/use-give-plan.ts` | Data and actions for giving an account a plan, and ending one given (given-plans.md). No markup. |

**`apps/api/src/modules/admin/billing/features/`**

| File | What it is for |
| --- | --- |
| `given-plans/given-plans.controller.ts` | A plan staff give an account, free, from its admin page (given-plans.md). Staff admins. |

**`apps/api/src/modules/core/billing/domain/`**

| File | What it is for |
| --- | --- |
| `given-plans.ts` | Plans staff give (docs/features/billing/given-plans.md): an account gets a package for a period, with the same extras an owner could buy, free. Each needs a reason and is audited. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | an account being deleted is given nothing | `accountPendingDeletion` |

**Tests**

- `apps/admin/src/modules/billing/features/give-plan/give-plan.page.test.tsx`
- `apps/api/test/integration/given-plans.int-spec.ts`
<!-- /code-map -->
