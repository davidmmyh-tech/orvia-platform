# Deleting accounts and users (customer accounts, part C)

**Apps:** api, dashboard
**Status:** built (2026-12-12); the purge can be paused with `account_purge_paused`

## Purpose

A customer can leave Orvistra and take their data out. Only an account's owner deletes it: everything stops at once, and the data is deleted after a 14-day grace period in which they can change their mind. The owner's user goes with it, unless they also work in another account. Someone who owns no account deletes their own user at once. Before confirming, the dialog tells the person exactly what will go. Deleting a single workspace is part B.

## Main flow

```mermaid
sequenceDiagram
    participant Owner as Dashboard (owner)
    participant API
    participant Job as Worker (daily job)
    participant Mail as Email port
    Owner->>API: deletion preview
    API-->>Owner: what goes: account, workspaces, people, your user or not
    Owner->>API: request deletion (password confirmed)
    API->>API: account_deletions row, due in 14 days
    API->>Mail: "deletion started" to the owner, with the date
    alt within 14 days
        Owner->>API: cancel deletion
        API->>Mail: "deletion canceled" to every member
    else 14 days pass
        Job->>API: purge due deletions
        API->>API: delete the account; then the owner's user, if it goes (rules below)
        Job->>Mail: "account deleted" to everyone who was in it, "user deleted" to the owner if their user went
    end
```

