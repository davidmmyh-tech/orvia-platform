# Admin views, email bounces, owner recovery and suspension (customer accounts, part D)

**Apps:** api, dashboard, admin
**Status:** built 2026-12-12

## Purpose

Four things that let staff support customers once parts A to C are live:

- **Owner recovery.** An owner who lost both the email address and the password has no way back in: a reset needs the mailbox. Often they do not even remember which address they used. They fill a recovery request, staff read the answers, find the account and compare by hand, and an admin moves the owner's sign-in to a new address. Ownership never moves; only the address changes. A deleted account cannot be recovered; the person signs up again.
- **Email bounces.** When an address bounces or marks our email as spam, Resend tells the API, and Orvistra stops sending to it. A signed-in user whose address stopped working is told, so they can change it.
- **Admin views.** Staff see the customer accounts, their members, workspaces, deletion status and recent actions, and the numbers that show whether sign-up, sign-in and email work. Read-only, except recovery, lifting a suppression, suspending and deleting an account at once.
- **Suspension.** A staff admin stops an account by hand, with a reason its people see. Nobody works in it until the suspension is lifted; they can still take their data out or leave. Manual for now: nothing suspends an account by itself.

Members and admins of an account who lose their email do not need recovery: the owner invites their new address.

## Main flow: owner recovery

```mermaid
sequenceDiagram
    participant P as Person (signed out)
    participant API
    participant Mail as Email port
    participant Ed as Staff editor
    participant Ad as Staff admin
    P->>API: recovery request (new email, answers; old email if remembered)
    API-->>P: "We received your request" (same answer always)
    API->>Mail: confirm link to the new address
    P->>API: open the link (new address confirmed)
    Ed->>API: read the answers
    Ad->>API: link the request to the account it describes
    API->>Mail: notice to the owner's current address
    Ad->>API: approve (24 hours after linking at the earliest)
    API->>API: owner's email changed, every session ends
    API->>Mail: set-password link to the new address
    API->>Mail: "the owner's email changed" to the account's members
```

- **The answer never says whether the account exists.** Every confirmed request waits for staff, matched or not.
- **The new address is confirmed first** (link valid 24 hours), so a typo cannot hand the account to a stranger's mailbox, and staff only review requests whose new address works.
- **The old email is optional**, because the main case is an owner who does not remember it. When it is given and belongs to an owner, the request is linked to that account as soon as the new address is confirmed (by the system, not a staff member). Otherwise an admin finds the account from the answers (business and workspace names, team names) and links it; a request that fits no account is rejected.
- **The owner's current address is told** when the request is linked, in case they still read it: someone else may be trying to take the account. A signed-in owner also sees a banner with **This wasn't me**, which cancels the request at once.
- **The system never judges an answer.** It is a plain questionnaire: it stores what the person wrote and shows it to staff beside the account's records and recent actions. Staff read and decide; only an admin links, approves or rejects.
- **Approval** changes the owner's sign-in email to the new address, ends every session, removes open reset and email-change tokens, and sends a set-password link (24 hours) to the new address. Opening it sets the password and counts as verifying the address.

### Questions

Every question must be answered. Each takes free text (dates too: a person rarely knows the exact day); "I don't remember" is a valid answer, stored as null and shown to staff as such. The system marks nothing as right or wrong. The questions are fixed: the API's `RECOVERY_QUESTIONS` lists their keys in order.

| Group | Questions |
| --- | --- |
| You | your name; the new email you want to use; the email you signed up with (or "I don't remember") |
| Your business | business or workspace name; roughly when the account was created; subscription plan |
| Workspaces | how many; their names; the brands or products marketed in them |
| Your team | how many people; their names or emails; invites not accepted yet; the last person invited |
| Billing | last payment (date and amount); last invoice number |
| Recent activity | last sign-in (when, from where); last change to a workspace; last invite sent; last change to the team; last export; last change to billing |

The request's page shows the linked account's owner, members, workspaces and recent actions, not its plan or payments: an admin compares the subscription and payment answers on the account's own page (`/accounts/{accountId}`, its billing sections), which editors cannot open. The form follows the long-form rule: one group at a time, from a locked summary with Done and Cancel; Send is one action. It keeps no draft: answers about an account stay off the device.

