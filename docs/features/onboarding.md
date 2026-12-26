# Onboarding

**Apps:** api, dashboard, admin
**Status:** built, behind the `onboarding` flag (decided 2026-12-23)

## Purpose

A new account is set up before it is used: the owner meets the team, tells it about the business, gives the brand and chooses the store's address, in that order and with no way around it. Then they land on the Team chat, which is the workspace's home from now on; the summary that was the home is the **Dashboard** page.

Only a new account's first workspace onboards (owner, 2026-12-23). Accounts made before this, and workspaces added later, never do.

## Main flow

```mermaid
flowchart LR
    verify[Email verified] --> intro[1 Meet the team]
    intro --> brief[2 Business brief]
    brief --> brand[3 Brand kit]
    brand --> store[4 Store address]
    store --> finish[Finish]
    finish --> chat[Team chat: the home]
    locked[Any other workspace page] -. while not finished .-> next[The next step]
```

```mermaid
stateDiagram-v2
    [*] --> onboarding: account opened at sign-up
    onboarding --> onboarding: a step is done
    onboarding --> onboarded: Finish, every step done
    onboarded --> [*]
    note right of onboarding: no onboarding at all for accounts opened before, or a workspace added later
```

- **Steps and when each is done.** The API works each out from the data, never from what the page says:
  - *Meet the team*: the six roles (`lib/roles/role-ids.ts`) and how "you approve" works. Done when the owner presses Continue (stored).
  - *Business brief*: the brief's four required sections (`isReady` in `brief-rules.ts`). It starts as on the brief page: one box, from which the team fills the brief, then the person reads and edits (workspace-brief.md).
  - *Brand kit*: a main logo and a main colour. Fonts already have defaults. It starts as on the brand page: the logo alone, and the colours are set from it (brand-assets.md). A new rule (`brandReady` in the brand module), as the kit had no "set up" state. The colours can be taken from the logo in one click (`brand_colorsFromLogo`, the owner's ask): the API reads the logo small on its own server, with no model and no credits, and sets the main colour and an accent clearly apart from it (`logoPalette`, brand-assets.md).
  - *Store address*: the store's address and languages saved (`stores.set_up_at`). Building is free; publishing still needs a plan.
  
  A step whose feature is switched off (`workspace_brief`, `brand_assets`, `sites`) counts as done and is not shown.
- **Strict.** While the account onboards, every workspace page sends its owner to the next step. What stays reachable: the steps, account settings, billing, profile, language, Help, sign out. Steps already done can be opened again from the step list; a later step cannot until those before it are done.
- **Each step is the feature's own screen**, inside one onboarding page with the step list: the brief, brand and store pages are the same components as on their own addresses, so a rule lives once. The page reads `me` again whenever the workspace's own data changes, so a step shows done as soon as the API says so; Next waits for it.
- **Finish** is offered once every step is done; it records the account as onboarded and opens the chat. Nothing is undone by finishing: everything entered stays in its feature.
- **The home is the chat.** `/w/{id}` shows the Team chat; `/w/{id}/chat` keeps working and leads there, with its chat (`?c=`). The summary moves to `/w/{id}/dashboard`. The side menu has the Team chat and the Dashboard above its groups. While onboarding, the page has no side menu and no search, and the team's notices are not told there (plan-and-tasks.md, Notices); the top bar keeps usage, help and the person's menu, without "Customize the menu".

## Data

- `accounts.onboarding_from`: when the account had to onboard (set when an account is opened, at sign-up or when someone who only joined others starts their own; null for every account opened before, which never onboard), with `onboarding_workspace_id` (its first workspace; set to null if that workspace is deleted, and then nothing is held).
- `accounts.intro_seen_at`, `accounts.onboarded_at`.
- No retention rule: timestamps on the account, gone with it.

## Routes

**Pages**

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/w/{workspaceId}/onboarding` (`?step=`; a step past the first not done opens that one) | the owner, while the account onboards | onboarded: `/w/{workspaceId}` |
| `/w/{workspaceId}/chat` | members | `/w/{workspaceId}`, keeping `?c=` |
| `/w/{workspaceId}` | members (the Team chat) | owner while onboarding: the next step |
| `/w/{workspaceId}/dashboard` | members (the summary that was the home) | owner while onboarding: the next step |
| every other `/w/…` page | as today | owner while onboarding: the next step |
| `/accounts/…`, `/settings/…`, and other accounts' workspaces | as today | never sent to onboarding |
| admin `/accounts` (the numbers) and `/accounts/{accountId}` (its onboarding, Skip) | staff admins | the admin's own refusals |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/auth/me` (each account gains `onboarding`: null, or its workspace, its steps and the next one) | `auth_me` | signed in |
| `POST /v1/accounts/{accountId}/onboarding/intro` | `onboarding_introSeen` | owner |
| `POST /v1/accounts/{accountId}/onboarding/finish` | `onboarding_finish` | owner; `onboarding_incomplete` until every step is done |
| `POST /v1/workspaces/{workspaceId}/brand/colors/from-logo` | `brand_colorsFromLogo` | owner and admins |
| `GET /v1/admin/customer-accounts/{accountId}/onboarding` | `staffAccounts_onboarding` | staff admin |
| `POST /v1/admin/customer-accounts/{accountId}/onboarding/skip` | `staffAccounts_skipOnboarding` | staff admin; `conflict` when the account is not onboarding |
| `GET /v1/admin/onboarding/summary` | `staffOnboarding_summary` | staff admin |

## Actions

| Action | Where, who | Endpoint | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Continue | step 1, owner | `onboarding_introSeen` | the button is busy | step 2 opens |
| Fill the brief from a description, save a section | step 2, owner | the brief's own (`brief_*`) | as on the brief page | Next is offered once the four sections are done |
| Add the logo (its colours follow), a main colour | step 3, owner | the brand kit's own | as on the brand page | Next once both are there |
| Save the address | step 4, owner | `store_save` | as on the website page | Finish is offered |
| Take colours from logo | step 3 and the brand page, owner and admins, once there is a main logo | `brand_colorsFromLogo` | the button is busy | the main colour (and an accent) set or changed; `brand_logo_missing`, `brand_logo_unreadable` |
| Finish | the last screen, owner | `onboarding_finish` | the button is busy | the Team chat; `onboarding_incomplete` names what is left |
| Skip onboarding | admin, an account's page, Onboarding section, staff admin (a recovery) | `staffAccounts_skipOnboarding` | waits | the account is onboarded; audited |

## Rules and edge cases

- **The API decides, the app follows.** The steps and the next one come from `auth_me`. The dashboard sends the owner there, and `onboarding_finish` refuses until the API agrees. The lock is the dashboard's: what an owner could reach with the API by hand while onboarding is only their own workspace's data.
- **Members:** an account onboards alone (`auth_me` answers onboarding to the owner only). The free account is its owner alone, and nobody can be invited while the workspace is locked to its steps.
- **A plan bought during onboarding** changes nothing: going live stays the paid switch, after.
- **Flag `onboarding`** (off by default like every flag): off, nobody is held, and `onboarding` reads null; an account that had not finished opens as usual, and is held again if the flag comes back on. A step whose own feature is off (`workspace_brief`, `brand_assets`, `sites`) is left out.
- **Admin monitoring** (under the accounts list): accounts onboarding now, how many wait at each step, finished in the last 7 days, and the median time to finish over 30 days. **Recovery:** staff admins skip it for an account (`account.onboarding_skipped`, audited).
- **Audit:** `account.onboarded`, `account.onboarding_skipped` (with the step it was at). **Logs:** `onboarding.intro_seen`, `onboarding.finished`, `onboarding.skipped` (ids only). The brief, brand and store steps log nothing of their own: each is worked out from its feature's data.
- **English and Arabic:** every step in both; the page follows the dashboard's direction.

## Code map

<!-- code-map
start: apps/api/src/modules/core/onboarding/domain/onboarding.ts
files:
  apps/api/src/modules/core/onboarding/**
  apps/api/src/modules/customer/onboarding/**
  apps/api/src/modules/admin/onboarding/**
  apps/api/test/integration/onboarding.int-spec.ts
  apps/dashboard/src/modules/onboarding/**
  apps/dashboard/src/lib/onboarding*
  apps/admin/src/modules/onboarding/**
  apps/dashboard/e2e/onboarding.spec.ts
uses:
  core/brand: what makes the brand step done (`brandReady`), and the colours set from the logo
  core/flags: the `onboarding` flag, and the flags that leave a step out
  core/accounts: only the account's owner takes the steps
  core/auth: who is signed in
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/onboarding/domain/onboarding.ts`. A new account's onboarding (docs/features/onboarding.md): whether it is held, its steps worked out from the data each time, and its end. The dashboard follows what this answers.

**`apps/admin/src/modules/onboarding/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the admin's onboarding views. Other code imports only from here. |

**`apps/admin/src/modules/onboarding/features/`**

| File | What it is for |
| --- | --- |
| `account-onboarding/account-onboarding.section.tsx` | An account's onboarding on its admin page (onboarding.md): where its owner is, and skipping it when they are stuck. Skipping is audited and cannot be undone. |
| `onboarding-numbers/onboarding-numbers.tsx` | Onboarding in numbers, for staff (onboarding.md): accounts held to it and the step each waits at, finished in the last week, and how long it takes. A stuck owner is helped from their account. |

**`apps/admin/src/modules/onboarding/shared/`**

| File | What it is for |
| --- | --- |
| `onboarding-labels.ts` | The admin's words for onboarding's steps, written in place (the admin is English only). |
| `onboarding.service.ts` | API calls of the admin's onboarding views (onboarding.md). |

**`apps/api/src/modules/admin/onboarding/`**

| File | What it is for |
| --- | --- |
| `onboarding.module.ts` | Admin routes for onboarding: its numbers, and skipping it for an account. |

**`apps/api/src/modules/admin/onboarding/features/`**

| File | What it is for |
| --- | --- |
| `onboarding/onboarding.controller.ts` | Staff watch onboarding and end it for an account whose owner is stuck (docs/features/onboarding.md). |

**`apps/api/src/modules/core/onboarding/`**

| File | What it is for |
| --- | --- |
| `onboarding.module.ts` | Public surface for other modules (they import only this file). |

**`apps/api/src/modules/core/onboarding/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `onboarding-rules.ts` | The steps of onboarding and which comes next (docs/features/onboarding.md). Pure: what each step needs is worked out from the data by `Onboarding`, and only put in order here. |  |
| `onboarding.dto.ts` | An account's onboarding while it lasts (docs/features/onboarding.md). |  |
| `onboarding.events.ts` | Log event names for onboarding (backend-logging skill). Ids only. |  |
| `onboarding.ts` | A new account's onboarding (docs/features/onboarding.md): whether it is held, its steps worked out from the data each time, and its end. The dashboard follows what this answers. | `Account` |

**`apps/api/src/modules/customer/onboarding/`**

| File | What it is for |
| --- | --- |
| `onboarding.module.ts` | Dashboard routes for a new account's onboarding. |

**`apps/api/src/modules/customer/onboarding/features/`**

| File | What it is for |
| --- | --- |
| `onboarding/onboarding.controller.ts` | The owner's own moves in onboarding (docs/features/onboarding.md). Its state is read in `auth_me`; the other steps save through their features' own routes. |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `onboarding.ts` | Where onboarding holds the owner (docs/features/onboarding.md): while the API answers an account onboarding in `me`, every page of its workspaces leads to its onboarding page; account, billing and profile pages are not workspace pages and stay open. |

**`apps/dashboard/src/modules/onboarding/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the onboarding module (a new account's first steps). Other code imports only from here. |
| `messages.ts` | Onboarding a new account (docs/features/onboarding.md). Arabic copy needs native review before launch. |
| `routes.tsx` | A new account's onboarding, at `/w/$workspaceId/onboarding` (docs/features/onboarding.md, Routes). |

**`apps/dashboard/src/modules/onboarding/features/`**

| File | What it is for |
| --- | --- |
| `onboarding/meet-team.tsx` | Onboarding's first step: who is on the team and how working with them goes. Markup only. |
| `onboarding/onboarding.page.tsx` | A new account's onboarding (docs/features/onboarding.md): the steps in order, each the feature's own screen (handed in by the route), and Finish once the API says every step is done. |
| `onboarding/onboarding.schema.ts` | Which step the onboarding page shows (docs/features/onboarding.md). Pure: the steps and whether each is done come from the API in `me`. |
| `onboarding/use-onboarding.ts` | The onboarding page's data and actions. No markup. |

**`apps/dashboard/src/modules/onboarding/shared/`**

| File | What it is for |
| --- | --- |
| `onboarding.service.ts` | API calls of the onboarding module. Its state is read in `me`. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | only the account's owner takes the steps | `AccountAccess`, `CurrentMember`, `Membership` |
| `core/auth` | who is signed in | `AuthenticatedUser`, `CurrentUser` |
| `core/brand` | what makes the brand step done (`brandReady`), and the colours set from the logo | `brandReady` |
| `core/flags` | the `onboarding` flag, and the flags that leave a step out | `FeatureFlags` |

**Tests**

- `apps/admin/src/modules/onboarding/features/account-onboarding/account-onboarding.section.test.tsx`
- `apps/admin/src/modules/onboarding/features/onboarding-numbers/onboarding-numbers.test.tsx`
- `apps/api/src/modules/core/onboarding/domain/onboarding-rules.spec.ts`
- `apps/api/test/integration/onboarding.int-spec.ts`
- `apps/dashboard/e2e/onboarding.spec.ts`
- `apps/dashboard/src/lib/onboarding.test.ts`
- `apps/dashboard/src/modules/onboarding/features/onboarding/onboarding.page.test.tsx`
- `apps/dashboard/src/modules/onboarding/features/onboarding/onboarding.schema.test.ts`
<!-- /code-map -->
