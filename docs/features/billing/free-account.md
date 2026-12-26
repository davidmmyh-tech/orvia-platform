# The free account and limits (billing, part B)

**Apps:** api, dashboard, admin, landing
**Status:** built (2026-12-12); limits always enforced since 2026-12-13; **the trial removed 2026-12-21**: an account with no plan is the free account

## Purpose

Every new account starts free, with no time limit and no card: the whole dashboard and the team work, and only **going live** needs a plan (publishing the store, connecting social accounts and posting to them). What the account can add (people, workspaces) is limited by what it has: the free account's limits, or the package it pays for (part C). Limits are enforced, always, by one service in the API; AI credits are counted in part D ([add-ons-and-credits.md](add-ons-and-credits.md)).

## Main flow: what an account may do

```mermaid
flowchart TD
    R[Invite someone / add a workspace] --> P{Paying subscription?}
    P -- "active or past_due" --> S[its current period's limits]
    P -- no --> N{Ever paid?}
    N -- no --> F[the free account: the owner alone, one workspace]
    N -- yes --> E[people as its last paid period stated, one workspace]
    S --> O[a staff override replaces one feature's limit; add-ons and gifts add on top]
    F --> O
    E --> O
    O --> C{used + 1 within the limit?}
    C -- yes --> OK
    C -- no --> L[refused: limit_reached with a plan, plan_required without one]
```

```mermaid
flowchart TD
    A[A person acts] --> K{Going live?}
    K -- "publish the store" --> W{Paying subscription with a website place?}
    K -- "connect a social account, a post goes out" --> M{Paying plan that includes marketing?}
    K -- "anything else: the team, campaigns, posts as drafts, the store, products, pages" --> Y[allowed; AI work spends credits]
    W -- yes --> Y2[published]
    W -- no --> R1[plan_required / website_not_paid]
    M -- yes --> Y3[connected / sent]
    M -- no --> R2["plan_required / feature_not_in_plan; a due post fails with reason plan_required"]
```

- **One service** (`Entitlements`) answers `limitFor(account, feature)` and `check(account, feature)`. Invites and workspaces call it inside the same transaction that writes, so two requests at once cannot both pass the last free place.
- **What counts:** `users` = the account's members (owner included) plus invites still waiting; `workspaces` = the account's workspaces that are not locked ([renewing-lines.md](renewing-lines.md)). `aiCredits` is a monthly balance (part D).
- **Unreadable limits refuse.** A stored limit that does not parse reads as 0, so a bad row never grants more.
- **Lower limits never delete anything.** An account above a new limit keeps everything; it only cannot add more until it is under it.
- `pending_payment` is not a plan: during a first payment the account is still the free account.

## The free account