### States

```mermaid
stateDiagram-v2
    [*] --> unconfirmed: auth_requestRecovery
    unconfirmed --> waiting: auth_confirmRecovery
    unconfirmed --> expired: 24 hours, link not opened
    waiting --> linked: recoveryRequests_link (staff admin), or the old email matched an owner
    waiting --> rejected: recoveryRequests_reject
    linked --> approved: recoveryRequests_approve (staff admin)
    linked --> rejected: recoveryRequests_reject
    linked --> canceled: "This wasn't me" (the owner)
    approved --> [*]
    rejected --> [*]
    canceled --> [*]
    expired --> [*]
```

- **Cooldown:** an admin can approve only once 24 hours have passed since the request was linked, so the owner's warning has a full day to be seen.
- **Linking needs a confirmed new address.** An `unconfirmed` request cannot be linked (`recovery_unconfirmed`), not even by its old email, and staff see it only as unconfirmed. So no owner is warned about a request whose sender never proved the new address.
- **Linking** is to an account that is not being deleted; the request then names its owner. An admin can unlink a wrong link before approving (back to `waiting`).
- **Stale requests:** approval checks again that the linked user is still the account's owner, and that the new email is not someone else's user. Otherwise it refuses (`recovery_stale`, `email_taken`) and the admin rejects the request.
- **Rejection** takes a reason (`no_account`, `not_convinced`, `other`) and a staff note. The person gets "we could not verify your request", never the reason.
- **Approval** takes a staff note: why the admin is convinced. It is kept with the request and in the audit event.

## Main flow: email bounces

```mermaid
flowchart TD
    R[Resend: bounced or complained] --> W[POST /v1/webhooks/email]
    W --> S{Signature valid?}
    S -- no --> X[401, logged]
    S -- yes --> P[Adapter turns it into our event]
    P --> U[Add the address to email_suppressions]
    J[send-email job] --> C{Address suppressed?}
    C -- yes --> K[Job ends as suppressed, counted, not retried]
    C -- no --> E[Send through the email port]
```

- **The adapter reads the webhook**, not the module: the email port gains a "read webhook" operation that checks the signature and returns our own event (`bounced` or `complained`, with the address). The simulator has one too, so tests send fake bounces through the same path. Every adapter passes the capability's contract tests.
- **Only permanent bounces suppress.** A temporary one (mailbox full) is logged and ignored. Complaints suppress at once.
- **Resend's own list:** Resend also stops sending to an address it suppressed. Lifting it there (Resend's dashboard; there is no API for it) sends `suppression.removed`, which lifts ours too. Lifting ours in the admin does not lift Resend's: the page tells staff to lift it there as well.
- **Idempotent:** a repeated event (the provider retries) finds the address already suppressed and changes nothing.
- **The suppression stops every email to that address**, including resets: they would not arrive anyway. The send job ends without calling Resend and is counted as `suppressed`.
- **The user is told:** `auth_me` adds `emailSuppressed`; the dashboard shows a banner on every page, "Our emails to {address} aren't arriving", with a link to the profile, where the email is changed. Confirming a new address lifts nothing: the new one was never suppressed.
- **Staff lift a suppression** (the person fixed their mailbox), found by exact address. That is an audit event.

## Data

```mermaid
erDiagram
    accounts ||--o{ account_recovery_requests : "asked for"
    users ||--o{ account_recovery_requests : "owner, if matched"
    accounts ||--o{ account_suspensions : "stopped by staff"
```

- **`account_recovery_requests`:** status (`unconfirmed`, `waiting`, `linked`, `approved`, `rejected`, `canceled`, `expired`), account and user ids (null until linked), old email (null when not remembered), new email, name, answers (JSON, as written), confirm token hash, requested, confirmed, linked and decided dates, linked and decided by (staff ids), reason, staff note. No foreign keys, like `account_deletions`, so the record outlives the account.
- **Requests are kept for 90 days**, answers included (retention rules `recovery.decided` and `recovery.unconfirmed`, data-retention.md): one that was approved, rejected or canceled goes 90 days after that; one whose link was never opened, 90 days after it was sent; one waiting for staff stays until decided. The audit event keeps the record of why an owner's address changed. When the account is deleted (part C), the purge deletes its recovery requests with it.
- **`account_suspensions`:** account, reason (`payment_issue`, `terms_violation`, `security_review`, `other`), an optional message to the customer, suspended at and by, lifted at and by. At most one active (not lifted) per account, enforced by a partial unique index. Lifted rows stay as the history, and go with the account when it is deleted.
- **`email_suppressions`:** the SHA-256 of the lower-cased address (never the address), reason (`bounced`, `complained`), the provider's event id and date. Unique by hash. Matching a send or a staff search hashes the address the same way.

