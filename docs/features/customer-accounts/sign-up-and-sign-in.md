# Sign up and sign in (customer accounts, part A)

**Apps:** api, dashboard, admin
**Status:** built (2026-12-11), behind the `customer_signup` flag

## Purpose

A business owner creates their Orvia user, account and first workspace on one screen, proves the email is theirs, and signs in. They can reset a forgotten password and change their name, language, email and password. Nothing here says whether an email is registered.

## Main flow

```mermaid
sequenceDiagram
    actor Owner
    participant Dash as dashboard
    participant API as api (customer/auth)
    participant DB as Postgres
    participant Worker as worker
    participant Email as email port

    Owner->>Dash: /sign-up: name, email, password, business, country
    Dash->>API: register
    API->>DB: pending_signups row (password hash, token hash)
    API->>Worker: queue verify_email
    API-->>Dash: 204 (same answer if the email is taken)
    Dash->>Owner: "Check your email"
    Worker->>Email: send link /verify-email#token=…
    Owner->>Dash: opens the link
    Dash->>API: verify email (token)
    API->>DB: create user + account + workspace + owner membership, delete pending rows for that email
    API-->>Dash: 200 + orvia_customer_session cookie
    Dash->>Owner: first workspace
```

- **Why `pending_signups`:** if sign-up created the user at once, a stranger could register someone else's email with a password the stranger knows, wait for the owner to sign up and click the link, and then share that user. Each attempt keeps its own password; only the attempt whose link is opened becomes the user, so the owner's own password always wins.
- **Opening the link is the first sign-in.** It sets `accounts.activated_at`, which starts the trial (plan 05).
- **Tokens:** 32 random bytes, only a SHA-256 hash stored, single use. Verification: 24 hours. Reset and email change: 1 hour. A new token of the same kind ends the previous one.
- **Tokens travel in the URL fragment** (`#token=…`), never the query string, so they stay out of server logs and `Referer` headers. The page sends the token in the request body, then removes it from the address bar.
- **Expired** pending sign-ups and tokens are removed by the daily retention run (data-retention.md).

## Routes

**Pages** (dashboard; the language switches in place, there is no `/ar` path)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/sign-up` | signed out | signed in: `/` |
| `/sign-in?redirect=<path>` | signed out | signed in: the `redirect` path (same site only), else `/` |
| `/verify-email#token=…` | anyone | token refused: a form to send a new link |
| `/forgot-password` | signed out | signed in: `/settings/profile` |
| `/reset-password#token=…` | anyone | token refused: link to `/forgot-password` |
| `/confirm-email#token=…` | anyone | token refused: message, link to `/settings/profile` |
| `/settings/profile` | signed in | signed out: `/sign-in?redirect=/settings/profile` |
| admin `/users/pending` | staff, `admin` | signed out: `/login?redirect=/users/pending`; `editor`: `/cms` |
| `/` | signed in | the last workspace opened (`/w/{workspaceId}`), else the first; signed out: `/sign-in` |
| every other dashboard page | signed in | signed out: `/sign-in?redirect=<path>` |

Any dashboard page takes `?lang=en|ar`: it opens in that language and remembers it. The landing's header links to `/sign-in?lang=<locale>` (Sign in) and `/sign-up?lang=<locale>` (its main button), at the landing's `DASHBOARD_URL`.

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `POST /v1/auth/register` | `auth_register` | anyone, rate limited |
| `POST /v1/auth/email-verification` | `auth_verifyEmail` | anyone with a token |
| `POST /v1/auth/email-verification/resend` | `auth_resendVerification` | anyone, rate limited |
| `POST /v1/auth/login` | `auth_login` | anyone, rate limited |
| `POST /v1/auth/logout` | `auth_logout` | signed-in user |
| `POST /v1/auth/logout-all` | `auth_logoutAll` | signed-in user |
| `GET /v1/auth/me` | `auth_me` | signed-in user (401 when signed out) |
| `POST /v1/auth/password-reset` | `auth_requestPasswordReset` | anyone, rate limited |
| `POST /v1/auth/password-reset/confirm` | `auth_resetPassword` | anyone with a token |
| `POST /v1/auth/password-confirmation` | `auth_confirmPassword` | signed-in user |
| `GET /v1/admin/pending-signups?email=…` | `pendingSignups_list` | staff, `admin` |
| `POST /v1/admin/pending-signups/{pendingSignupId}/verify` | `pendingSignups_verify` | staff, `admin` |
| `PATCH /v1/me` | `users_updateMe` | signed-in user |
| `POST /v1/me/password` | `users_changePassword` | signed-in user |
| `POST /v1/me/email` | `users_requestEmailChange` | signed-in user |
| `POST /v1/me/email/confirm` | `users_confirmEmailChange` | anyone with a token |

