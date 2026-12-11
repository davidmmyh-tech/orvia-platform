# Staff login

**Apps:** api, admin
**Status:** built (2026-12-10)

## Purpose

Orvia staff sign in to the admin with a username and password. An admin creates each staff account, chooses the username and password, and gives them to the person. There is no self sign-up, no email and no self-service reset: only an admin resets a password, by hand. The API checks every staff request itself: Cloudflare Access guards the admin pages, but the API is a separate host. The same session system serves customers later, with another role.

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
    API-->>Admin: 204 + orvia_staff_session cookie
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
| `/` | signed-in staff | sends an `admin` to `/monitoring`, an `editor` to `/cms` |
| `/staff` | signed-in `admin` | signed out: `/login?redirect=/staff`; `editor`: `/cms` |
| every other admin page | signed-in staff | signed out: `/login?redirect=<path>`; API unreachable: an error page with Retry |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/csrf` | `security_csrf` | anyone (sets the CSRF cookie before any write) |
| `POST /v1/admin/auth/staff/login` | `auth_staffLogin` | anyone, rate limited |
| `POST /v1/admin/auth/staff/logout` | `auth_staffLogout` | signed-in staff |
| `GET /v1/admin/auth/staff/me` | `auth_staffMe` | signed-in staff (401 when signed out) |
| `GET /v1/admin/staff` | `staff_list` | staff, `admin` |
| `POST /v1/admin/staff` | `staff_create` | staff, `admin` |
| `POST /v1/admin/staff/{staffId}/password` | `staff_resetPassword` | staff, `admin` |
| `PATCH /v1/admin/staff/{staffId}` | `staff_update` | staff, `admin`, not on their own account |

## Actions

```mermaid
flowchart LR
    login["/login"] -- Sign in --> back[the page you opened]
    shell[any page header] -- Sign out --> login
    staff["/staff"] -- New account --> create[dialog: create] --> shown[generated password shown once]
    staff -- Reset password --> reset[dialog: reset] --> shown
    staff -- Make admin / Make editor --> row[row updated]
    staff -- Disable / Enable --> row
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Sign in | `/login` form, anyone | `POST /v1/admin/auth/staff/login` | waits; the button shows "Signing in" | session cookie, back to the `redirect` path; `invalid_credentials`, `rate_limited`, `validation_failed` |
| Sign out | header button, any staff | `POST /v1/admin/auth/staff/logout` | waits | cached data dropped, `/login` |
| Create account | `/staff`, New account dialog, `admin` | `POST /v1/admin/staff` | waits; the dialog cannot close | list refreshed; with an empty password, the generated one is shown once; `username_taken` under Username, `validation_failed` under the fields |
| Reset password | `/staff`, row dialog, `admin` | `POST /v1/admin/staff/{staffId}/password` | waits; the dialog cannot close | their sessions end; a generated password is shown once if left empty; `not_found`, `validation_failed` |
| Make admin / Make editor | `/staff`, row button, `admin`, not on their own row | `PATCH /v1/admin/staff/{staffId}` | optimistic: the row changes at once, goes back on refusal | list refetched; `cannot_change_own_account`, `not_found`, `forbidden`, shown in the row |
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
- **Roles:** `admin` and `editor`. Both may use the CMS and analytics; only `admin` manages staff.
- **Audit:** creating an account, a password reset and changes to role, status or name are audit events (`staff.created`, `staff.password_reset`, `staff.updated`; a name change is recorded as changed, without the name). Sign-in success and failure stay log events with the staff id and reason.
- **Arabic:** the login page and its errors exist in English and Arabic, and the layout follows `dir`.

## Links

- Swagger operations: `auth_staffLogin`, `auth_staffLogout`, `auth_staffMe`, `staff_list`, `staff_create`, `staff_resetPassword`, `staff_update`
- Code: `apps/api/src/modules/admin/auth/`, `apps/api/src/modules/admin/staff/`, `apps/admin/src/modules/auth/`, `apps/admin/src/modules/staff/`
- Log events: `auth.staff_login_succeeded`, `auth.staff_login_failed`, `auth.staff_logged_out`, `staff.created`, `staff.password_reset`, `staff.role_changed`, `staff.disabled`, `staff.enabled`; audit events `staff.created`, `staff.password_reset`, `staff.updated` (feature-flags-and-audit.md)
