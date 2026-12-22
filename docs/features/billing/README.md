# Billing: packages, subscriptions and payments

**Apps:** api, admin, dashboard, landing
**Status:** parts A, C, B (2026-12-12) and D (2026-12-13) built; C runs on the simulator until a provider is chosen; limits are always enforced; buying add-ons is behind the flag `add_ons`

## Purpose

Staff define what Orvistra sells (packages, their prices and limits); an account's **owner** subscribes it to a package and pays; the account's limits then come from what it pays for. The owner holds the account, so the owner pays: admins and members see the package and renewal date, read-only. Plan: `plans/05-packages-and-subscriptions.md`.

## Parts

Built and agreed one at a time, in this order.

| Part | Covers | Doc |
| --- | --- | --- |
| A | Packages, prices (one source), limits as data, VAT notes, and everything the landing's pricing section shows (each package's card, the section's text), edited under Packages | [packages-and-prices.md](packages-and-prices.md) (built) |
| C | Subscriptions, the payment port with two provider slots (simulated), subscribing, renewals, cancel, receipts, refund requests | [subscriptions-and-payments.md](subscriptions-and-payments.md) |
| B | The free account (no trial since 2026-12-21) and limits enforced (`entitlements`), the free credits, the free start's landing card | [free-account.md](free-account.md) (built) |
| D | Add-ons, AI credits and their balances | [add-ons-and-credits.md](add-ons-and-credits.md) (built) |
| E | Gifts from staff: credits, storage, people and workspaces on top of the plan, for good | [gifts.md](gifts.md) (built 2026-12-14) |
| F | Renewing lines: paid slots for extra workspaces and for websites, renewed with the plan | [renewing-lines.md](renewing-lines.md) (built 2026-12-18) |

C comes before B on purpose: paying is the base, and limits read what was paid for.

## Data

```mermaid
erDiagram
    packages ||--o{ package_versions : "each edit of what an active package sells"
    package_versions ||--o{ package_prices : "per period"
    accounts ||--o{ subscriptions : "one live at a time"
    subscriptions ||--o{ subscription_periods : "snapshot per paid period"
    package_versions ||--o{ subscription_periods : "copied from"
    accounts ||--o{ payments : "append-only"
    payments ||--o| refund_requests : "asked by the owner"
    accounts ||--o{ credit_entries : "ledger; free_given once, at activation, from free_account_settings"
    free_credit_claims {
        string email_hash "one per owner email given the free credits; outlives the account"
    }
    free_account_settings {
        int ai_credits "one row, set by staff"
    }
    accounts ||--o{ account_limit_overrides : "one per feature, by staff"
    accounts ||--o{ account_gifts : "given by staff, on top of the plan"
    account_gifts ||--o{ account_gift_views : "who has seen its notice"
```

## Shared rules

- **Prices have one source:** the packages module. Nothing else stores "the price". A payment records the amount it charged, and a subscription period records the price it was bought at; neither is read back as the price.
- **Egypt only** (decided 2026-12-20, plan 14): one price list in EGP and one payment provider. Sign-up is from Egypt only ([sign-up-and-sign-in.md](../customer-accounts/sign-up-and-sign-in.md)).
- **Money** is an integer in the smallest unit (piastres) with its currency, EGP, stored with every amount so a record describes itself. Never floats.
- **VAT is never calculated.** The price staff type is the total the customer pays; one VAT note says what it includes.
- **No invented prices:** packages and prices are entered by staff, as placeholders until real ones exist, and are never shipped to production as real.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Accounts and owners: [customer-accounts/](../customer-accounts/README.md)
- The CMS and the landing refresh: [landing-cms.md](../landing-cms.md)
