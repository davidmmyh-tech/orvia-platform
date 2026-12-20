# Trial and limits (billing, part B)

**Apps:** api, dashboard, admin
**Status:** built (2026-12-12); limits always enforced since 2026-12-13 (the flag `plan_limits` is gone)

## Purpose

A new account gets a free trial set by staff, and from then on what the account can add (people, workspaces) is limited by what it has: its trial, or the package it pays for (part C). Limits are enforced, always, by one service in the API; AI credits are counted in part D ([add-ons-and-credits.md](add-ons-and-credits.md)).

## Main flow: what an account may do

```mermaid
flowchart TD
    R[Invite someone / add a workspace] --> P{Live subscription?}
    P -- "active or past_due" --> S[its current period's limits]
    P -- no --> T{Trial running?}
    T -- yes --> TL[the trial's limits]
    T -- no --> N[what the last plan stated: its last paid period, else its trial]
    S --> O[a staff override replaces one feature's limit; add-ons and gifts add on top]
    TL --> O
    N --> O
    O --> C{used + 1 within the limit?}
    C -- yes --> OK
    C -- no --> L[refused: limit_reached with a plan, plan_required without one]
```

- **One service** (`Entitlements`) answers `limitFor(account, feature)` and `check(account, feature)`. Invites and workspaces call it inside the same transaction that writes, so two requests at once cannot both pass the last free place.
- **What counts:** `users` = the account's members (owner included) plus invites still waiting; `workspaces` = the account's workspaces that are not locked ([renewing-lines.md](renewing-lines.md)). `aiCredits` is a monthly balance (part D).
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
- **Locked at activation** (`accounts.activated_at`: the owner's first sign-in, or staff verifying the sign-up): the setting in force then is copied onto the account's trial, with its start and end. Later edits change only trials that start afterwards.
- **One trial per owner:** a user who owned an account that had a trial gets none on a new one. A one-way hash of the owner's email is kept when a trial starts and stays after the user or account is deleted, only to refuse a second trial to the same email; nothing else of them is kept.
- **Every account gets the trial once.** An account activated while the trial is off, or before part B, waits undecided (`accounts.trial_decided_at` null); the next save of the setting while it is on gives each a trial under it, starting then. Until then it has no plan and no limit to keep, so it can add nothing. An account that already paid gets none. Decided 2026-12-13: there is no free plan; accounts without a package get the trial.
- **Subscribing ends it:** the first confirmed payment replaces the trial; unused days are not carried over. A subscription that later ends does not bring the trial back.
- **Staff can move one account's end date** (earlier or later, not before its start), with a reason; audited.
- **Emails** to the owner (English and Arabic): trial started (with its end date), 3 days before it ends, and when it ends, unless the account pays or is being deleted. An hourly job sends the last two; moving the end sends them again for the new end.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/accounts/{accountId}/billing` (part C page) gains usage against each limit, and the trial | members of the account | not a member: home |
| dashboard | every signed-in page of an account: a banner with the trial's end in its last 3 days, or, with no plan, what ended and what still works, with Choose a plan (owner) or Ask the owner (others); not while the account is being deleted | members | — |
| admin | `/packages/trial` (trial setting, its landing card, the numbers), linked from Packages | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/accounts/{accountId}` gains a Plan limits section: the trial, usage and overrides | staff, `admin` | as part D |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/usage` | `usage_get` | members |
| `POST /v1/accounts/{accountId}/plan-request` | `planRequest_send` | admins and members, while there is no plan; once a day each |
| `GET /v1/admin/trial-settings` | `trialSettings_get` | staff, `admin` |
| `PUT /v1/admin/trial-settings` | `trialSettings_update` | staff, `admin` |
| `GET /v1/admin/customer-accounts/{accountId}/limits` | `customerAccounts_getLimits` | staff, `admin` |
| `PUT /v1/admin/customer-accounts/{accountId}/trial-end` | `customerAccounts_setTrialEnd` | staff, `admin` |
| `PUT /v1/admin/customer-accounts/{accountId}/overrides/{feature}` | `customerAccounts_setOverride` | staff, `admin` |
| `DELETE /v1/admin/customer-accounts/{accountId}/overrides/{feature}` | `customerAccounts_clearOverride` | staff, `admin` |

`packages_listPublic` adds the trial's card, days and limits while it shows on the landing. `auth_me` adds, on each account, its plan source (`subscription`, `trial` or `none`), the trial's end, what ended when there is no plan (`planEnded`) and its usage, so every page can show the banner without another call. Clearing an override takes its reason in the request body. Inviting and adding a workspace keep their endpoints and gain `limit_reached` and, at the limit with no plan, `plan_required`.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Invite someone | members page (existing); owner, admins | `invites_create` | waits | sent; `limit_reached` (users), `plan_required` |
| Add a workspace | workspaces page (existing), or the workspace menu; owner, admins | `workspaces_create` | waits | added; `limit_reached` (workspaces), `plan_required` |
| Buy more | at the people limit, in place of Invite someone; owner. At the workspace limit it opens the workspace slot's dialog on the billing page (renewing-lines.md), or says "not on sale" while a slot cannot be bought. Admins see it disabled, with who can buy. With no plan: "Choose a plan" | none: opens billing with that add-on's dialog (`?buy=`) | none | see Add more (add-ons-and-credits.md) |
| See usage | `…/billing`; members | `usage_get` | loading rows | "2 of 3 people", "Unlimited" |
| Choose a plan | no-plan panel on the work pages; owner, who also sees how many people and workspaces the team has | none: the plans page | none | as subscribing (subscriptions-and-payments.md) |
| Ask the owner | no-plan panel on the work pages; admins and members | `planRequest_send` | waits | "We emailed the owner" (`plan_requested`); asked already today shows as done (`rate_limited`); `conflict` once there is a plan |
| Set up the trial | admin `/packages/trial` before its first save: on, days and limits in one form; `admin` | `trialSettings_update` | waits | saved; the card comes next, hidden |
| Edit the trial setting | admin `/packages/trial`, one section at a time (trial, limits, landing card) from locked summaries; `admin` | `trialSettings_update` (the whole setting, with its revision) | waits | saved; new trials start under it and running trials follow it (see Rules); `validation_failed`, `conflict` (saved by someone else) |
| Move one trial's end | admin account page, dialog: date, reason; `admin` | `customerAccounts_setTrialEnd` | waits | saved, audited; `validation_failed`, `conflict` (no trial) |
| Set or clear an override | admin account page, dialog: feature, limit or unlimited, reason; `admin` | `customerAccounts_setOverride` / `_clearOverride` | waits | saved, audited |

The app knows each account's limits from `auth_me` (its `usage`, the same as `usage_get`), so it shows Buy more before anyone tries. `me` is refetched after every change that moves usage; the API still checks every add, and a refusal that slips past a stale `me` shows in the form that was refused: the limit is reached (or there is no plan), see Billing, where the usage list says each limit. The owner chooses a plan from there or from the banner.

## Rules and edge cases

- **Checked in the API only** where something is added; the UI may hide a button, but the API decides.
- **No plan** (trial ended or never started, subscription canceled, a payment that failed for good): one rule for all, decided 2026-12-15, replacing the read-only account of 2026-12-13. **People never expire:** their limit stays what the last plan stated (its last paid period, else its trial), with overrides, add-ons and gifts in place, and the account still invites up to that limit. **One workspace stays in use** (owner, 2026-12-18, replacing "workspaces never expire"): the others are locked until a plan returns, nothing in them is deleted, and a plan that starts brings back as many as it covers ([renewing-lines.md](renewing-lines.md)). In the workspace that stays the account still edits everything it has (brief, brand, files' names, chat titles). **What a plan gives month by month is gone:** the monthly AI credits are 0 and the plan's storage is 0. AI work is refused (`plan_required`) unless credits were bought or given (credit packs and gifts never expire). The account keeps the base storage every account has (100 MB unless staff set another number, files-and-storage.md) and any storage given; a file past that is refused (`plan_required`). Passing the people or workspaces limit with no plan is `plan_required` too, because more cannot be bought without a plan. Overrides of credits and storage wait for a plan.
- **Work in progress pauses** when the plan ends and resumes after payment: nothing is lost and nothing runs unpaid. Each work module that runs jobs (agents, scheduled posts) must check the plan before each run. None exists yet.
- **Running trials follow the setting** (decided 2026-12-13). A change gives them the new limits (lower limits remove nothing). Each running end moves by the change in days, so an end staff moved for one account keeps that move. An end already passed ends the trial now, with its email. This month's AI credits move by the change in allowance and never go below 0 (ledger entry `allowance_changed`), so nobody gets a free refill. Turning the trial off stops new trials; running ones continue. Trials replaced by a subscription and trials already ended do not change.
- **Marketing is part of the plan** (decided 2026-12-20, plan 12): `Entitlements.plan` carries `includesMarketing` (the paid period's, the trial's own, never with no plan) and `Entitlements.requireMarketing` is the one gate. It is asked when a person connects a social channel, starts a campaign, asks the team for a reply, drafts or approves a plan, asks a role, saves a post or approves a task: `plan_required` with no plan, `feature_not_in_plan` (`details`: `feature: marketing`) when the plan leaves it out. Writing in a chat stays open, and nothing already made is changed or deleted. The website's own AI work (the Web designer, the Store manager, the Designer's pictures) and the brief are not behind it. The dashboard shows a notice on the marketing pages from `usage.includesMarketing`.
- **The trial has its own switch** (`includesMarketing` on the setting, copied to each account's trial, followed by running trials like the limits).
- **Per account:** someone in two accounts keeps working in the one with a plan.
- **Before the end:** the owner gets an email 3 days before the trial ends and one when it ends.
- **Suspension** (plan 01, part D) is separate: a suspended account is blocked whatever its plan.
- **Overrides** replace one feature's limit for one account (a number or unlimited), until staff clear it, whatever the plan; they do not create a plan where there is none.
- **Arabic:** banners, usage, refusals and emails in English and Arabic.

## Admin controls

- **No flag:** limits are always enforced (decided 2026-12-13). Staff overrides change one account's limit when enforcement is wrong for it.
- **Trial setting** on/off is its own switch: off, new accounts wait without a trial until it is turned on.
- **Monitoring** (on `/packages/trial`): trials running, trials ended without a plan in the last 30 days, and refusals in the last 30 days for each of: the users limit, the workspaces limit, no plan.

## Audit and log events

- **Audit:** `trial_settings.updated` (before, after), `account.trial_end_changed` (before, after, reason), `account.limit_override_set` and `account.limit_override_cleared` (feature, limit, reason).
- **Log:** `entitlements.refused` (account, feature or `work`, reason), `plan_requests.asked` (account, requester), `entitlements.override_set` / `_cleared`, `trials.started`, `trials.not_given` (with why), `trials.ended`, `trials.end_changed`, `trials.backfilled`, `trials.job_ran` / `job_failed`.

## Decided

From plan 05 (2026-12-12): trial on/off, days and limits set in the admin; copied at the first sign-in, and running trials follow later changes (2026-12-13); one per account and per user; staff change one account's end with a reason; lower limits never delete; users count members plus waiting invites; checked in the API, never only in the UI.

## Open questions

None. Agreed 2026-12-12: older accounts get a trial from rollout; one trial per email even after deletion (a one-way hash is kept); the trial has a landing card that hides when the trial is off or by its own switch. Agreed 2026-12-13: limits are always enforced, without a flag; every account without a package gets the trial (no free plan); with no plan the owner gets Choose a plan and others Ask the owner. Agreed 2026-12-15: with no plan the account keeps its people and workspaces limits and edits its work; only AI's monthly credits and new files stop. How long an account with no plan keeps its data: docs/later-decisions.md.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Part C, whose subscriptions give the limits: [subscriptions-and-payments.md](subscriptions-and-payments.md)

## Code map

<!-- code-map
start: apps/api/src/modules/core/entitlements/domain/entitlements.ts
files:
  apps/api/prisma/schema/limits.prisma
  apps/api/src/modules/core/entitlements/**
  !apps/api/src/modules/core/entitlements/domain/credit*
  !apps/api/src/modules/core/entitlements/jobs/credit-resets.processor.ts
  !apps/api/src/modules/core/entitlements/domain/gifts.ts
  apps/api/src/modules/core/packages/domain/trial-*
  apps/api/src/modules/customer/billing/features/usage/**
  apps/api/src/modules/customer/billing/features/plan-request/**
  apps/api/src/modules/admin/billing/features/account-limits/**
  apps/api/src/modules/admin/packages/features/trial-settings/**
  apps/admin/src/modules/billing/features/account-limits/**
  !apps/admin/src/modules/billing/features/account-limits/account-gifts.tsx
  apps/admin/src/modules/packages/features/trial-settings/**
  apps/dashboard/src/modules/billing/features/overview/usage-list.tsx
  apps/dashboard/src/lib/limits*
  apps/dashboard/src/lib/limit-gate*
  apps/dashboard/src/lib/plan-banner*
  apps/dashboard/src/lib/use-ask-owner.ts
  apps/api/test/integration/trial-and-limits.int-spec.ts
uses:
  core/notifications: the trial's emails, and the request sent to the owner to choose a plan
  core/accounts: who is a member of the account or workspace, and with which role
  core/auth: the signed-in person who acts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/entitlements/domain/entitlements.ts`. The two credit balances as the apps show them. Monthly credits count only while there is a plan.

**`apps/admin/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `account-limits/account-limits.dialogs.tsx` | The dialogs of one account's limits: set or clear an override, change the trial's end, give or take back a gift (trial-and-limits.md, gifts.md). UI only. |
| `account-limits/account-limits.schema.ts` | Pure rules, the same as the API's: a reason for every change, a day for the trial's end, a whole number or unlimited. |
| `account-limits/account-limits.section.tsx` | One account's trial, usage against its limits, overrides, add-ons and AI credits, on its admin page (trial-and-limits.md, add-ons-and-credits.md). UI only. |
| `account-limits/use-account-limits.ts` | Data and actions for one account's limits: its plan and usage, overrides, the trial's end, gifts and the credit ledger (trial-and-limits.md). No markup. |

**`apps/admin/src/modules/packages/features/`**

| File | What it is for |
| --- | --- |
| `trial-settings/trial-settings.page.tsx` | The free trial (billing/trial-and-limits.md): on or off, days, limits and its landing card, one section at a time; and the numbers to watch. Staff admins only (the route and the API check). |
| `trial-settings/trial-settings.schema.ts` | The trial settings form's rules, a section at a time (trial-and-limits.md). Mirrors the API's trial setting body. |
| `trial-settings/use-trial-settings.ts` | The trial page: its setting, the numbers, one section open at a time, or the first setup. No markup. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `limits.prisma` | ---- Trial and limits (docs/features/billing/trial-and-limits.md) ---- |

**`apps/api/src/modules/admin/billing/features/`**

| File | What it is for |
| --- | --- |
| `account-limits/account-limits.controller.ts` | One account's trial, usage and limit overrides, on its admin page (trial-and-limits.md). Staff admins. |

**`apps/api/src/modules/admin/packages/features/`**

| File | What it is for |
| --- | --- |
| `trial-settings/trial-settings.controller.ts` | The product's trial (billing/trial-and-limits.md): on or off, days, limits and its landing card. |

**`apps/api/src/modules/core/entitlements/`**

| File | What it is for |
| --- | --- |
| `entitlements.jobs.module.ts` | Public surface, for tests. |
| `entitlements.module.ts` | Trial and limits (docs/features/billing/trial-and-limits.md): what an account may add, and its trial; and its AI credits (add-ons-and-credits.md). |
| `retention.ts` | Retention rules of trials, limits, gifts and credits (data-retention.md): most go with the account; the credit ledger is kept. |

**`apps/api/src/modules/core/entitlements/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `entitlements.dto.ts` | A gift as the account's people see it: what was given, and staff's words if any. Never the reason. |  |
| `entitlements.events.ts` | Log event names for trial and limits (backend-logging skill). Ids, features and counts only. |  |
| `entitlements.ts` | The two credit balances as the apps show them. Monthly credits count only while there is a plan. | `AccountLimitOverride`, `Workspace` |
| `errors.ts` | The refusals of limits and credits, each with its `errorCode` and details: a limit reached, no plan, storage full, credits used up. |  |
| `limit-rules.ts` | Pure rules of an account's limits (trial-and-limits.md): which features are counted, where the limits come from (a paying subscription, a trial, or the last one stated), what add-ons and gifts add, and storage sizes. |  |
| `plan-requests.ts` | "Ask the owner" (trial-and-limits.md, With no plan): someone who is not the owner asks the owner, by email, to choose a plan. Only while the account has none. |  |
| `trials.ts` | Trials (trial-and-limits.md, Trial): given at activation from the setting then in force, one per owner email; ended early by a first subscription payment; moved by staff; announced by email. | `Account`, `AccountTrial`, `TrialClaim` |

**`apps/api/src/modules/core/entitlements/jobs/`**

| File | What it is for |
| --- | --- |
| `trial-emails.processor.ts` | The trial's "ends soon" and "ended" emails, every hour (trial-and-limits.md, Trial). |

**`apps/api/src/modules/core/packages/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `trial-rules.ts` | Pure rules of the trial settings (trial-and-limits.md): what is wrong with a trial card, and the trial as the landing shows it. |  |
| `trial-setting.dto.ts` | The trial page: the setting, and the numbers staff watch. |  |
| `trial-settings.ts` | The product's one trial setting (trial-and-limits.md, Trial): on or off, days, limits, and the landing card. | `TrialSetting` |

**`apps/api/src/modules/customer/billing/features/`**

| File | What it is for |
| --- | --- |
| `plan-request/plan-request.controller.ts` | "Ask the owner" while the account has no plan (trial-and-limits.md). |
| `usage/usage.controller.ts` | What the account uses against its plan's limits (trial-and-limits.md). |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `limit-gate.tsx` | The add button (`children`) while the account can add one more `feature`. |
| `limits.ts` | Why adding one more `feature` would be refused, from `me` (trial-and-limits.md): what is in use has reached the limit, add-ons and gifts included. |
| `plan-banner.tsx` | Above every page of an account (trial-and-limits.md): the trial's end in its last 3 days, or that the account has no plan, what ended and what still works. |
| `use-ask-owner.ts` | "Ask the owner" (trial-and-limits.md): waits for the API. Already asked today counts as done. |

**`apps/dashboard/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `overview/usage-list.tsx` | Each limit with what is in use: "2 of 3", "Unlimited", what add-ons added; then the AI credits left. UI only. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account or workspace, and with which role | `AccountAccess`, `CurrentMember`, `DuringDeletion`, `Membership` |
| `core/auth` | the signed-in person who acts | `AuthenticatedUser`, `CurrentUser` |
| `core/notifications` | the trial's emails, and the request sent to the owner to choose a plan | `EmailMessage`, `Notifications`, `emailHash` |

**Tests**

- `apps/admin/src/modules/billing/features/account-limits/account-limits.section.test.tsx`
- `apps/admin/src/modules/packages/features/trial-settings/trial-settings.page.test.tsx`
- `apps/api/src/modules/core/entitlements/domain/limit-rules.spec.ts`
- `apps/api/test/integration/trial-and-limits.int-spec.ts`
- `apps/dashboard/src/lib/limit-gate.test.tsx`
- `apps/dashboard/src/lib/limits.test.ts`
- `apps/dashboard/src/lib/plan-banner.test.tsx`
<!-- /code-map -->
