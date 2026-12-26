# Customer accounts

**Apps:** api, dashboard, admin
**Status:** part A built (2026-12-11); parts B, C and D built (2026-12-12)

## Purpose

Customers sign up, sign in and manage who works in which business. A **user** is a person; an **account** is the customer who pays; **workspaces** are the businesses inside an account. Everything billing and team work later attaches to this identity. Staff stay fully separate: other tables, routes, cookie and guard.

## Parts

Built and agreed one at a time, in this order.

| Part | Covers | Doc |
| --- | --- | --- |
| A | Sign up, verify email, sign in and out, reset password, sessions, profile, email and password change | [sign-up-and-sign-in.md](sign-up-and-sign-in.md) |
| B | Members, roles, invites, workspace access, leave, workspaces (create, rename, delete, switch) | [members-and-workspaces.md](members-and-workspaces.md) (built) |
| C | Delete a user, an account (grace period, export, scheduled job) | [deleting-accounts-and-users.md](deleting-accounts-and-users.md) (built) |
| D | Email bounces (Resend webhooks), admin views of accounts, lost owner recovery, suspending an account | [admin-views-bounces-and-recovery.md](admin-views-bounces-and-recovery.md) |

## Data

```mermaid
erDiagram
    users ||--o{ account_members : "belongs to"
    accounts ||--o{ account_members : has
    accounts ||--o{ workspaces : has
    account_members ||--o{ workspace_access : "may open"
    workspaces ||--o{ workspace_access : "opened by"
    users ||--o{ user_tokens : "reset, email change"
    pending_signups }o--|| users : "becomes, once verified"
    accounts ||--o{ invites : "part B"
```

- **Roles** (agreed 2026-12-12): each account has exactly one **owner**, the person who signed up, and a user owns at most one account (unique indexes on `account_members` where `role = 'owner'`, by account and by user). Ownership never moves. **Admins** (any number) help run the account; **members** work in the workspaces they are given. See [members-and-workspaces.md](members-and-workspaces.md#roles).
- **`users` holds only verified people.** A sign-up waits in `pending_signups` until its link is opened (see part A for why).
- **Egypt only** (plan 14, 2026-12-20): an account has no billing country or currency; every account pays in EGP, and sign-up is from Egypt only.
- **Limits** on users and workspaces come from the plan (`Entitlements`, [packages-and-prices.md](../billing/packages-and-prices.md)); an account with no plan is the free account ([free-account.md](../billing/free-account.md)).
- **The owner and admins open every workspace**; a member opens those in `workspace_access`.

## Staff and customer isolation

| | Staff | Customers |
| --- | --- | --- |
| Routes | `/v1/admin/*` | `/v1/*` outside `/v1/admin` |
| Cookie (API host only) | `orvistra_staff_session` | `orvistra_customer_session` |
| Origins | `ADMIN_ORIGINS` | the dashboard origin |
| Code | `modules/admin/auth` | `modules/core/auth` (rules), `modules/customer/auth` (routes) |

The path picks the guard: `/v1/admin/*` gets the staff guard, `/v1/storefront/*` the storefront's own (the sites app's internal key, [sites](../sites/README.md)), and every other path the customer guard, so a route that is not `@Public()` is closed by default. Each guard reads only its own cookie, so a staff session is unknown on customer routes and the reverse. They share the session store and CSRF code, never tables or tokens.

## Workspace requests

Workspace data lives under `/v1/workspaces/{workspaceId}/…`. The guard loads the caller's membership of that workspace's account and refuses (`not_found`, so ids cannot be probed) when they cannot open it. Account and billing routes live under `/v1/accounts/{accountId}/…` and check membership, and the least role stated (owner, admin or member). Workspaces are tenants: each has its own data and work. The dashboard keeps the current workspace in its path (`/w/{workspaceId}/…`), so switching is navigation, with no server state; outside `/w/…` it works in the last workspace opened, shown in the top bar's workspace menu. The same guard refuses a change in a locked workspace with `workspace_locked` ([renewing-lines.md](../billing/renewing-lines.md)): reads stay open, and a route that must stay open there is marked `@WhenLocked`.

## Emails

Sent by the worker (queue `notifications.send-email`) through the email port (`infra/providers/email`), in the **user's** language (English or Arabic), each with an idempotency key so a retried job never sends twice. Templates live in the API, the one place the backend writes display text. Arabic copy needs native review before launch.

| Email | Part |
| --- | --- |
| Verify email; someone tried to register with your email; password reset; password changed; sign-in blocked; confirm new email; someone asked to use your email (to an address that already has a user); your email was changed (to the old address) | A |
| Invite; removed from an account; your role changed (admin or member); workspace deleted | B |
| Deletion started (to the owner); account deletion canceled (to members) and completed (to everyone who was in it); user deleted (when the user goes); your export is ready (to the owner who asked) | C |
| Recovery: confirm new address, someone asked to recover your access, approved (set password), not verified; the owner's email changed (to members); account paused and working again (to the owner) | D |

## Admin controls (all parts)

- **Kill switch:** flag `customer_signup`. Off: sign-up answers `signup_closed`; people already signed up still sign in. Declared in the flags module, off by default.
- **Kill switch:** flag `account_recovery`. Off: recovery requests answer `recovery_closed`; staff still decide waiting ones.
- **Kill switch:** flag `customer_invites` (off by default). Off: new invites and resends answer `invites_closed`; invites already sent can still be accepted.
- **Staff switch:** flag `account_purge_paused` holds the daily purge of deleted accounts (part C).
- **Monitoring and suspension (part D):** the admin's `/accounts` page; see [admin-views-bounces-and-recovery.md](admin-views-bounces-and-recovery.md).

## Open questions

- Feature flags and audit events: built first (2026-12-11, feature-flags-and-audit.md).
- Captcha after repeated sign-in failures needs a provider (for example Cloudflare Turnstile, as a new capability in `infra/providers`). Part A ships the growing delay and the per-IP block; the captcha comes later.
- Grace period for account deletion: 14 days (one setting). Retention of financial records depends on the country's law; confirm before launch.

## Links

- Plan: `plans/01-customer-accounts.md` (local)
- Code: `apps/api/src/modules/customer/`, `apps/dashboard/src/modules/auth/`, `apps/dashboard/src/modules/account/`
