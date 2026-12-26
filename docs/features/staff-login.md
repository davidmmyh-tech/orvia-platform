# Staff login

**Apps:** api, admin
**Status:** built (2026-12-10)

## Purpose

Orvistra staff sign in to the admin with a username and password. An admin creates each staff account, chooses the username and password, and gives them to the person. There is no self sign-up, no email and no self-service reset: only an admin resets a password, by hand. The API checks every staff request itself: Cloudflare Access guards the admin pages, but the API is a separate host. The same session system serves customers later, with another role.

## Main flow

```mermaid
sequenceDiagram
    actor Staff
    participant Admin as admin (auth)
    participant API as api (auth)
    participant Redis
    participant DB as Postgres

    Staff->>Admin: open any page
    Admin->>API: GET staff me
    API-->>Admin: 401 unauthorized
    Admin->>Staff: login page (return path kept)
    Staff->>Admin: username + password
    Admin->>API: staff login
    API->>DB: find staff user by username, verify password hash
    API->>Redis: create session (new id)
    API-->>Admin: 204 + orvistra_staff_session cookie
    Admin->>Staff: back to the page they opened
```

- The session id lives only in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie. Redis stores a hash of it, never the id itself.
- Each request extends an idle session by 12 hours, up to 7 days after login. Then staff sign in again.
- Sign out deletes the session in Redis, so the cookie stops working everywhere at once.
- If the API ends a session mid-use (expired, password reset, disabled), the admin drops its cached data and returns to the login page.

## Routes

**Pages** (admin)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/login?redirect=<path>` | signed out | signed in: the `redirect` path (same site only), else `/`; no staff account yet: `/setup` |
| `/` | signed-in staff | sends an `admin` to `/monitoring`, an `editor` to `/cms`; `support` staff open only `/support` and its pages, and every other page sends them there |
| `/staff` | signed-in `admin` | signed out: `/login?redirect=/staff`; `editor`: `/cms`; `support`: `/support` |
| every other admin page | signed-in staff | signed out: `/login?redirect=<path>`; API unreachable: an error page with Retry |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/csrf` | `security_csrf` | anyone (sets the CSRF cookie before any write) |
| `POST /v1/admin/auth/staff/login` | `auth_staffLogin` | anyone, rate limited |
| `POST /v1/admin/auth/staff/logout` | `auth_staffLogout` | anyone (public, so a stale cookie can always be cleared); ends the session the cookie names |
| `GET /v1/admin/auth/staff/me` | `auth_staffMe` | signed-in staff (401 when signed out) |
| `GET /v1/admin/staff` | `staff_list` | staff, `admin` |
| `POST /v1/admin/staff` | `staff_create` | staff, `admin` |
| `POST /v1/admin/staff/{staffId}/password` | `staff_resetPassword` | staff, `admin` |
| `PATCH /v1/admin/staff/{staffId}` | `staff_update` | staff, `admin`, not on their own account |

## Actions