- **No trial** (decided 2026-12-21, replacing the trial of 2026-12-12): there is no trial setting, no trial end, no trial emails and no trial card. `PlanSource` is `subscription` or `none`.
- **Limits** (`withoutPlan`): never paid, the owner alone (`FREE_USERS`, 1) and one workspace (`NO_PLAN_WORKSPACES`); a plan that ended keeps the people its last paid period stated and one workspace (decided 2026-12-15 and 2026-12-18). No monthly AI credits and no plan storage. Overrides of people and workspaces apply; overrides of credits and storage wait for a plan.
- **Everything but going live** (decided 2026-12-21): the AI team (campaigns, chat, roles, plans, tasks), posts kept as drafts on the calendar, the brief and brand, files, the store (built, edited and previewed), products, discounts and custom pages work with no plan, spending AI credits where AI works.
- **Going live** needs a plan: publishing the store needs a paying subscription and a website place (`plan_required`, `website_not_paid`, sites/store.md); connecting a social account needs a paying plan that includes marketing (`Entitlements.requireMarketing`: `plan_required`, or `feature_not_in_plan` with `details` `feature: marketing`). A post due while the plan does not include marketing (none, ended, or a plan without it) is not sent: it fails with the publish reason `plan_required`, and the calendar shows that reason on scheduled posts beforehand. A plan without marketing still uses the AI team: only social stays shut.
- **Free AI credits** (`FreeCredits`): staff set one number (`FreeAccountSetting.aiCredits`, 0 to 1,000,000; none until first saved). An account gets them **once, when it is activated** (`accounts.activated_at`: the owner's first sign-in, or staff verifying the sign-up), into the balance that never expires (ledger `free_given`). Never renewed, never expiring, kept when a plan starts or ends. A later change of the setting gives nobody more. **Once per owner email:** a one-way hash of the owner's email is kept (`free_credit_claims`) and stays after the user or account is deleted, only to refuse the credits a second time; nothing else of them is kept. The one exception is an account staff delete by hand, which clears the mark (deleting-accounts-and-users.md). When they are spent (with any packs bought earlier and gifts, which share the balance), new AI work is refused `credits_exhausted`, as with a plan (decided 2026-12-23, add-ons-and-credits.md); a pack is bought only with a plan.
- **Free storage** is the base storage every account has, plan or not (100 MB unless staff set another number, [files-and-storage.md](../files-and-storage.md)). A file past it with no plan is refused `plan_required`.
- **On the landing** (decided 2026-12-21): the pricing section opens with the free start's card, before the packages. Its numbers come from `packages_listPublic`'s `free` (people, workspaces, AI credits, storage), its words from the landing's code copy (English and Arabic). Saving the free credits or the base storage refreshes the landing.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/accounts/{accountId}/billing` (part C page) gains usage against each limit | members of the account | not a member: home |
| dashboard | every signed-in page of an account: the top bar's usage button (decided 2026-12-23: the plan, the AI credits and the storage are one item, where a chip, a credits link and a storage bar stood side by side) says "Free", or "Plan ended" and marked (decided 2026-12-21: a banner over every page took the pages' room); its panel says what works and what going live needs, with Choose a plan (owner) or Ask the owner (others); not while the account is being deleted, nor on the go-live pages, where the marketing notice says it | members | — |
| admin | `/packages/free` (the free account: its AI credits, the base storage shown, the numbers), linked from Packages | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/accounts/{accountId}` gains a Plan limits section: usage and overrides | staff, `admin` | as part D |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/usage` | `usage_get` | members |
| `POST /v1/accounts/{accountId}/plan-request` | `planRequest_send` | admins and members, while there is no plan; once a day each |
| `GET /v1/admin/free-account` | `freeAccount_get` | staff, `admin` |
| `PUT /v1/admin/free-account` | `freeAccount_update` | staff, `admin` |
| `GET /v1/admin/customer-accounts/{accountId}/limits` | `customerAccounts_getLimits` | staff, `admin` |
| `PUT /v1/admin/customer-accounts/{accountId}/overrides/{feature}` | `customerAccounts_setOverride` | staff, `admin` |
| `DELETE /v1/admin/customer-accounts/{accountId}/overrides/{feature}` | `customerAccounts_clearOverride` | staff, `admin` |

