# Gifts (billing, part E)

**Apps:** api, admin, dashboard
**Status:** built (2026-12-14), no flag (staff only give; decided with the owner)

## Purpose

Staff give one account something on top of its plan, for free and for good: AI credits, storage, room for more people, more workspaces, free custom designs. For making up for an incident, or thanking a customer. The owner is told by email, and the owner and admins see a notice once in the dashboard.

## Main flow

```mermaid
flowchart TD
    S[Staff admin: account page, Give a gift] --> F[what, how much, reason, optional message]
    F --> G[gift saved]
    G -- AI credits --> C[pack balance + amount, ledger entry gifted]
    G -- storage, users, workspaces --> L[limit = plan + add-ons + gifts]
    G --> A[audit account.gift_given]
    G --> E[email to the owner: gift_received]
    G --> N[dashboard: notice once to the owner and each admin]
    N --> X[closed any way: seen for that person]
```

- **One account at a time**, by a staff `admin`. No cap, no end date: a gift stays across renewals, package changes and cancellations (decided 2026-12-14).
- **Credits** join the balance that never expires (the one packs fill) and are spent after the month's credits.
- **Storage, users and workspaces** add to the limit in force, like add-ons; storage is counted in MB.
- **Free custom designs** (`customDesigns`) are not a limit: they are a count the next accepted design request spends ([custom-designs.md](../sites/custom-designs.md)).
- **With no plan** (the free account, or a plan that ended) gifts still work (decided 2026-12-14, on the rule of 2026-12-15 in [free-account.md](free-account.md)): given people and workspaces add to the free account's limits, or to what the last paid period stated, given storage adds to the base storage every account has, and given credits can be spent. What was left of the old plan's month is not spendable.
- **What the account has without limit is not given** (decided 2026-12-14): the admin does not offer it and the API refuses it (`validation_failed`, `feature`: `unlimited`), so no gift sits unseen and starts counting when the plan changes. A gift given before a feature became unlimited is kept and counts again if the limit becomes a number.

## Taking a gift back

```mermaid
flowchart TD
    R[Staff admin: Take back, with a reason] --> K{What was given}
    K -- AI credits --> B[what is left of them leaves the pack balance, never below 0; ledger entry gift_removed]
    K -- limit --> D[limit drops; nothing the account has is removed]
    B --> U[audit account.gift_revoked]
    D --> U
```

