# Gifts (billing, part E)

**Apps:** api, admin, dashboard
**Status:** built (2026-12-14), no flag (staff only give; decided with the owner)

## Purpose

Staff give one account something on top of its plan, for free and for good: AI credits, storage, room for more people, more workspaces. For making up for an incident, or thanking a customer. The owner is told by email, and the owner and admins see a notice once in the dashboard.

## Main flow

```mermaid
flowchart TD
    S[Staff admin: account page, Give a gift] --> F[what, how much, reason, optional message]
    F --> G[gift saved]
    G -- AI credits --> C[pack balance + amount, ledger entry gifted]
    G -- storage, users, workspaces --> L[limit = plan or trial + add-ons + gifts]
    G --> A[audit account.gift_given]
    G --> E[email to the owner: gift_received]
    G --> N[dashboard: notice once to the owner and each admin]
    N --> X[closed any way: seen for that person]
```

- **One account at a time**, by a staff `admin`. No cap, no end date: a gift stays across renewals, package changes and cancellations (decided 2026-12-14).
- **Credits** join the balance that never expires (the one packs fill) and are spent after the month's credits.
- **Storage, users and workspaces** add to the limit in force, like add-ons; storage is counted in MB.
- **With no plan** (trial ended, never subscribed, cancelled) gifts still work (decided 2026-12-14): they are the account's whole limit on a base of nothing, so 2 gifted workspaces allow 2, and gifted credits can be spent. The account is then not read-only, and its work pages open. The monthly credits are 0, what was left of the old plan's month is not spendable, and add-ons and overrides wait for a plan. Buying add-ons and asking the owner for a plan work as with no plan.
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
- A lower limit never deletes anything (trial-and-limits.md): the account keeps what it has and cannot add until it is under the limit.
- The customer is not emailed, and no notice shows. A gift taken back no longer shows in the dashboard.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/accounts/{accountId}`, Plan limits: a Gifts column, the Gifts block (give, list, take back) | staff, `admin` | as trial-and-limits.md |
| dashboard | every signed-in page of the account: the gift notice, once | owner, admins | members: nothing |
| dashboard | `/accounts/{accountId}/billing`: gifts in the usage cards and a "Gifts from Orvia" list | members | as add-ons-and-credits.md |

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
- **The notice** lists gifts given since the person joined the account that they have not seen, oldest first; several gifts show in one dialog. It does not show over a suspended account.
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