`packages_listPublic` adds `free`: the free start's numbers. `auth_me` adds, on each account, its plan source (`subscription` or `none`), whether a paid plan ended (`planEnded`) and its usage, so every page can show the chip without another call. `usage.includesMarketing` says whether the account may go live on social. Clearing an override takes its reason in the request body. Inviting and adding a workspace keep their endpoints and gain `limit_reached` and, at the limit with no plan, `plan_required`.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Invite someone | members page (existing); owner, admins | `invites_create` | waits | sent; `limit_reached` (users), `plan_required` (the free account has the owner alone) |
| Add a workspace | workspaces page (existing), or the workspace menu; owner, admins | `workspaces_create` | waits | added; `limit_reached` (workspaces), `plan_required` |
| Buy more | at the people limit, in place of Invite someone; owner. At the workspace limit it opens the customise page ([customize-a-plan.md](customize-a-plan.md)), or says "not on sale" while a slot cannot be bought. Admins see it disabled, with who can buy. With no plan: "Choose a plan" | none: opens billing with that add-on's dialog (`?buy=`) | none | see Add more (add-ons-and-credits.md) |
| See usage | `…/billing`; members | `usage_get` | loading rows | "1 of 1 people", "Unlimited" |
| Choose a plan | the top bar's usage panel, the billing page, and where going live is refused; owner | none: the plans page, then customise and pay ([customize-a-plan.md](customize-a-plan.md)) | none | as subscribing (subscriptions-and-payments.md) |
| Ask the owner | the same places; admins and members | `planRequest_send` | waits | "We emailed the owner" (`plan_requested`); asked already today shows as done (`rate_limited`); `conflict` once there is a plan |
| Set the free credits | admin `/packages/free`, a locked summary that opens to edit; `admin` | `freeAccount_update` (with its revision) | waits | saved, the landing refreshes; `validation_failed`, `conflict` (saved by someone else) |
| Set or clear an override | admin account page, dialog: feature, limit or unlimited, reason; `admin` | `customerAccounts_setOverride` / `_clearOverride` | waits | saved, audited |

The app knows each account's limits from `auth_me` (its `usage`, the same as `usage_get`), so it shows Buy more, or Choose a plan where going live is shut, before anyone tries. `me` is refetched after every change that moves usage; the API still checks every add, and a refusal that slips past a stale `me` shows in the form that was refused.

## Rules and edge cases

- **Checked in the API only** where something is added or goes live; the UI may hide a button, but the API decides.
- **A plan that ends** (canceled, a payment that failed for good) brings the account back to no plan: people stay as its last paid period stated, one workspace stays in use and the others are locked until a plan returns, nothing is deleted ([renewing-lines.md](renewing-lines.md)); the store goes unavailable and posts stop going out; monthly credits stop, the free credits left and packs and gifts stay.
- **Work in progress pauses** when the plan ends and resumes after payment: nothing is lost. Posts are checked before each send.
- **Per account:** someone in two accounts goes live in the one with a plan.
- **Suspension** (plan 01, part D) is separate: a suspended account is blocked whatever its plan.
- **Overrides** replace one feature's limit for one account (a number or unlimited), until staff clear it, whatever the plan; they do not create a plan where there is none. With no plan only the overrides of people and workspaces apply; those of credits and storage wait for a plan.
- **Arabic:** banners, usage, refusals and the landing card in English and (Egyptian) Arabic.

## Admin controls

- **No flag:** limits are always enforced (decided 2026-12-13). Staff overrides change one account's limit when enforcement is wrong for it; gifts add on top (gifts.md).
- **The free credits:** one number on `/packages/free`; 0 gives none.
- **Monitoring** (on `/packages/free`): free accounts now (activated, with no paying subscription), accounts given free credits in the last 30 days, and refusals in the last 30 days for each of: the users limit, the workspaces limit, no plan. A file refused for a full storage is counted too (`limit_refused_storage`) and shown with the storage settings (files-and-storage.md).

## Audit and log events

- **Audit:** `free_account_settings.updated` (before, after), `account.limit_override_set` and `account.limit_override_cleared` (feature, limit, reason).
- **Log:** `entitlements.refused` (account, feature or `marketing`, reason), `plan_requests.asked` (account, requester), `entitlements.override_set` / `_cleared`, `free_account.credits_given`, `free_account.credits_not_given` (with why: none set, no owner, the email had them), `free_account.claim_forgotten` (staff deleted the account by hand), `credits.free_given`, `packages.free_account_saved`; `entitlements.website_given` / `_removed` when staff give one workspace a website (sites/store.md).

## Decided

