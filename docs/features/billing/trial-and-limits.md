# Trial and limits (billing, part B)

**Apps:** api, dashboard, admin
**Status:** built (2026-12-12), behind the flag `plan_limits` (off)

## Purpose

A new account gets a free trial set by staff, and from then on what the account can add (people, workspaces) is limited by what it has: its trial, or the package it pays for (part C). Limits stop being only shown and start being enforced, by one service in the API. AI credits are shown but enforced in part D, with the AI work that spends them.

## Main flow: what an account may do

```mermaid
flowchart TD
    R[Invite someone / add a workspace] --> F{Flag plan_limits on?}
    F -- no --> OK[allowed]
    F -- yes --> P{Live subscription?}
    P -- "active or past_due" --> S[its current period's limits]
    P -- no --> T{Trial running?}
    T -- yes --> TL[the trial's limits]
    T -- no --> N[refused: plan_required]
    S --> O[a staff override replaces one feature's limit]
    TL --> O
    O --> C{used + 1 within the limit?}
    C -- yes --> OK
    C -- no --> L[refused: limit_reached, with the feature]
```

- **One service** (`Entitlements`) answers `limitFor(account, feature)` and `check(account, feature)`. Invites and workspaces call it inside the same transaction that writes, so two requests at once cannot both pass the last free place.
- **What counts:** `users` = the account's members (owner included) plus invites still waiting; `workspaces` = the account's workspaces. `aiCredits` comes in part D.
- **Unreadable limits refuse.** A stored limit that does not parse reads as 0, so a bad row never grants more.
- **Lower limits never delete anything.** An account above a new limit keeps everything; it only cannot add more until it is under it.
- `pending_payment` is not a plan: during a first payment the account works on its trial, if one is running.

## Trial

```mermaid
stateDiagram-v2
    [*] --> running: account activated, trial setting on
    [*] --> none: trial off, or the owner already had a trial
    running --> ended: end date passed
    running --> replaced: first subscription payment confirmed
    ended --> [*]
    replaced --> [*]
```