## Routes

### Pages (dashboard)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/recover-account` (linked from `/sign-in` and `/forgot-password`: "Lost access to your email too?") | signed out | signed in: `/` |
| `/recover-account/confirm#token=…` | anyone | token refused: message, link to `/recover-account` |

### Pages (admin)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/accounts?q=` (numbers, then the list) | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| `/accounts/{accountId}` (Suspend or Lift suspension, Delete account) | staff, `admin` | as above; unknown id: an error on the page |
| `/recovery?status=` | staff, `admin` and `editor` | signed out: `/login?redirect=…`; `support`: `/support` |
| `/recovery/{requestId}` (answers beside the linked account's records; Link, Unlink, Approve and Reject for admins) | staff, `admin` and `editor` | unknown id: an error on the page; `support`: `/support` |
| `/emails/suppressions?email=` | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |

While an account is suspended, the dashboard shows a full-page notice in place of its pages (workspaces, members): the translated reason, staff's message as written, and links to the account settings (owner: export, delete) and the user's own accounts (leave). `/settings/*`, `/accounts/{id}/settings` and `/accounts/{id}/deletion` stay open.

Editors gain only the recovery pages, read-only. A linked request shows the records the review needs (owner, members, workspaces, recent actions) on the request itself, so editors never browse accounts.

### API

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `POST /v1/auth/account-recovery` | `auth_requestRecovery` | anyone, rate limited |
| `POST /v1/auth/account-recovery/confirm` | `auth_confirmRecovery` | anyone with a token |
| `DELETE /v1/me/account-recovery` | `me_cancelRecovery` | signed-in owner with a request waiting |
| `POST /v1/webhooks/email` | `webhooks_email` | the email provider, signed (public route, signature checked) |
| `GET /v1/admin/customer-accounts/overview` | `customerAccounts_overview` | staff, `admin` |
| `GET /v1/admin/customer-accounts?q=&cursor=` | `customerAccounts_list` | staff, `admin` |
| `GET /v1/admin/customer-accounts/{accountId}` | `customerAccounts_get` | staff, `admin` |
| `PUT /v1/admin/customer-accounts/{accountId}/suspension` | `customerAccounts_suspend` | staff, `admin` |
| `DELETE /v1/admin/customer-accounts/{accountId}/suspension` | `customerAccounts_liftSuspension` | staff, `admin` |
| `DELETE /v1/admin/customer-accounts/{accountId}` | `customerAccounts_delete` ([deleting-accounts-and-users.md](deleting-accounts-and-users.md)) | staff, `admin` |
| `GET /v1/admin/recovery-requests?status=&cursor=` | `recoveryRequests_list` | staff, `admin` and `editor` (a route that names no role: not `support`, staff-login.md) |
| `GET /v1/admin/recovery-requests/{requestId}` | `recoveryRequests_get` | staff, `admin` and `editor` |
| `PUT /v1/admin/recovery-requests/{requestId}/account` | `recoveryRequests_link` | staff, `admin` |
| `DELETE /v1/admin/recovery-requests/{requestId}/account` | `recoveryRequests_unlink` | staff, `admin` |
| `POST /v1/admin/recovery-requests/{requestId}/approve` | `recoveryRequests_approve` | staff, `admin` |
| `POST /v1/admin/recovery-requests/{requestId}/reject` | `recoveryRequests_reject` | staff, `admin` |
| `GET /v1/admin/email-suppressions?email=` | `emailSuppressions_get` | staff, `admin` |
| `DELETE /v1/admin/email-suppressions?email=` | `emailSuppressions_remove` | staff, `admin` |

`auth_me` adds `emailSuppressed` (yes or no), `recoveryRequestWaiting` (yes for an owner whose account has a linked request) and, on each account, `suspension` (reason, message, since; null when not suspended). `customerAccounts_get` returns the owner, members and roles, workspaces, open invites, the deletion status and history, whether the owner's address is suppressed, and suspensions, and the last 50 audit events about the account, its workspaces, its members and its recovery requests. `recoveryRequests_get` carries the same details of the linked account, so editors see them without the account endpoints.

## Actions

```mermaid
flowchart LR
    signin["/sign-in"] -- "Lost access to your email?" --> form["/recover-account: groups one at a time"]
    form -- Send --> received[we received your request]
    mail[link in the new address] --> confirm["/recover-account/confirm"]
    queue["admin /recovery"] --> req["/recovery/{id}"]
    req -- "Link account (admin): search" --> req
    req -- "Approve (admin): note" --> done[owner's email changed]
    req -- "Reject (admin): reason, note" --> closed[closed]
    banner[dashboard banner] -- "This wasn't me" --> canceled[request canceled]
    acct["admin /accounts/{id}"] -- "Suspend: reason, message" --> paused[account paused]
    paused -- "Lift suspension" --> acct
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Ask for recovery | `/recover-account`, each group then Send; anyone signed out | `auth_requestRecovery` | waits | "Check your new email"; a section with an error opens by itself; `validation_failed`, `rate_limited`, `recovery_closed` |
| Confirm the new address | `/recover-account/confirm` | `auth_confirmRecovery` | spinner | "our team will review it and email you at this address"; `token_invalid` (with Send a new request) |
| This wasn't me | dashboard banner, owner | `me_cancelRecovery` | waits | "Done. We canceled the request."; request `canceled`; `not_found` |
| Change email (bounced) | dashboard banner, signed in: link to the profile | part A's Change email | as part A | as part A |
| Find an account | admin `/accounts`, search by an owner's exact email, or part of an owner or workspace name; Show more for older | `customerAccounts_list` | loading rows | the matching accounts |
| Open an account | admin `/accounts`, row | `customerAccounts_get` | loading rows | members, workspaces, deletion, recent actions; `not_found` |
| Read a request | admin `/recovery/{id}`; staff `admin` and `editor` | `recoveryRequests_get` | loading rows | the answers as written, beside the linked account's records |
| Link an account | admin `/recovery/{id}`, dialog: search accounts, pick one; `admin` | `customerAccounts_list`, then `recoveryRequests_link` | waits; dialog cannot close | `linked`, the owner's address warned, cooldown starts; `recovery_unconfirmed`, `recovery_limit`, `account_pending_deletion`, `not_found` |
| Unlink | the same page; `admin` | `recoveryRequests_unlink` | waits | back to `waiting`; `not_found` |
| Approve | admin `/recovery/{id}`, confirm dialog with a note; `admin` | `recoveryRequests_approve` | waits; dialog cannot close | `approved`; emails sent; `recovery_cooldown` (shows when), `recovery_stale`, `email_taken`, `not_found` |
| Reject | admin `/recovery/{id}`, dialog: reason, note; `admin` | `recoveryRequests_reject` | waits; dialog cannot close | `rejected`; email to the new address; `not_found` |
| Look up an address | admin `/emails/suppressions`, exact email | `emailSuppressions_get` | waits | suppressed (reason, date) or not |
| Lift a suppression | the same page, button; `admin` | `emailSuppressions_remove` | waits | emails go out again; `not_found` |
| Suspend | admin `/accounts/{id}`, dialog: reason, optional message; `admin` | `customerAccounts_suspend` | waits; dialog cannot close | account paused, owner emailed; `conflict` (already), `not_found` |
| Lift suspension | the same page, confirm dialog; `admin` | `customerAccounts_liftSuspension` | waits; dialog cannot close | account works again, owner emailed; `not_found` |
| Delete account | the same page, dialog where the word `delete` is typed; `admin` | `customerAccounts_delete` | waits; dialog cannot close | deleted at once, back to `/accounts`; `not_found` |

## Rules and edge cases

- **Rate limits:** recovery requests, 5 per IP a day (`rate_limited` once over); the confirm email, 3 an hour per new address (the part A quota; over it the request is stored and answers the same, with no email). 3 per account a week: an admin cannot link a fourth request to an account within a week (`recovery_limit`), and the request page shows how many the account had.
- **Owners only, live accounts only.** A request is linked to an account its owner can recover. A deleted account is gone; the person signs up again.
- **Approval needs a cooldown and a person.** Nothing approves or rejects itself; the 24 hours count from linking, so the owner's address and a signed-in owner have time to cancel.
- **A recovered owner** signs in with the new address and the password they set. The account, its workspaces and its members do not change.
- **Webhook security:** the route is public but refuses any request whose signature does not match the provider's signing secret (`EMAIL_WEBHOOK_SECRET`, required with Resend outside local). Requests older than 5 minutes are refused, so a captured one cannot be replayed.
- **Logs** hold ids, statuses and counts; never an address, a name or an answer (backend-logging rules). A suppression is logged with its hash prefix only.
- **Suspension** blocks every account route (`account_suspended`) except export, reading and canceling a deletion (`accounts_deletion`, `accounts_cancelDeletion`), leaving, and billing (`@WhenSuspended`, [subscriptions-and-payments.md](../billing/subscriptions-and-payments.md)). Asking for the account's deletion while suspended is not built yet: `accounts_requestDeletion` answers `account_suspended`, though the notice says the data can be deleted ("Delete my user" on the profile still schedules it for an owner). The dashboard's notice also stands in place of the billing pages, which the API keeps open. Invites into a suspended account are refused. The account's workspaces stay listed in the menu, so people can switch to their other accounts. A scheduled deletion still runs.
- **Staff views are read-only** except recovery, lifting a suppression, suspending and deleting an account at once ([deleting-accounts-and-users.md](deleting-accounts-and-users.md), Admin controls). Staff never sign in as a customer.
- **Arabic:** the recovery pages, banners, errors and every email exist in English and Arabic, in the reader's language (for a request, the page's language). The admin is English only.

## Admin controls

- **Flag `account_recovery`** (off by default): off, `auth_requestRecovery` answers `recovery_closed` (the link stays, and the form says the service is closed); waiting requests can still be approved or rejected.
- **No flag on bounces:** suppressing protects the sending domain's reputation, so it always runs.
- **Monitoring** (`/accounts`, top), per day for the last 30 days (shown as 30-day totals and today), from the tables, audit events and daily counters (Redis, kept 31 days):

| Number | Source |
| --- | --- |
| Sign-ups started and verified | daily counters, written by part A |
| Sign-in failures and IP blocks | daily counters, written by part A's sign-in |
| Emails sent, failed and suppressed | daily counters, written by the send job |
| Bounces and complaints | `email_suppressions` |
| Invites sent and accepted | `invite.created` and `member.joined` audit events |
| Deletions requested and completed; scheduled now; purge last run and failures | `account_deletions`, daily counters written by the purge |
| Recovery requests asked per day; waiting now, and the oldest | `account_recovery_requests` |
| Accounts, people, and accounts suspended now | `accounts`, `account_members`, `account_suspensions` |

## Audit and log events

- **Audit:** `account_recovery.linked` and `account_recovery.unlinked` (actor: staff; target: the request), `account_recovery.approved` (staff; target: the user; the request id, never the answers), `account_recovery.rejected` (staff; reason), `account_recovery.canceled` (user), `email_suppression.removed` (staff; the hash), `account.suspended` (staff; reason, whether a message was given) and `account.suspension_lifted` (staff).
- **Log:** `recovery.requested`, `recovery.confirmed`, `recovery.expired`, `recovery.linked`, `recovery.unlinked`, `recovery.approved`, `recovery.rejected`, `recovery.canceled`, `notifications.webhook_received`, `notifications.webhook_refused`, `notifications.address_suppressed`, `notifications.address_unsuppressed`, `notifications.email_skipped_suppressed`, `users.account_suspended`, `users.account_suspension_lifted`, `users.email_suppression_lifted`.

## Emails

| Email | To |
| --- | --- |
| Confirm your new address for recovery | the new address |
| Someone asked to recover your owner access | the owner's current address, when the request is linked |
| Your request was approved: set your password | the new address |
| We could not verify your request | the new address |
| The owner's email changed | every admin and member of the account |
| Your account is paused (reason, staff's message) | the owner, when staff suspend the account |
| Your account is working again | the owner, when staff lift it |

## Decisions

Agreed 2026-12-12:

1. Recovery is for owners who lost both email and password. Ownership never moves; approval changes the owner's sign-in email.
2. Verification is strong: every question in the bank, fixed questions, checked by hand by staff, with no dependency on what the system holds today.
3. Editors view requests; one admin links, approves or rejects.
4. Limits: 3 requests per account a week; 24 hours before approval.
5. The system never judges an answer: a plain questionnaire, read by staff. "I don't remember" is a valid answer.
6. The old email is optional, since the main case is an owner who does not remember it; staff find the account from the answers. The owner's current address is warned when a request is linked.
7. Recovery requests are kept, not deleted after a time (changed with data retention: they go 90 days after they are decided, see Data). Deleted accounts are not recoverable; the person signs up again.
8. The account views and suppressions are admin-only; editors see only the recovery pages, with the linked account's basic details (owner, members, workspaces, recent actions).
9. A request is linked only once its new address is confirmed.
10. Staff admins can suspend an account by hand, with a reason (and an optional message) the dashboard shows in place of the account's pages. Manual for now. Added during the build, 2026-12-12.

## Open questions

None.

## Links

- Plan: `plans/01-customer-accounts.md` (Lost owner recovery; Emails)
- Tests: `apps/api/test/integration/admin-views-bounces-and-recovery.int-spec.ts`
- Email port: `apps/api/src/infra/providers/email/`; send job: `apps/api/src/modules/core/notifications/jobs/send-email.processor.ts`
- Parts: [sign-up-and-sign-in.md](sign-up-and-sign-in.md), [members-and-workspaces.md](members-and-workspaces.md), [deleting-accounts-and-users.md](deleting-accounts-and-users.md)

## Code map

<!-- code-map
start: apps/api/src/modules/core/recovery/domain/account-recoveries.ts
files:
  apps/api/src/modules/core/recovery/**
  apps/api/src/modules/core/notifications/domain/email-suppressions.ts
  apps/api/src/modules/customer/recovery/**
  apps/api/src/modules/customer/notifications/**
  apps/api/src/modules/admin/users/**
  !apps/api/src/modules/admin/users/features/list-pending-signups/**
  !apps/api/src/modules/admin/users/features/verify-pending-signup/**
  !apps/api/src/modules/admin/users/domain/pending-signup*
  apps/admin/src/modules/users/**
  !apps/admin/src/modules/users/features/pending-signups/**
  !apps/admin/src/modules/users/features/verify-signup/**
  !apps/admin/src/modules/users/shared/pending-signups-query.ts
  apps/dashboard/src/modules/auth/features/recover-account/**
  apps/dashboard/src/lib/use-cancel-recovery.ts
  apps/api/test/integration/admin-views-bounces-and-recovery.int-spec.ts
uses:
  core/auth: sessions end and a set-password link is made when a recovery is approved
  core/flags: `account_recovery` turns recovery requests on
  core/accounts: the account a request is linked to, and its owner
  providers/email: the provider's webhook reports bounces and complaints
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/recovery/domain/account-recoveries.ts`. Lost owner recovery (admin-views-bounces-and-recovery.md): an owner who lost their email and password asks, staff link the request to the account it describes, and an admin approves.

**`apps/admin/src/modules/users/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the users module. Other code imports only from here. |
| `routes.tsx` | The admin's customer pages: pending sign-ups, accounts, recovery requests and email suppressions (admin-views-bounces-and-recovery.md). Admins only. |

**`apps/admin/src/modules/users/features/`**

| File | What it is for |
| --- | --- |
| `account-detail/account-detail.page.tsx` | One account, read-only except suspending. Staff admins only (the route and the API check). |
| `accounts/accounts.page.tsx` | The numbers, then every account, newest first. Staff admins only (the route and the API check). |
| `delete-account/delete-account.dialog.tsx` | Deletes a customer account at once, after staff type the word. UI only; see useDeleteAccount. |
| `delete-account/delete-account.schema.ts` | The word staff type before an account is deleted at once: there is no way back. |
| `delete-account/use-delete-account.ts` | Deleting an account at once: it cannot be undone, so it waits for the API. `onDeleted` leaves its page. |
| `email-suppressions/email-suppressions.page.tsx` | Look up one exact address; lift its suppression once the person fixed their mailbox. Staff admins only. |
| `email-suppressions/use-email-suppression.ts` | One address's suppression, and lifting it (waits for the API). No markup. |
| `recovery-detail/recovery-detail.page.tsx` | One request: the answers as written, beside the linked account's details. |
| `recovery-list/recovery-list.page.tsx` | The recovery queue, oldest first. Every staff member reads it; admins act on a request's page. |
| `review-recovery/review-recovery.dialogs.tsx` | UI only; the hooks are in use-review-recovery.ts. Staff admins only (the page and the API check). |
| `review-recovery/review-recovery.schema.ts` | Pure rules, the same as the API's. |
| `review-recovery/use-review-recovery.ts` | The admin's actions on one recovery request. Each changes who owns an account or emails someone, so each waits for the API (none is optimistic). |
| `suspend-account/suspend-account.dialog.tsx` | Suspends an account by hand, with a reason its people see. UI only; see useSuspendAccount. |
| `suspend-account/suspend-account.schema.ts` | Pure rules, the same as the API's. An empty message is sent as none. |
| `suspend-account/use-suspend-account.ts` | Suspending: it stops the customer's work, so it waits for the API (not optimistic). No markup. |

**`apps/admin/src/modules/users/shared/`**

| File | What it is for |
| --- | --- |
| `account-detail.tsx` | The account's details. `embedded`: inside a recovery review, read-only, with smaller headings. |
| `customer-labels.ts` | Staff-facing words for the API's keys. The admin is English only. |
| `customers-queries.ts` | The users module's reads with their cache keys: accounts, one account, recovery requests and suppressions. |
| `test-data.ts` | Fake test data for the users module's tests. No real people. |
| `users.service.ts` | API calls of the users module. Hooks and queries call these, never `api` directly. |

**`apps/api/src/modules/admin/users/`**

| File | What it is for |
| --- | --- |
| `users.module.ts` | Staff views of customers. Part A: pending sign-ups, verified by hand (sign-up-and-sign-in.md). |

**`apps/api/src/modules/admin/users/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `customer-account.dto.ts` | A row of the staff's account list. Accounts have no name of their own: their workspaces' names show. |  |
| `customer-accounts.ts` | Staff views of customer accounts (admin-views-bounces-and-recovery.md): read-only, except suspending, which staff do by hand for now. | `AccountSuspension` |
| `recovery-request.dto.ts` | One request, read beside the linked account's basic details. The system never judges the answers. |  |
| `recovery-requests.ts` | Lost owner recovery as staff read it (admin-views-bounces-and-recovery.md): the list, and one request beside the linked account's details. Linking, approving and rejecting are AccountRecoveries'. |  |
| `users.events.ts` | Log event names (backend-logging skill). The change itself is an audit event. |  |

**`apps/api/src/modules/admin/users/features/`**

| File | What it is for |
| --- | --- |
| `customer-accounts/customer-accounts.controller.ts` | Staff admins see customer accounts (admin-views-bounces-and-recovery.md). Editors cannot. |
| `email-suppressions/email-suppressions.controller.ts` | Staff admins look up and lift email suppressions, by exact address only (admin-views-bounces-and-recovery.md). |
| `recovery-requests/recovery-requests.controller.ts` | Lost owner recovery, the staff side (admin-views-bounces-and-recovery.md). Any staff member reads requests beside the linked account's basic details; only admins link, approve and reject. |

**`apps/api/src/modules/core/notifications/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `email-suppressions.ts` | Addresses Orvistra stops emailing after a permanent bounce or a spam complaint (admin-views-bounces-and-recovery.md, Email bounces). The first reason is kept. | `EmailSuppression` |

**`apps/api/src/modules/core/recovery/`**

| File | What it is for |
| --- | --- |
| `recovery.module.ts` | Lost owner recovery (docs/features/customer-accounts/admin-views-bounces-and-recovery.md): requests, linking one to an account, approving and rejecting. |
| `retention.ts` | Account recovery requests hold a name, two emails and the answers (docs/features/customer-accounts/admin-views-bounces-and-recovery.md). |

**`apps/api/src/modules/core/recovery/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `account-recoveries.ts` | Lost owner recovery (admin-views-bounces-and-recovery.md): an owner who lost their email and password asks, staff link the request to the account it describes, and an admin approves. | `AccountRecoveryRequest`, `PendingSignup`, `User`, `UserToken` |
| `errors.ts` | The refusals of account recovery, each with its `errorCode`. |  |
| `recovery-answers.ts` | Every question, answered. Kept as written. |  |
| `recovery.events.ts` | Log event names (backend-logging skill). Ids and statuses only: never an address, a name or an answer. |  |

**`apps/api/src/modules/customer/notifications/`**

| File | What it is for |
| --- | --- |
| `notifications.module.ts` | The email provider's webhook. Sending is in core. |

**`apps/api/src/modules/customer/notifications/features/`**

| File | What it is for |
| --- | --- |
| `email-webhook/email-webhook.controller.ts` | The email provider tells us about bounces and complaints (admin-views-bounces-and-recovery.md). |

**`apps/api/src/modules/customer/recovery/`**

| File | What it is for |
| --- | --- |
| `recovery.module.ts` | Public-facing routes to ask for an account back, and to cancel the request. |

**`apps/api/src/modules/customer/recovery/features/`**

| File | What it is for |
| --- | --- |
| `cancel-recovery/cancel-recovery.controller.ts` | The signed-in owner says a recovery request for their account was not them, which stops it (admin-views-bounces-and-recovery.md). |
| `request-recovery/request-recovery.controller.ts` | Someone who lost the owner's email asks to recover the account, and confirms the new address (admin-views-bounces-and-recovery.md). Public, and rate limited. |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `use-cancel-recovery.ts` | "This wasn't me": cancels the recovery request on the account the user owns. Waits for the API. |

**`apps/dashboard/src/modules/auth/features/`**

| File | What it is for |
| --- | --- |
| `recover-account/recover-account.page.tsx` | UI only; see useRecoverAccount. |
| `recover-account/recover-account.schema.ts` | The recover-account form's rules, a section at a time (admin-views-bounces-and-recovery.md). Mirrors the API's request body. |
| `recover-account/recover-confirm.page.tsx` | Opens the recovery confirm link from the new address: the request goes to staff. Works signed in or out. |
| `recover-account/use-recover-account.ts` | The recovery form (admin-views-bounces-and-recovery.md): sections open one at a time from locked summaries, with Done and Cancel; sending is one action. No draft: answers about an account stay off the device. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | the account a request is linked to, and its owner | `AccountDeletions`, `accountPendingDeletion` |
| `core/auth` | sessions end and a set-password link is made when a recovery is approved | `AuthenticatedUser`, `CurrentUser`, `DashboardLinks`, `EmailQuota`, `SignInLimiter`, `TokenField`, `UserSessionStore`, `hashToken`, `looksLikeToken`, `newToken`, `normalizeEmail`, `tokenInvalid` |
| `core/flags` | `account_recovery` turns recovery requests on | `FeatureFlags` |
| `providers/email` | the provider's webhook reports bounces and complaints | `EMAIL_PROVIDER`, `EmailProvider`, `EmailWebhookEvent` |

**Tests**

- `apps/admin/src/modules/users/features/accounts/accounts.page.test.tsx`
- `apps/admin/src/modules/users/features/delete-account/delete-account.dialog.test.tsx`
- `apps/admin/src/modules/users/features/recovery-detail/recovery-detail.page.test.tsx`
- `apps/admin/src/modules/users/features/review-recovery/review-recovery.dialogs.test.tsx`
- `apps/admin/src/modules/users/features/suspend-account/suspend-account.dialog.test.tsx`
- `apps/api/test/integration/admin-views-bounces-and-recovery.int-spec.ts`
- `apps/dashboard/src/modules/auth/features/recover-account/recover-account.page.test.tsx`
<!-- /code-map -->