From plan 05 (2026-12-12): limits set by what the account pays for; lower limits never delete; users count members plus waiting invites; checked in the API, never only in the UI. 2026-12-13: limits are always enforced, without a flag; with no plan the owner gets Choose a plan and others Ask the owner. 2026-12-15: with no plan the account keeps its people and edits its work. 2026-12-21 (the owner): **the trial is removed**; a new account is free with no time limit: the owner and one workspace, the whole dashboard, free AI credits staff set (once, never expiring, once per email) and the base storage; going live (publishing the store, connecting and posting to social) needs a plan; the landing shows the free start.

## Open questions

None. How long an account with no plan keeps its data: docs/later-decisions.md.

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
  apps/api/src/modules/core/packages/domain/free-account*
  apps/api/src/modules/customer/billing/features/usage/**
  apps/api/src/modules/customer/billing/features/plan-request/**
  apps/api/src/modules/admin/billing/features/account-limits/**
  apps/api/src/modules/admin/packages/features/free-account/**
  apps/admin/src/modules/billing/features/account-limits/**
  !apps/admin/src/modules/billing/features/account-limits/account-gifts.tsx
  apps/admin/src/modules/packages/features/free-account/**
  apps/dashboard/src/modules/billing/features/overview/usage-list.tsx
  apps/dashboard/src/lib/limits*
  apps/dashboard/src/lib/limit-gate*
  apps/dashboard/src/lib/plan-banner*
  apps/dashboard/src/lib/usage-menu*
  apps/dashboard/src/lib/use-ask-owner.ts
  apps/api/test/integration/free-account.int-spec.ts
uses:
  core/notifications: the request sent to the owner to choose a plan, and the email hash
  core/accounts: who is a member of the account or workspace, and with which role
  core/auth: the signed-in person who acts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/entitlements/domain/entitlements.ts`. Answers what an account may add (free-account.md): a paying subscription's current period, else the free account's limits, with staff overrides, add-ons and gifts in place. The one place limits are checked.

**`apps/admin/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `account-limits/account-limits.dialogs.tsx` | The dialogs of one account's limits: set or clear an override, give or take back a gift (free-account.md, gifts.md). UI only. |
| `account-limits/account-limits.schema.ts` | Pure rules, the same as the API's: a reason for every change, a whole number or unlimited. |
| `account-limits/account-limits.section.tsx` | One account's plan source, usage against its limits, overrides, add-ons and AI credits, on its admin page (free-account.md, add-ons-and-credits.md). UI only. |
| `account-limits/use-account-limits.ts` | Data and actions for one account's limits: its plan and usage, overrides, gifts and the credit ledger (free-account.md). No markup. |

**`apps/admin/src/modules/packages/features/`**

| File | What it is for |
| --- | --- |
| `free-account/free-account.page.tsx` | The free account (billing/free-account.md): what it is, the AI credits a new account gets once, the free storage (set under Storage), and the numbers to watch. Staff admins only (the route and the API check). |
| `free-account/free-account.schema.ts` | The free account form's rules (billing/free-account.md). Pure. |
| `free-account/use-free-account.ts` | The free account page's data and its one form (billing/free-account.md). No markup. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `limits.prisma` | ---- The free account and limits (docs/features/billing/free-account.md) ---- |

**`apps/api/src/modules/admin/billing/features/`**

| File | What it is for |
| --- | --- |
| `account-limits/account-limits.controller.ts` | One account's usage and limit overrides, on its admin page (free-account.md). Staff admins. |

**`apps/api/src/modules/admin/packages/features/`**

| File | What it is for |
| --- | --- |
| `free-account/free-account.controller.ts` | The free account (billing/free-account.md): the AI credits a new account gets once, and the numbers to watch. |

**`apps/api/src/modules/core/entitlements/`**

| File | What it is for |
| --- | --- |
| `entitlements.jobs.module.ts` | Public surface, for tests. |
| `entitlements.module.ts` | The free account and limits (docs/features/billing/free-account.md): what an account may add, and the free account's credits; and its AI credits (add-ons-and-credits.md). |
| `retention.ts` | Retention rules of limits, gifts and credits (data-retention.md): most go with the account; the credit ledger is kept. |

**`apps/api/src/modules/core/entitlements/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `entitlements.dto.ts` | A gift as the account's people see it: what was given, and staff's words if any. Never the reason. |  |
| `entitlements.events.ts` | Log event names for limits (backend-logging skill). Ids, features and counts only. |  |
| `entitlements.ts` | Answers what an account may add (free-account.md): a paying subscription's current period, else the free account's limits, with staff overrides, add-ons and gifts in place. The one place limits are checked. | `AccountLimitOverride`, `Workspace` |
| `errors.ts` | The refusals of limits and credits, each with its `errorCode` and details: a limit reached, no plan, storage full, credits used up. |  |
| `free-credits.ts` | The free account's AI credits (free-account.md): given once, at activation, as staff set them then, into the balance that never expires; once per owner email, even after the account is deleted. | `Account`, `FreeCreditClaim` |
| `limit-rules.ts` | Pure rules of an account's limits (free-account.md): which features are counted, where the limits come from (a paying subscription, else the free account's), what add-ons and gifts add, and storage sizes. |  |
| `plan-requests.ts` | "Ask the owner" (free-account.md): someone who is not the owner asks the owner, by email, to choose a plan. Only while the account has none. |  |

**`apps/api/src/modules/core/packages/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `free-account-settings.ts` | The free account's one setting (free-account.md): the AI credits a new account gets once. A save changes only accounts activated afterwards, and refreshes the landing, whose pricing shows the free start. | `FreeAccountSetting` |
| `free-account.dto.ts` | The free account page: the setting, and the numbers staff watch. |  |

**`apps/api/src/modules/customer/billing/features/`**

| File | What it is for |
| --- | --- |
| `plan-request/plan-request.controller.ts` | "Ask the owner" while the account has no plan (free-account.md). |
| `usage/usage.controller.ts` | What the account uses against its plan's limits (free-account.md). |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `limit-gate.tsx` | The add button (`children`) while the account can add one more `feature`. |
| `limits.ts` | Why adding one more `feature` would be refused, from `me` (free-account.md): what is in use has reached the limit, add-ons and gifts included. |
| `plan-banner.tsx` | The ways on from an account with no plan (billing/free-account.md): the owner's way to the plans, and anyone else's way to ask the owner. |
| `usage-menu.tsx` | The account's plan and what it has left, as one item of the top bar (decided 2026-12-23: the bar had a chip, a credits link and a storage bar side by side). |
| `use-ask-owner.ts` | "Ask the owner" (free-account.md): only while the account has no plan; waits for the API. Already asked today counts as done. |

**`apps/dashboard/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `overview/usage-list.tsx` | Each limit with what is in use: "2 of 3", "Unlimited", what add-ons added; then the AI credits left, with help when they are low. UI only. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account or workspace, and with which role | `AccountAccess`, `CurrentMember`, `DuringDeletion`, `Membership` |
| `core/auth` | the signed-in person who acts | `AuthenticatedUser`, `CurrentUser` |
| `core/notifications` | the request sent to the owner to choose a plan, and the email hash | `Notifications`, `emailHash` |

**Tests**

- `apps/admin/src/modules/billing/features/account-limits/account-limits.section.test.tsx`
- `apps/admin/src/modules/packages/features/free-account/free-account.page.test.tsx`
- `apps/api/src/modules/core/entitlements/domain/limit-rules.spec.ts`
- `apps/api/test/integration/free-account.int-spec.ts`
- `apps/dashboard/src/lib/limit-gate.test.tsx`
- `apps/dashboard/src/lib/limits.test.ts`
- `apps/dashboard/src/lib/usage-menu.test.tsx`
<!-- /code-map -->