- **One setting for the product** (staff `admin`): on or off, days, and limits for users, workspaces and AI credits (number or unlimited, the same fields as a package). The trial is optional: off, new accounts get none.
- **A card on the landing:** the trial has its own card in the pricing section (name, description, a headline with `{days}`, features, call to action, English and Arabic), edited with the setting, before the packages. It shows only while the trial is on, "Show on the landing" is on and the card is complete (a hidden card may stay empty). Its length comes from the setting, never typed twice; the limits are in `packages_listPublic` but the card shows the features staff write, like package cards. A save that changes what the landing shows refreshes it, as package changes do.
- **Locked at activation** (`accounts.activated_at`: the owner's first sign-in, or staff verifying the sign-up): the setting in force then is copied onto the account's trial, with its start and end. Later edits, or turning the trial off, change only accounts activated afterwards.
- **One trial per owner:** a user who owned an account that had a trial gets none on a new one. A one-way hash of the owner's email is kept when a trial starts and stays after the user or account is deleted, only to refuse a second trial to the same email; nothing else of them is kept.
- **Accounts activated before part B** get a trial from rollout: the next save of the setting while it is on gives each a trial under it, starting then (`accounts.trial_decided_at` is still null only on those). An account that already paid gets none.
- **Subscribing ends it:** the first confirmed payment replaces the trial; unused days are not carried over. A subscription that later ends does not bring the trial back.
- **Staff can move one account's end date** (earlier or later, not before its start), with a reason; audited.
- **Emails** to the owner (English and Arabic): trial started (with its end date), 3 days before it ends, and when it ends, unless the account pays or is being deleted. An hourly job sends the last two; moving the end sends them again for the new end.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/accounts/{accountId}/billing` (part C page) gains usage against each limit, and the trial | members of the account | not a member: home |
| dashboard | every signed-in page of an account: a banner with the trial's end in its last 3 days, or that there is no plan (not while the account is being deleted) | members | — |
| admin | `/packages/trial` (trial setting, its landing card, the numbers), linked from Packages | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/accounts/{accountId}` gains a Plan limits section: the trial, usage and overrides | staff, `admin` | as part D |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/usage` | `usage_get` | members |
| `GET /v1/admin/trial-settings` | `trialSettings_get` | staff, `admin` |
| `PUT /v1/admin/trial-settings` | `trialSettings_update` | staff, `admin` |
| `GET /v1/admin/customer-accounts/{accountId}/limits` | `customerAccounts_getLimits` | staff, `admin` |
| `PUT /v1/admin/customer-accounts/{accountId}/trial-end` | `customerAccounts_setTrialEnd` | staff, `admin` |
| `PUT /v1/admin/customer-accounts/{accountId}/overrides/{feature}` | `customerAccounts_setOverride` | staff, `admin` |
| `DELETE /v1/admin/customer-accounts/{accountId}/overrides/{feature}` | `customerAccounts_clearOverride` | staff, `admin` |

`packages_listPublic` adds the trial's card, days and limits while it shows on the landing. `auth_me` adds, on each account, its plan source (`subscription`, `trial` or `none`) and the trial's end, so every page can show the banner without another call. Clearing an override takes its reason in the request body. Inviting and adding a workspace keep their endpoints and gain `limit_reached` and `plan_required`.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Invite someone | members page (existing); owner, admins | `invites_create` | waits | sent; `limit_reached` (users), `plan_required` |
| Add a workspace | workspaces page (existing); owner, admins | `workspaces_create` | waits | added; `limit_reached` (workspaces), `plan_required` |
| See usage | `…/billing`; members | `usage_get` | loading rows | "2 of 3 people", "Unlimited" |
| Set up the trial | admin `/packages/trial` before its first save: on, days and limits in one form; `admin` | `trialSettings_update` | waits | saved; the card comes next, hidden |
| Edit the trial setting | admin `/packages/trial`, one section at a time (trial, limits, landing card) from locked summaries; `admin` | `trialSettings_update` (the whole setting, with its revision) | waits | saved; applies to accounts activated from now; `validation_failed`, `conflict` (saved by someone else) |
| Move one trial's end | admin account page, dialog: date, reason; `admin` | `customerAccounts_setTrialEnd` | waits | saved, audited; `validation_failed`, `conflict` (no trial) |
| Set or clear an override | admin account page, dialog: feature, limit or unlimited, reason; `admin` | `customerAccounts_setOverride` / `_clearOverride` | waits | saved, audited |

A refusal shows in the form that was refused: the limit is reached (or there is no plan), see Billing, where the usage list says each limit. The owner chooses a plan from there or from the banner.

## Rules and edge cases

- **Checked in the API only** where something is added; the UI may hide a button, but the API decides.
- **No plan** (trial ended or never started, subscription canceled): the account still signs in, sees its data, exports, deletes, and subscribes. Only adding people or workspaces is refused (`plan_required`). Accepting an invite already sent still works.
- **Suspension** (plan 01, part D) is separate: a suspended account is blocked whatever its plan.
- **Overrides** replace one feature's limit for one account (a number or unlimited), until staff clear it, whatever the plan; they do not create a plan where there is none.
- **Arabic:** banners, usage, refusals and emails in English and Arabic.

## Admin controls

- **Flag `plan_limits`** (off by default): off, nothing is refused for limits or for having no plan; usage is still shown. The kill switch if enforcement misbehaves.
- **Trial setting** on/off is its own switch: off, new accounts get no trial.
- **Monitoring** (on `/packages/trial`): trials running, trials ended without a plan in the last 30 days, and refusals in the last 30 days for each of: the users limit, the workspaces limit, no plan.

## Audit and log events

- **Audit:** `trial_settings.updated` (before, after), `account.trial_end_changed` (before, after, reason), `account.limit_override_set` and `account.limit_override_cleared` (feature, limit, reason).
- **Log:** `entitlements.refused` (account, feature, reason), `entitlements.override_set` / `_cleared`, `trials.started`, `trials.not_given` (with why), `trials.ended`, `trials.end_changed`, `trials.backfilled`, `trials.job_ran` / `job_failed`.

## Decided

From plan 05 (2026-12-12): trial on/off, days and limits set in the admin; locked at the first sign-in; one per account and per user; staff change one account's end with a reason; lower limits never delete; users count members plus waiting invites; checked in the API, never only in the UI.

## Open questions

None. Agreed 2026-12-12: older accounts get a trial from rollout; one trial per email even after deletion (a one-way hash is kept); the trial is optional and has a landing card that hides when the trial is off or by its own switch. Enforcement ships behind `plan_limits`, off by default (the feature-creation rule).

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Part C, whose subscriptions give the limits: [subscriptions-and-payments.md](subscriptions-and-payments.md)