- **Only the owner deletes the account** (roles: [members-and-workspaces.md](members-and-workspaces.md#roles)). A user owns at most one account.
- **Deleting the account keeps the owner's user while they work in another account**, as an admin or a member there. Otherwise their user goes with it.
- **The user is decided at the purge, not at the request.** The purge deletes the owner's user if they are in no other account by then. So leaving their last other account during the 14 days means the user goes; joining one means it stays.
- **The account stops at once, not in 14 days.** From the request on, nobody can open its workspaces or change it. The owner can still export and cancel; admins and members can still leave.
- **Members' users stay.** A member may be in other accounts. After the purge, a member left in no account still signs in, sees "No workspace yet", and can start their own account or delete their user.
- **"Delete my user" without an account of one's own is immediate.** Their sign-in and their place in other accounts are all that goes.
- **"Delete my user" for an owner** schedules their account the same way, and their user goes with it at the purge even if they work in other accounts: they asked for their user to go (`with_user`). If the account is already scheduled, its deletion now takes the user too.
- **Each purge is one transaction.** The database deletes workspaces, members, access rows and invites with the account (`ON DELETE CASCADE`), then the user if it goes, with their sessions and tokens. Each later feature that stores work or files adds its own step to the purge, with a test.

```mermaid
stateDiagram-v2
    [*] --> active
    active --> scheduled: accounts_requestDeletion
    scheduled --> active: accounts_cancelDeletion
    scheduled --> completed: purge job, 14 days later
    completed --> [*]
```

## Data

```mermaid
erDiagram
    accounts ||--o| account_deletions : "scheduled for"
```

- **`account_deletions`:** account id, requested by (user id), requested at, due at, status (`scheduled`, `canceled`, `completed`), with user (asked through "Delete my user"), user deleted (yes or no, set by the purge), finished at. Ids and dates only, and no foreign keys, so the row stays after the account and user are gone: it is the record that the deletion happened, and when.
- **At most one `scheduled` row per account** (a partial unique index). A canceled request stays as `canceled`; asking again adds a new row.

## Routes

### Pages (dashboard)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/accounts/{accountId}/settings` (new: export, delete account) | the account's owner | an admin or member: `/`; signed out: `/sign-in?redirect=…` |
| `/accounts/{accountId}/deletion` (scheduled: the date, what goes, Export, Cancel deletion) | the account's owner, while a deletion is scheduled | nothing scheduled: `/accounts/{accountId}/settings`; an admin or member: `/` |
| `/settings/profile` (adds "Delete my user") | signed in | part A |

The owner reaches account settings from "Account settings" in the user menu at the foot of the side bar. While a deletion is scheduled, the account's other pages open its deletion page for the owner (`/` for an admin), its workspaces leave the workspace menu, and `/w/{id}` sends to `/`. "Your accounts" on the profile shows the account as being deleted, with its date, and for the owner a link to its deletion page. `/` with no other workspace lists the accounts being deleted, instead of "No workspace yet".

### API

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `POST /v1/accounts/{accountId}/exports` | `accounts_requestExport` | the account's owner, also while a deletion is scheduled |
| `GET /v1/accounts/{accountId}/exports/latest` | `accounts_latestExport` | the same |
| `GET /v1/accounts/{accountId}/exports/{exportId}/file` | `accounts_downloadExport` | the same |
| `GET /v1/accounts/{accountId}/deletion` | `accounts_deletion` | the account's owner: the preview, or the scheduled deletion |
| `POST /v1/accounts/{accountId}/deletion` | `accounts_requestDeletion` | the account's owner, password entered in the last 10 minutes |
| `DELETE /v1/accounts/{accountId}/deletion` | `accounts_cancelDeletion` | the account's owner, while a deletion is scheduled |
| `GET /v1/me/deletion` | `me_deletionPreview` | signed in: what "Delete my user" would delete |
| `DELETE /v1/me` | `me_delete` | signed in, password entered in the last 10 minutes |
| `DELETE /v1/admin/customer-accounts/{accountId}` | `customerAccounts_delete` | staff, `admin` |

**The preview is the API's**, so the dialog and the deletion use the same rule. It lists: the account and its workspaces, how many other people lose access, whether the user goes too (and if not, the accounts that keep it), and the date. "Delete my user" lists the account they own, if any, and the accounts they leave.

`me_delete` deletes the user of someone who owns no account at once. For an owner it schedules their account, as `accounts_requestDeletion` would, with their user.

`auth_me` adds each account's `deletionScheduledFor` (a date, or null) and `workspaceNames` (the names of the workspaces the caller can open there, also while it is being deleted), and leaves out of `workspaces` those of accounts scheduled for deletion. While a deletion is scheduled, every other route under `/v1/accounts/{accountId}/…` and `/v1/workspaces/{workspaceId}/…` answers `account_pending_deletion` (403), except the routes marked `@DuringDeletion`: the three export routes, `accounts_deletion`, `accounts_cancelDeletion`, `members_leave`, and billing's reads (`subscriptions_get`, `payments_list`, `payments_get`, `lines_list`, `addOns_list`, `usage_get`).

## Actions

```mermaid
flowchart LR
    settings["/accounts/{id}/settings"] -- Export --> file[ZIP download]
    settings -- "Delete account" --> confirm[dialog: preview, password]
    profile["/settings/profile"] -- "Delete my user" --> confirm
    confirm -- "an account scheduled" --> deletion["/accounts/{id}/deletion"]
    confirm -- "user deleted now" --> signin["/sign-in"]
    deletion -- Export --> file
    deletion -- "Cancel deletion" --> ws["/w/{workspaceId}"]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Export data | account settings or deletion page; owner | `accounts_requestExport`, then `accounts_latestExport` every 3 seconds | the page says the export is being prepared and that an email follows; it can be left | once ready: Download (with the size) and the date it expires; `accounts_downloadExport` sends the ZIP. Failed: says so, and the button asks again |
| Delete account | account settings, dialog with the preview and password; owner | `accounts_deletion`, `auth_confirmPassword`, then `accounts_requestDeletion` | waits; dialog cannot close | the deletion page with the date; email to the owner; wrong password under its field |
| Delete my user | profile, dialog with the preview and password; anyone signed in | `me_deletionPreview`, `auth_confirmPassword`, then `me_delete` | waits; dialog cannot close | owning no account: signed out everywhere, `/sign-in` says the user was deleted, email sent. An owner: their account is scheduled with their user; `/` lists it with its date |
| Cancel deletion | deletion page; owner | `accounts_cancelDeletion` | waits | the account works again, back to its first workspace; every member emailed; `not_found` when nothing is scheduled |
| Leave a scheduled account | "Your accounts", confirm; admin or member | `members_leave` | waits | as in part B |
| Delete account (staff) | admin `/accounts/{id}`, dialog where the word `delete` is typed; staff `admin` | `customerAccounts_delete` | waits; dialog cannot close | the account is gone at once and the admin returns to `/accounts`; its people are emailed; `not_found` |

## Rules and edge cases

- **Who:** only an account's owner exports, deletes or cancels it. Anyone can delete their user. Deleting needs the password entered in the last 10 minutes; the dialog always asks for it.
- **The dialog tells everything before the password:**
  - the account and each workspace that will be deleted with its work, and how many other people lose access;
  - that nobody can work in it from now on, and that it is deleted on the date shown unless they cancel;
  - whether their user goes too: "Your user is deleted with it", or "Your user stays, because you also work in {accounts}";
  - for "Delete my user", the accounts they leave;
  - not built yet: that records the law requires are kept (payments and the credit ledger, without the account: data-retention.md) and that they can export first. The dialog shows only the four points above; Export is the button beside it on the settings page.
- **Invites into an account being deleted** are refused (`account_pending_deletion`) on preview and accept. They work again if the deletion is canceled.
- **Export** is one ZIP file: `data.json` (the account's id and creation date, its workspaces, members with name, email, role and workspaces, each workspace's brief with the products written in it, its business details as typed (the address too while it is private: it is the account's own data), its brand colours and fonts, and open invites) a `products/<workspaceId>.csv` per store that has products (the same file the products page exports: [catalog.md](../commerce/catalog.md), Exporting products), and a `files/` folder with every file the account's work holds, one folder per workspace id (images, assets, models and any other file later plans store). `data.json` carries an `exportVersion`, raised when its layout changes. No password hashes, tokens or session data. Not in the export yet: what later features store outside the brief, the brand and the files (the store's orders, shoppers and discounts, the site's settings and custom pages, campaigns, posts, tasks and chats, payments). `data.json` lists every file with its id, kind, name, type, size and its path in the ZIP; thumbnails are left out. A file whose blob cannot be found is listed with `missing: true` and the export goes on.
- **Export is a job.** Asking creates an `AccountExport` and queues it; the worker writes the ZIP to storage as a stream (never whole in memory) at `exports/<accountId>/<exportId>.zip`, then emails the person who asked (`export_ready`) a link to account settings: downloading needs the owner's session, so the link alone opens nothing. An account has one export at a time: asking while one is being prepared answers that one, and a new one replaces the last. A ready export can be downloaded for 7 days, then it is deleted (retention rule `exports.exports`). A build that fails is retried 5 times with backoff, then marked `failed`. An export does not count against the account's storage.
- **The purge and files.** Deleting the account's rows queues every blob they named (files, thumbnails, exports) through the database trigger of files-and-storage.md; the worker removes them within minutes.
- **Grace period: 14 days**, counted from the request. Canceling restores everything as it was: nothing is deleted before the purge.
- **The purge** runs daily, started by the retention run as the rule `accounts.purge` (data-retention.md); it has no job of its own. It takes each `scheduled` row whose due date has passed, deletes the account (and the user, by the rule above) in one transaction, marks the row `completed`, then sends the emails. One summary log line per run: counts only. A deletion that fails is retried the next day and logged at `error`; the others go on.
- **Pausing the purge:** the staff flag `account_purge_paused` (off by default, so the purge runs) holds every purge during an incident, with no deploy. `retention_paused` holds it too, with every other retention rule. Due deletions wait, still scheduled, and run on the first day after it is turned off. Asking and canceling keep working.
- **Emails,** each in the reader's language:
  - the owner: deletion started (with the date and how to cancel), account deleted at the purge, and user deleted if their user goes;
  - admins and members of the account: deletion canceled, account deleted. They get no email when it starts; the account stops for them then and shows as being deleted;
  - someone deleting their own user at once: user deleted, sent to the address being deleted.
- **Invites the deleted person sent** to other accounts stay valid; the inviter shows as nobody.
- **The plan ends with the request** (built with billing): asking ends the account's live subscription at once (`Subscriptions.cancelForDeletion`, reached through `AccountLifecycle.onDeletionScheduled`), with no refund, and its other workspaces are locked as for any account with no plan. Canceling the deletion does not bring the plan back: the owner chooses one again. Payments are kept without the account (`ON DELETE SET NULL`), their lines losing the workspace names. The dialog does not say any of this yet (not built yet).
- **Providers:** the purge calls no provider. Orvistra stores no contacts at the email provider, keeps only the payment provider's ids (no card data), and files are on the server's own disk, removed as said above.
- **Logs** hold ids only (backend-logging rules), so they need no clean-up. Database backups age out on their normal schedule.
- **Audit events:** `account.deletion_requested`, `account.deletion_canceled`, `user.deleted` (deleted at once, actor: the user), `account.deleted` (actor: system; notes whether the user went). Ids and dates only.
- **Arabic:** every page, error and email in English and Arabic; dates through `Intl` in the reader's language.

## Admin controls

- **No flag on asking for deletion.** People can always delete their data, so there is no switch that stops them.
- **Kill switch for the purge:** `account_purge_paused`, above.
- **Staff delete an account at once** (decided 2026-12-23, for test accounts and an owner who asks): `AccountDeletions.deleteNow`, from the account's admin page. There is no grace period and no way back. It is the purge of a deletion due now, never a second way of deleting: the plan ends as when the owner asks, the owner's user goes when they are in no other account, the account's people get `account_deleted`, and `account.deleted` is recorded with the staff member as the actor (`byStaff`). A deletion the owner already scheduled is the one purged. Being by hand, it is not held by `account_purge_paused`. It is a clean start: the owner's email loses its mark for the free credits (`FreeCredits.forget`), so signing up again with it gives them again. An owner who deletes their own account keeps the mark ([free-account.md](../billing/free-account.md)).
- **Monitoring and staff view (part D):** deletions scheduled, canceled and completed, and the purge job's last run and failures, in the account views of part D. Staff can see a deletion's status but cannot undo a completed one.

## Decisions

Agreed 2026-12-12:

1. Deleting an account deletes the owner's user too, unless they work in another account (as an admin or a member). The dialog tells everything before confirming. (Changed the same day from "unless they administer another account": a user now owns at most one.)
2. Members of a deleted account are emailed when it is canceled and when it is deleted, not when it starts.
3. A staff flag pauses the purge (`account_purge_paused`).
4. Export includes every file the account's work holds (images, assets, models), next to its data.
5. Only the owner deletes an account; a user owns at most one, and ownership never moves (members-and-workspaces.md, Roles).
6. "Delete my user" for an owner takes their user with the account, even while they work in other accounts.

## Links

- Swagger operations: `accounts_deletion`, `accounts_requestDeletion`, `accounts_cancelDeletion`, `accounts_requestExport`, `accounts_latestExport`, `accounts_downloadExport`, `me_deletionPreview`, `me_delete`
- Code: `apps/api/src/modules/core/accounts/domain/account-deletions.ts` (the rules), `retention.ts` (the rule that starts the purge), `apps/api/src/modules/core/exports` (the export and its job); dashboard `modules/account` (settings, deletion) and `modules/settings` (Delete my user)
- Log events: `accounts.deletion_requested`, `accounts.deletion_canceled`, `accounts.account_purged`, `accounts.purge_ran`, `accounts.purge_failed`, `accounts.purge_paused`, `accounts.user_deleted`, `accounts.deleted_by_staff`; for the export `exports.requested`, `exports.built`, `exports.retrying`, `exports.failed`, `exports.downloaded` (ids, counts and sizes only)
- Plan: `plans/01-customer-accounts.md` (Delete my user; Delete account and data)
- Part B: [members-and-workspaces.md](members-and-workspaces.md) (deleting one workspace)

## Code map

<!-- code-map
start: apps/api/src/modules/core/accounts/domain/account-deletions.ts
files:
  apps/api/src/modules/core/accounts/domain/account-deletions.ts
  apps/api/src/modules/core/accounts/domain/account-lifecycle.ts
  apps/api/src/modules/core/accounts/domain/deletion.dto.ts
  apps/api/src/modules/core/accounts/accounts.jobs.module.ts
  apps/api/src/modules/customer/accounts/features/account-deletion/**
  apps/api/src/modules/customer/accounts/features/delete-me/**
  apps/dashboard/src/modules/account/features/delete-account/**
  apps/dashboard/src/modules/account/features/deletion/**
  apps/dashboard/src/modules/account/shared/deletion-summary.tsx
  apps/dashboard/src/modules/settings/features/delete-user/**
  apps/dashboard/src/lib/account-status*
  apps/api/test/integration/deleting-accounts-and-users.int-spec.ts
  apps/dashboard/e2e/deletion.spec.ts
uses:
  core/flags: `account_purge_paused` stops the purge without a deploy
  core/auth: deleting needs a recent password, and ends the person's sessions
  core/notifications: the emails before and after a deletion
  core/entitlements: a staff deletion clears the mark that the email had its free credits, so it can sign up again
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/accounts/domain/account-deletions.ts`. Deleting accounts and users. Only the owner deletes an account, and a user owns at most one.

**`apps/api/src/modules/core/accounts/`**

| File | What it is for |
| --- | --- |
| `accounts.jobs.module.ts` | What the worker needs of accounts: the purge of deleted accounts. It has no job of its own; the daily retention run starts it through the rule `accounts.purge` (retention.ts). |

**`apps/api/src/modules/core/accounts/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `account-deletions.ts` | Deleting accounts and users. Only the owner deletes an account, and a user owns at most one. | `Account`, `AccountDeletion`, `AccountRecoveryRequest`, `PaymentLine`, `User` |
| `account-lifecycle.ts` | Lets other modules act when something happens to an account, without the accounts module knowing them (billing imports accounts, so accounts cannot import billing). |  |
| `deletion.dto.ts` | What deleting an account deletes: the dialog shows it before the password, and the deletion page after. |  |

**`apps/api/src/modules/customer/accounts/features/`**

| File | What it is for |
| --- | --- |
| `account-deletion/account-deletion.controller.ts` | The owner reads what deleting the account deletes, schedules the deletion (14 days) and cancels it (deleting-accounts-and-users.md). |
| `delete-me/delete-me.controller.ts` | A person reads what deleting their user deletes, and deletes it (deleting-accounts-and-users.md). |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `account-status.tsx` | Pages that stay open while an account is suspended (admin-views-bounces-and-recovery.md): the user's own settings (leaving), and the owner's account settings and deletion page. |

**`apps/dashboard/src/modules/account/features/`**

| File | What it is for |
| --- | --- |
| `delete-account/delete-account.dialog.tsx` | UI only; see useDeleteAccount. Says everything that goes before asking for the password. |
| `delete-account/use-delete-account.ts` | Loads what goes (while open), confirms the password, then schedules the deletion. No markup. |
| `deletion/deletion.page.tsx` | A scheduled deletion: what goes and when, Export, and Cancel. UI only; see useCancelDeletion. |
| `deletion/use-cancel-deletion.ts` | The scheduled deletion, and canceling it. Waits for the API. |

**`apps/dashboard/src/modules/account/shared/`**

| File | What it is for |
| --- | --- |
| `deletion-summary.tsx` | What deleting the account deletes, from the API's preview: the dialog shows it before the password, the deletion page after (deleting-accounts-and-users.md, Rules). |

**`apps/dashboard/src/modules/settings/features/`**

| File | What it is for |
| --- | --- |
| `delete-user/delete-user.card.tsx` | UI only; see useDeleteUser. |
| `delete-user/use-delete-user.ts` | "Delete my user": loads what goes (while open), confirms the password, then deletes. A member is signed out at once (`onDeleted`); an admin's accounts are scheduled (`onScheduled`). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/auth` | deleting needs a recent password, and ends the person's sessions | `AuthenticatedUser`, `CurrentUser`, `DashboardLinks`, `UserSessionStore`, `assertRecentPassword`, `clearCustomerSessionCookie` |
| `core/entitlements` | a staff deletion clears the mark that the email had its free credits, so it can sign up again | `FreeCredits` |
| `core/flags` | `account_purge_paused` stops the purge without a deploy | `FeatureFlags` |
| `core/notifications` | the emails before and after a deletion | `Notifications` |

**Tests**

- `apps/api/test/integration/deleting-accounts-and-users.int-spec.ts`
- `apps/dashboard/e2e/deletion.spec.ts`
- `apps/dashboard/src/lib/account-status.test.tsx`
- `apps/dashboard/src/modules/account/features/delete-account/delete-account.dialog.test.tsx`
- `apps/dashboard/src/modules/account/features/deletion/deletion.page.test.tsx`
- `apps/dashboard/src/modules/settings/features/delete-user/delete-user.card.test.tsx`
<!-- /code-map -->