`auth_me` returns the user, the accounts they belong to with their role, and the workspaces they can open, so the dashboard needs one call to start.

## Actions

```mermaid
flowchart LR
    landing[landing header] -- Build your team --> signup
    landing -- Sign in --> signin
    signup["/sign-up"] -- Create account --> sent[check your email]
    sent -- Send again --> sent
    mail[email link] --> verify["/verify-email"] --> home["/w/{workspaceId}"]
    signin["/sign-in"] -- Sign in --> home
    signin -- not verified --> sent
    signin -- Forgot password --> forgot["/forgot-password"] --> mail2[email link] --> reset["/reset-password"] --> signin
    profile["/settings/profile"] -- Save / Change password / Change email / Sign out everywhere --> profile
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Create account | `/sign-up` form, anyone | `auth_register` | waits | "check your email" with the address; `validation_failed` under the fields, `signup_closed`, `rate_limited` |
| Send the link again | "check your email" screen, `/verify-email` refusal, sign-in refusal | `auth_resendVerification` | waits | same answer whether or not the email exists; `rate_limited` |
| Open verification link | `/verify-email`, anyone | `auth_verifyEmail` | spinner | signed in, sent to the new workspace; `token_invalid` (used, expired or unknown) |
| Sign in | `/sign-in` form, anyone | `auth_login` | waits | session, back to `redirect`; `invalid_credentials`, `email_not_verified` (offers Send again), `sign_in_delayed` (shows when to retry), `rate_limited` |
| Forgot password | `/forgot-password` form | `auth_requestPasswordReset` | waits | "if an account exists, we sent an email"; `rate_limited` |
| Set new password | `/reset-password` form | `auth_resetPassword` | waits | every session ends, "password changed" email, sent to `/sign-in` with a notice; `token_invalid`, `validation_failed` |
| Save name and language | `/settings/profile`, signed in | `users_updateMe` | waits | saved; the language applies at once |
| Change password | `/settings/profile` dialog: current and new password | `users_changePassword` | waits | other sessions end, "password changed" email; `invalid_credentials` under Current password |
| Change email | `/settings/profile` dialog: new email and password | `users_requestEmailChange` | waits | "we sent a link to the new address"; `invalid_credentials` under Password |
| Confirm new email | `/confirm-email`, anyone | `users_confirmEmailChange` | spinner | email changed, the old address is told; `token_invalid`, `email_taken` |
| Verify by hand | admin `/users/pending`: search by email, row button, staff `admin`, confirm dialog | `pendingSignups_verify` | waits | the user, account and workspace are created as if the link were opened, other pending sign-ups for that email removed, audit event `user.email_verified_by_staff`; `not_found` (already verified, expired or removed) |
| Sign out | user menu (side bar foot) | `auth_logout` | waits | cached data dropped, `/sign-in` |
| Sign out everywhere | `/settings/profile` | `auth_logoutAll` | waits | every session ends, `/sign-in` |

`auth_confirmPassword` is not a page action: a destructive action (parts B and C) answers `reauth_required` when the password was not entered in the last 10 minutes, and the dashboard asks for it in a dialog, then retries.

Every write first gets a CSRF cookie (`GET /v1/csrf`) and can fail with `csrf_invalid`.

## Rules and edge cases

- **Sign-up fields:** name, email, password, business name (the first workspace), country (the billing country, fixed afterwards). The language is the one the page is in. Passwords follow the staff rules: 12 to 128 characters, argon2id.
- **Emails are stored lowercase and trimmed**, and compared that way.
- **Registering a taken email** answers exactly like a new sign-up and stores nothing; the owner gets "someone tried to register with your email". Registering an email that only has pending sign-ups adds another pending sign-up.
- **Signing in before verifying** answers `invalid_credentials`, unless the password matches a pending sign-up for that email: then `email_not_verified`, which only someone who knows that password can see.
- **Wrong email and wrong password look the same** (`invalid_credentials`) and take the same time.
- **Growing delay, not lockout:** after 5 failed sign-ins for one email, each next attempt must wait longer (1 s, doubling, up to 15 minutes), answered with `sign_in_delayed` and `Retry-After`, from every IP. A correct password still has to wait. After 10 failures for one email from one IP, that IP is blocked for that email for 15 minutes and the user gets one "sign-in blocked" email per block. A stranger can slow sign-in for an email but never lock its owner out for long.
- **Rate limits per IP:** register 5 per hour; resend and reset requests 10 per hour; sign-in 30 per 15 minutes. Per email: 3 resends and 3 reset requests per hour, answered the same as success so they reveal nothing.
- **Verify by hand (staff):** for a customer whose verification email does not arrive. Staff find the pending sign-ups by exact email and verify one; the person then signs in with the password they chose. It does not sign anyone in, so `accounts.activated_at` (the trial start) is set at their first sign-in instead. Staff must confirm the person owns the address another way (for example, they wrote from it to support), because verifying a stranger's attempt hands them that email. Each verification is an audit event with the staff member and the pending sign-up's id.
- **Reset** ends every session, sends "password changed", and counts as verifying the email.
- **Password and email change** need the current password. A password change ends every other session. An email change sends a link to the new address (1 hour); when it is opened, the old address is told. If the new address already belongs to a user, that address gets a notice instead of a link and the request answers the same.
- **Sessions:** the staff rules (12 hours idle, 7 days at most, Redis, only a hash stored), in their own keys and cookie.
- **Links** use the dashboard origin from config (`DASHBOARD_URL`).
- **From the landing:** the header's Sign in and main button open the dashboard at the landing's own `DASHBOARD_URL`, in the visitor's language (`?lang=`, which wins over the saved choice and is then saved). Without that setting in production, the header shows no Sign in and its button scrolls to the page's end (`#start`). The other "Build your team" buttons on the page are CMS links, still `#start`.
- **Layout:** from 1024px wide, sign-in and sign-up sit beside a brand panel (`AuthBrandPanel`: the promise, the six agents, a draft waiting for approval; decorative and inert, the brand blue in both themes). The page is exactly the window: the panel never scrolls and leaves out the draft, then its body text, on short windows; only the form side scrolls. Below 1024px the form stands alone. The other auth pages and the admin keep the centered card.
- **The logo leads to the website** on every dashboard auth page (and the panel's logo too): the landing's home in the page's language (`/` or `/ar`), at `VITE_WEBSITE_URL`, set when the dashboard is built.
- **Kill switch:** with `customer_signup` off, `auth_register` and `auth_verifyEmail` answer `signup_closed`; sign-in, reset and profile keep working.
- **Arabic:** every page, error and email exists in English and Arabic, and the layout follows `dir`. Emails go in the user's language (for a pending sign-up, the page's language at sign-up).
- **Logs:** user and account ids and reason codes only; never an email address, name or token. Failed sign-in for an email with no user is logged with no id.

## Links

- Swagger operations: the operationIds in the API table
- Code: `apps/api/src/modules/core/auth/` (rules, jobs), `apps/api/src/modules/customer/auth/` (routes), `apps/api/src/modules/core/notifications/` (rules, jobs), `apps/api/src/modules/customer/notifications/` (routes), `apps/dashboard/src/modules/auth/`, `apps/dashboard/src/modules/settings/`
- New error codes: `email_not_verified`, `token_invalid`, `sign_in_delayed`, `signup_closed`, `reauth_required`, `email_taken`
- Log events: `auth.signup_requested`, `auth.email_verified`, `auth.login_succeeded`, `auth.login_failed`, `auth.login_blocked`, `auth.logged_out`, `auth.password_reset_requested`, `auth.password_reset`, `users.password_changed`, `users.email_change_requested`, `users.email_changed`