```mermaid
flowchart LR
    login["/login"] -- Sign in --> back[the page you opened]
    shell[side bar foot, any page] -- Sign out --> login
    staff["/staff"] -- New account --> create[dialog: create] --> shown[generated password shown once]
    staff -- Reset password --> reset[dialog: reset] --> shown
    staff -- Make admin / Make editor / Make support --> row[row updated]
    staff -- Disable / Enable --> row
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Sign in | `/login` form, anyone | `POST /v1/admin/auth/staff/login` | waits; the button shows "Signing in" | session cookie, back to the `redirect` path; `invalid_credentials`, `rate_limited`, `validation_failed` |
| Sign out | the button at the foot of the side bar, or the command search; any staff | `POST /v1/admin/auth/staff/logout` | waits | cached data dropped, `/login` |
| Create account | `/staff`, New account dialog, `admin` | `POST /v1/admin/staff` | waits; the dialog cannot close | list refreshed; with an empty password, the generated one is shown once; `username_taken` under Username, `validation_failed` under the fields |
| Reset password | `/staff`, row dialog, `admin` | `POST /v1/admin/staff/{staffId}/password` | waits; the dialog cannot close | their sessions end; a generated password is shown once if left empty; `not_found`, `validation_failed` |
| Make admin / Make editor / Make support (a button per role the account does not have) | `/staff`, row buttons, `admin`, not on their own row | `PATCH /v1/admin/staff/{staffId}` | optimistic: the row changes at once, goes back on refusal | list refetched; `cannot_change_own_account`, `not_found`, `forbidden`, shown in the row |
| Disable / Enable | `/staff`, row button, `admin`, not on their own row | `PATCH /v1/admin/staff/{staffId}` | optimistic, as above | disabling ends their sessions; same errors as above |

Every write first gets a CSRF cookie (`GET /v1/csrf`) and can fail with `csrf_invalid`.

## Rules and edge cases

- **Usernames** are 3 to 32 characters: lowercase letters, digits, `.`, `_` and `-`. They are stored lowercase, so sign-in ignores case.
- **Wrong username and wrong password look the same** (`invalid_credentials`), and take the same time, so the login cannot reveal which usernames exist.
- **Rate limits:** 10 login attempts per IP per 15 minutes in the API, on top of the Cloudflare rule. Repeated failures are logged at `warn` (`auth.staff_login_failed`, reason code only).
- **Passwords:** argon2id hashes, at least 12 characters. No password is ever logged or returned.
- **Disabled staff** cannot sign in, and disabling ends their open sessions.
- **Accounts come from an admin.** In the admin's Staff page, an `admin` creates an account (username, display name, role, password), then gives the username and password to the person directly. The very first admin is created in the admin app with first-time setup (first-time-setup.md), or on the server with `staff:create` (`node dist/scripts/staff-create.js --username <name> --name "<display name>"` in the api container), which prints a generated password once.
- **No self-service reset, by decision.** The login page has no "forgot password" link and there is no reset email. A staff member who forgets their password asks an admin, who sets a new one on the Staff page and passes it on. On the server, `staff:reset-password` does the same, for when no admin can sign in. A reset ends that person's open sessions.
- **Staff page (admin role only):** list staff, create, reset password, change role, disable and re-enable. An admin cannot disable or demote themselves, so there is always at least one admin.
- **Passwords cannot be retrieved.** Only an argon2id hash is stored, so nobody, including admins, can read an existing password; an admin can only set a new one. The admin types the new password, or leaves it empty to get a generated one, shown once.
- **Roles:** `admin`, `editor` and `support` (decided 2026-12-22). `admin` and `editor` may use the CMS and analytics; only `admin` manages staff. `support` answers merchants (support-chat.md) and reaches nothing else. An admin route that names no roles allows `admin` and `editor` only (`UNMARKED_ROLES`), so a new route is never opened to support staff by being left unmarked; `@AnyStaff()` marks the few every staff member needs (who they are).
- **Audit:** creating an account, a password reset and changes to role, status or name are audit events (`staff.created`, `staff.password_reset`, `staff.updated`; a name change is recorded as changed, without the name). Sign-in success and failure stay log events with the staff id and reason.
- **Language:** the admin is English only (decided 2026-12-12), so the login page is too.

## Links

- Swagger operations: `auth_staffLogin`, `auth_staffLogout`, `auth_staffMe`, `staff_list`, `staff_create`, `staff_resetPassword`, `staff_update`
- Code: `apps/api/src/modules/admin/auth/`, `apps/api/src/modules/admin/staff/`, `apps/admin/src/modules/auth/`, `apps/admin/src/modules/staff/`
- Log events: `auth.staff_login_succeeded`, `auth.staff_login_failed`, `auth.staff_logged_out`, `staff.created`, `staff.password_reset`, `staff.role_changed`, `staff.disabled`, `staff.enabled`; audit events `staff.created`, `staff.password_reset`, `staff.updated` (feature-flags-and-audit.md)

## Code map

<!-- code-map
start: apps/api/src/modules/admin/auth/features/staff-login/staff-login.service.ts
files:
  apps/api/src/modules/admin/auth/**
  !apps/api/src/modules/admin/auth/features/first-setup/**
  apps/api/src/modules/admin/staff/**
  apps/api/src/infra/sessions/**
  apps/api/src/scripts/staff-*
  apps/admin/src/modules/auth/**
  !apps/admin/src/modules/auth/features/setup/**
  apps/admin/src/modules/staff/**
  apps/api/test/integration/staff-login.int-spec.ts
  apps/api/test/integration/staff.int-spec.ts
  apps/admin/e2e/staff-login.spec.ts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/admin/auth/features/staff-login/staff-login.service.ts`. Checks a staff username and password and opens a session (staff-login.md). Every failure answers the same way, so nothing tells a guesser which part was wrong.