- Credits already spent are not charged back. Gifted and bought credits share one balance, so "what is left" is the smaller of the gift and that balance.
- A lower limit never deletes anything (free-account.md): the account keeps what it has and cannot add until it is under the limit.
- The customer is not emailed, and no notice shows. A gift taken back no longer shows in the dashboard.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/accounts/{accountId}`, Plan limits: a Gifts column, the Gifts block (give, list, take back) | staff, `admin` | as free-account.md |
| dashboard | every signed-in page of the account: the gift notice, once | owner, admins | members: nothing |
| dashboard | `/accounts/{accountId}/billing`: gifts in the usage cards and a "Gifts from Orvistra" list | members | as add-ons-and-credits.md |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `POST /v1/admin/customer-accounts/{accountId}/gifts` | `customerAccounts_giveGift` | staff, `admin` |
| `POST /v1/admin/customer-accounts/{accountId}/gifts/{giftId}/revoke` | `customerAccounts_revokeGift` | staff, `admin` |
| `GET /v1/accounts/{accountId}/gift-notices` | `giftNotices_list` | owner, admins |
| `POST /v1/accounts/{accountId}/gift-notices/seen` | `giftNotices_markSeen` | owner, admins |

`customerAccounts_getLimits` and `usage_get` carry the gifts (staff see reasons and who; customers see what, how much and the message).

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Give a gift | admin account page, Gifts → dialog; `admin` | `customerAccounts_giveGift` | waits; dialog cannot close | "Given", the list and limits update; `validation_failed` under the fields |
| Take back | gift row → dialog with a reason; `admin` | `customerAccounts_revokeGift` | waits | row marked taken back, with the credits that left; `not_found` |
| See the notice | opening the account; owner, admins | `giftNotices_list` | nothing shown | a dialog listing what was given and the team's note |
| Close the notice | "Thank you", "See your plan", the close button or Escape | `giftNotices_markSeen` | closes at once | not shown again to this person, on any device; a mark that fails shows it again next visit |

## Rules and edge cases

- **Amount** is a whole number from 1 to 1,000,000. **Reason** is required (3 to 500 characters) and is staff's own; **message** is optional (up to 500), shown to the customer as written, in the email and the dashboard.
- **The notice** lists gifts given since the person joined the account that they have not seen, oldest first, at most 20; several gifts show in one dialog. It does not show over a suspended account.
- **The email** goes to the owner only, in the owner's language, once per gift.
- **Arabic:** the notice, the billing page and the email in English and Arabic; a staff message shows in its own direction.

## Admin controls

- No flag: nothing here is customer-started or calls an outside service beyond the owner's email.
- Giving and taking back are for staff `admin` only; each needs a reason and writes an audit event.
- The gifts of an account, taken back or not, are listed on its page with who and when.

## Audit and log events

- **Audit:** `account.gift_given` (gift, feature, quantity, reason, whether a message was written), `account.gift_revoked` (gift, reason, credits taken back). The message's text is not in the audit record.
- **Log:** `gifts.given`, `gifts.revoked`, `gifts.email_failed`, `credits.gifted`, `credits.gift_removed` (account, amounts; no text).

## Decided

2026-12-14, with the owner: no cap on a gift; gifts are permanent, users and workspaces included; one account at a time; from staff to customers only. Later: [later-decisions.md](../../later-decisions.md).

## Code map

<!-- code-map
start: apps/api/src/modules/core/entitlements/domain/gifts.ts
files:
  apps/api/src/modules/core/entitlements/domain/gifts.ts
  apps/api/src/modules/customer/billing/features/gift-notices/**
  apps/admin/src/modules/billing/features/account-limits/account-gifts.tsx
  apps/dashboard/src/lib/gift-notice*
  apps/api/test/integration/gifts.int-spec.ts
  apps/dashboard/e2e/gifts.spec.ts
uses:
  core/notifications: the email that tells the owner about a gift
  core/accounts: who is a member of the account or workspace, and with which role
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/entitlements/domain/gifts.ts`. Gifts (docs/features/billing/gifts.md): what staff give one account on top of its plan, for good: AI credits, storage, people or workspaces.

**`apps/admin/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `account-limits/account-gifts.tsx` | Gifts (gifts.md): what staff gave this account on top of its plan, for good, with a way to give one and to take one back. UI only; see useGiveGift and useRevokeGift. |

**`apps/api/src/modules/core/entitlements/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `gifts.ts` | Gifts (docs/features/billing/gifts.md): what staff give one account on top of its plan, for good: AI credits, storage, people or workspaces. | `AccountGift`, `AccountGiftView` |

**`apps/api/src/modules/customer/billing/features/`**

| File | What it is for |
| --- | --- |
| `gift-notices/gift-notices.controller.ts` | The notice of a gift, shown once to each of the account's owner and admins (gifts.md). |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `gift-notice.tsx` | A gift from Orvistra, told once to the account's owner and admins when they open the account (gifts.md): what was given and our team's note, if any. Closing it any way marks it seen for this person, on every device. |
| `gift-notices.ts` | The gifts this person has not been shown yet (gifts.md). The account's owner and admins only. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account or workspace, and with which role | `AccountAccess`, `CurrentMember`, `Membership` |
| `core/notifications` | the email that tells the owner about a gift | `Notifications` |

**Tests**

- `apps/api/test/integration/gifts.int-spec.ts`
- `apps/dashboard/e2e/gifts.spec.ts`
- `apps/dashboard/src/lib/gift-notice.test.tsx`
<!-- /code-map -->
