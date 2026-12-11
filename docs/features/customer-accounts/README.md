# Customer accounts

**Apps:** api, dashboard, admin
**Status:** part A built (2026-12-11); B, C, D planned

## Purpose

Customers sign up, sign in and manage who works in which business. A **user** is a person; an **account** is the customer who pays; **workspaces** are the businesses inside an account. Everything billing and team work later attaches to this identity. Staff stay fully separate: other tables, routes, cookie and guard.

## Parts

Built and agreed one at a time, in this order.

| Part | Covers | Doc |
| --- | --- | --- |
| A | Sign up, verify email, sign in and out, reset password, sessions, profile, email and password change | [sign-up-and-sign-in.md](sign-up-and-sign-in.md) |
| B | Members, invites, workspace access, transfer admin, leave, workspaces (create, rename, switch) | planned |
| C | Delete a workspace, a user, an account (grace period, export, scheduled job) | planned |
| D | Email bounces (Resend webhooks), admin views of accounts, lost admin recovery | planned, needs the audit module |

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

- **Exactly one admin per account**: a unique index on `account_members (account_id) where role = 'admin'`. Transfer is one transaction.
- **`users` holds only verified people.** A sign-up waits in `pending_signups` until its link is opened (see part A for why).
- **Billing country and currency** are set at sign-up: Egypt pays in EGP, every other country in USD. Only staff change them (plan 02).
- **The admin opens every workspace**; a member opens those in `workspace_access`.

## Staff and customer isolation

| | Staff | Customers |
| --- | --- | --- |
| Routes | `/v1/admin/*` | `/v1/*` outside `/v1/admin` |
| Cookie (API host only) | `orvia_staff_session` | `orvia_customer_session` |
| Origins | `ADMIN_ORIGINS` | the dashboard origin |
| Code | `modules/admin/auth` | `modules/customer/auth` |

The path picks the guard: `/v1/admin/*` gets the staff guard, every other path the customer guard, so a route that is not `@Public()` is closed by default. Each guard reads only its own cookie, so a staff session is unknown on customer routes and the reverse. They share the session store and CSRF code, never tables or tokens.

## Workspace requests

Workspace data lives under `/v1/workspaces/{workspaceId}/…`. The guard loads the caller's membership of that workspace's account and refuses (`not_found`, so ids cannot be probed) when they cannot open it. Account and billing routes live under `/v1/accounts/{accountId}/…` and check membership, and the admin role where stated. The dashboard keeps the current workspace in its path (`/w/{workspaceId}/…`), so switching is navigation, with no server state.

## Emails

Sent by the worker (queue `notifications.send-email`) through the email port (`infra/providers/email`), in the **user's** language (English or Arabic), each with an idempotency key so a retried job never sends twice. Templates live in the API, the one place the backend writes display text. Arabic copy needs native review before launch.

| Email | Part |
| --- | --- |
| Verify email; someone tried to register with your email; password reset; password changed; sign-in blocked; confirm new email; your email was changed (to the old address) | A |
| Invite; removed from an account; admin transferred | B |
| Workspace deleted; account deletion started (all members); account deleted; user deleted | C |

## Admin controls (all parts)

- **Kill switch:** flag `customer_signup`. Off: sign-up answers `signup_closed`; people already signed up still sign in. Declared in the flags module, off by default.
- **Monitoring (part D):** sign-ups pending and verified per day, sign-in failures and blocks, emails sent and failed, deletions in their grace period.

## Open questions

- Feature flags and audit events: built first (2026-12-11, feature-flags-and-audit.md).
- Captcha after repeated sign-in failures needs a provider (for example Cloudflare Turnstile, as a new capability in `infra/providers`). Part A ships the growing delay and the per-IP block; the captcha comes later.
- Grace period for account deletion: 14 days (one setting). Retention of financial records depends on the country's law; confirm before launch.

## Links

- Plan: `plans/01-customer-accounts.md` (local)
- Code: `apps/api/src/modules/customer/`, `apps/dashboard/src/modules/auth/`, `apps/dashboard/src/modules/account/`