**`apps/admin/src/modules/auth/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the auth module. Other code imports only from here. |
| `routes.tsx` | The admin's signed-out pages: `/login` and first-time setup at `/setup` (staff-login.md, first-time-setup.md). |

**`apps/admin/src/modules/auth/features/`**

| File | What it is for |
| --- | --- |
| `sign-in/sign-in.page.tsx` | Username and password, given to you by an admin. No "forgot password" link: an admin sets a new one (docs/features/staff-login.md). |
| `sign-in/sign-in.schema.ts` | Sign-in only checks something was typed: the API decides whether it matches. |
| `sign-in/use-sign-in.ts` | Sign-in logic: the form, the API call and what follows. No markup. |

**`apps/admin/src/modules/auth/shared/`**

| File | What it is for |
| --- | --- |
| `auth.service.ts` | API calls of the auth module. Hooks and queries call these, never `api` directly. |
| `setup-query.ts` | First-time setup status: open, closed or done (docs/features/first-time-setup.md). |

**`apps/admin/src/modules/staff/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the staff module (admin only). Other code imports only from here. |
| `routes.tsx` | The admin's staff page, `/staff` (staff-login.md). Admins only. |

**`apps/admin/src/modules/staff/features/`**

| File | What it is for |
| --- | --- |
| `create-staff/create-staff.dialog.tsx` | Creates an account. The admin passes the username and password on to the person directly. |
| `create-staff/create-staff.schema.ts` | The new staff account form's rules (staff-login.md). An empty password is left out, so the API generates one. |
| `create-staff/use-create-staff.ts` | Creating a staff account: the form, the API call, and the list refresh. No markup. |
| `reset-password/reset-password.dialog.tsx` | Replaces a password (they cannot be retrieved) and signs the person out everywhere. UI only; see useResetPassword. |
| `reset-password/reset-password.schema.ts` | The staff password reset form's rules (staff-login.md). An empty password is left out, so the API generates one. |
| `reset-password/use-reset-password.ts` | Replacing a staff member's password: the form and the API call. No markup. |
| `staff-list/staff-list.page.tsx` | Every staff account, oldest first. Admin only (the route and the API both check). |
| `update-staff/update-staff.controls.tsx` | Change role, disable or enable. Not offered on your own row: the API refuses it too. |
| `update-staff/use-update-staff.ts` | Role switch and enable/disable for one account: the list shows the change at once, goes back if the API refuses, and refetches when done. |

**`apps/admin/src/modules/staff/shared/`**

| File | What it is for |
| --- | --- |
| `generated-password.tsx` | A password the API generated. It exists only in this view: once closed, it cannot be shown again. |
| `staff-query.ts` | The staff list's read with its cache key, read again after any change. |
| `staff-roles.ts` | Every staff role, once: its label. Typed against the API's StaffRole, so a role the API adds is a type error here until it has a label. |
| `staff.service.ts` | API calls of the staff module. Hooks and queries call these, never `api` directly. |

**`apps/api/src/infra/sessions/`**

| File | What it is for |
| --- | --- |
| `redis-session-store.ts` | Sessions in Redis, so they can be ended at once, everywhere. Staff, customers and shoppers each have their own store (`kind`), so their keys, and their cookies, never mix (plans/01, isolation). |

**`apps/api/src/modules/admin/auth/`**

| File | What it is for |
| --- | --- |
| `auth.module.ts` | Public surface for other modules (they import only this file). |

**`apps/api/src/modules/admin/auth/domain/`**

| File | What it is for |
| --- | --- |
| `auth.events.ts` | Log event names (backend-logging skill). Changes to staff accounts are also audit events (infra/audit). |
| `authenticated-staff.ts` | The signed-in staff member, set on the request by StaffAuthGuard. |
| `decorators.ts` | Who may call a staff route (staff-login.md, Roles), and the signed-in staff member as a parameter. |
| `session-cookie.ts` | The staff session. Must match addCookieAuth in bootstrap/configure-app.ts. |
| `session.store.ts` | Staff sessions (`session:staff:*`). Customers have their own store and cookie. |
| `staff-auth.guard.ts` | Global guard: every route under /v1/admin needs a signed-in staff member unless it is @Public(). The staff row is read on each request, so a role change or a disabled account takes effect at once. |
| `staff-profile.dto.ts` | The signed-in staff member as the admin app reads it: name, username and role (staff-login.md). |
| `username.ts` | Stored lowercase, so sign-in ignores case. |

**`apps/api/src/modules/admin/auth/features/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `staff-login/staff-login.controller.ts` | Staff sign in with a username and password and get the session cookie (staff-login.md). Public, and rate limited. |  |
| `staff-login/staff-login.dto.ts` | Lengths are checked loosely here: a wrong-format username must still look like a wrong password. |  |
| `staff-login/staff-login.service.ts` | Checks a staff username and password and opens a session (staff-login.md). Every failure answers the same way, so nothing tells a guesser which part was wrong. | `StaffUser` |
| `staff-logout/staff-logout.controller.ts` | Ends the staff session and clears its cookie (staff-login.md). Public, so an expired session can still sign out. |  |
| `staff-me/staff-me.controller.ts` | The signed-in staff member, read by the admin app when it opens (staff-login.md). |  |

**`apps/api/src/modules/admin/staff/`**

| File | What it is for |
| --- | --- |
| `retention.ts` | Retention rules of staff accounts (data-retention.md): kept, because a staff member's name is the author of what they published, priced or decided. |
| `staff.module.ts` | Staff accounts, managed by admins (docs/features/staff-login.md). |

**`apps/api/src/modules/admin/staff/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `password-field.ts` | Optional password chosen by the admin; empty means the API generates one. |  |
| `staff-account.dto.ts` | A staff account as the Staff page shows it. Never includes the password hash. |  |
| `staff-accounts.ts` | Staff accounts as admins see and change them (staff-login.md). Creating one and resetting a password have their own services. | `StaffUser` |
| `staff.events.ts` | Log event names. Each change is also an audit event (infra/audit/audit-actions.ts). |  |

**`apps/api/src/modules/admin/staff/features/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `create-staff/create-staff.controller.ts` | Staff admins create a staff account; the generated password is shown once (staff-login.md). |  |
| `create-staff/create-staff.dto.ts` | What creating a staff account takes, and the answer that carries the generated password once (staff-login.md). |  |
| `create-staff/create-staff.service.ts` | Creates a staff account, from the admin or from the server's `staff:create` script (staff-login.md). A service of its own because both callers use it. | `StaffUser` |
| `list-staff/list-staff.controller.ts` | Staff admins list the staff accounts (staff-login.md). |  |
| `reset-staff-password/reset-staff-password.controller.ts` | Staff admins set a new password for a staff account; it is shown once and that person's sessions end (staff-login.md). |  |
| `reset-staff-password/reset-staff-password.service.ts` | Sets a new password for a staff account and ends its sessions, from the admin or from the server's `staff:reset-password` script (staff-login.md). | `StaffUser` |
| `update-staff/update-staff.controller.ts` | Staff admins change a staff account's name, role or status (staff-login.md). |  |

**`apps/api/src/scripts/`**

| File | What it is for |
| --- | --- |
| `staff-cli.ts` | Runs a staff command with the app's config and database, without HTTP. |
| `staff-create.ts` | Creates a staff account and prints a generated password once. Used for the first admin. |
| `staff-reset-password.ts` | Sets a new generated password and ends the person's sessions. For when no admin can sign in. |

**Tests**

- `apps/admin/e2e/staff-login.spec.ts`
- `apps/admin/src/modules/auth/features/sign-in/sign-in.page.test.tsx`
- `apps/admin/src/modules/auth/shared/setup-query.test.ts`
- `apps/admin/src/modules/staff/features/create-staff/create-staff.dialog.test.tsx`
- `apps/admin/src/modules/staff/features/create-staff/create-staff.schema.test.ts`
- `apps/admin/src/modules/staff/features/reset-password/reset-password.schema.test.ts`
- `apps/admin/src/modules/staff/features/staff-list/staff-list.page.test.tsx`
- `apps/admin/src/modules/staff/features/update-staff/update-staff.controls.test.tsx`
- `apps/api/test/integration/staff-login.int-spec.ts`
- `apps/api/test/integration/staff.int-spec.ts`
<!-- /code-map -->
