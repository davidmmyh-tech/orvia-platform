# Sign up and sign in (customer accounts, part A)

**Apps:** api, dashboard, admin
**Status:** built (2026-12-11), behind the `customer_signup` flag

## Purpose

A business owner creates their Orvistra user, account and first workspace on one screen, proves the email is theirs, and signs in. They can reset a forgotten password and change their name, mobile, language, email and password. Nothing here says whether an email is registered.

## Main flow

```mermaid
sequenceDiagram
    actor Owner
    participant Dash as dashboard
    participant API as api (customer/auth)
    participant DB as Postgres
    participant Worker as worker
    participant Email as email port

    Owner->>Dash: /sign-up: name, email, password, business (and a package chosen on the landing)
    Dash->>API: register
    API->>DB: pending_signups row (password hash, token hash, the chosen package and period)
    API->>Worker: queue verify_email
    API-->>Dash: 204 (same answer if the email is taken)
    Dash->>Owner: "Check your email"
    Worker->>Email: send link /verify-email#token=…
    Owner->>Dash: opens the link
    Dash->>API: verify email (token)
    API->>DB: create user + account + workspace + owner membership, delete pending rows for that email
    API-->>Dash: 200 + orvistra_customer_session cookie
    Dash->>Owner: first workspace, or paying for the chosen package
```

- **Why `pending_signups`:** if sign-up created the user at once, a stranger could register someone else's email with a password the stranger knows, wait for the owner to sign up and click the link, and then share that user. Each attempt keeps its own password; only the attempt whose link is opened becomes the user, so the owner's own password always wins.
- **Opening the link is the first sign-in.** It sets `accounts.activated_at`, and the account gets the free AI credits then, once per owner email ([free-account.md](../billing/free-account.md); no trial since 2026-12-21).
- **Tokens:** 32 random bytes, only a SHA-256 hash stored, single use. Verification: 24 hours. Reset and email change: 1 hour. A new token of the same kind ends the previous one.
- **Tokens travel in the URL fragment** (`#token=…`), never the query string, so they stay out of server logs and `Referer` headers. The page sends the token in the request body, then removes it from the address bar.
- **Expired** pending sign-ups and tokens are removed by the daily retention run (data-retention.md).

### Your mobile number

Asked at sign-up and optional (the owner, 2026-12-26). It is the person's own Egyptian mobile (`phoneOf`, kept as `+20…`), so that Orvistra's team can reach them. It is not the business's phone ([business-details.md](../business-details.md)), which shoppers see: nothing is copied from one to the other. It is not proved, not used to sign in, and no message is sent to it. The person changes or empties it under `/settings/profile`; staff see it on the account's page and on a waiting sign-up. It is never logged, and goes with the pending sign-up or the user.

### A plan chosen first

Decided 2026-12-20; the steps changed 2026-12-26 ([customize-a-plan.md](../billing/customize-a-plan.md)). A package card's button on the landing opens the landing's own `/plan`, where the visitor adds to the package and sees the total. From there "Create your account" opens `/sign-up` and "I have an account" `/sign-in`, both with `?plan=<package key>&period=<period>` and `&workspaces=<n>&websites=<n>&blocks=<n>` for what was added; the free start's card opens `/sign-up` alone.

- **Beside the form:** the step bar (Plan, Account, Pay) and the chosen plan with its total, asked of the API each time (`packages_quote`). A choice that is not sold as the address has it is said calmly, and the form still works. The links between sign-up, sign-in and "Forgot your password" keep the choice, and so does the reset email's link (`plan` in `auth_requestPasswordReset`), so it is there after the new password on any device.

- **Kept with the sign-up.** The key and period are saved on the pending sign-up (`plan_package_key`, `plan_period`), and the extras with them (`plan_workspaces`, `plan_websites`, `plan_credit_blocks`), so the choice survives the email and another device. Malformed (not a key, not a sold period, one without the other) is `validation_failed`. Nothing checks it against what is on sale here: it is only a wish.
- **After the link, straight to payment.** The verification answers the new account and the choice; the dashboard opens `/accounts/{accountId}/billing/customize?plan=&period=&…&pay=true`: what was chosen and one pay button. An extra the package does not offer is dropped. That page alone says whether the plan is on sale. The choice is also kept with the new account, so leaving without paying shows "Finish your plan" on the billing page.
- **Already signed in, or signing in with a choice:** the same page of the person's own account (else the first account they are in). With a live plan it is a change of that plan, not a purchase; a member who is not the owner is told the owner pays. Without a choice, `/`.
- **Safe to tamper with.** The address carries no price and no other address: only a key, a period and two whole numbers, each checked against a fixed form (the dashboard drops an extra that is not a number from 0 to 50; the API refuses it), and the price and total are the API's when the dialog opens. Sign-in stays in the dashboard; the landing has none.

## Routes

**Pages** (dashboard; the language switches in place, there is no `/ar` path)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/sign-up?plan=&period=` | signed out | signed in: the customise page with the choice, else `/` |
| `/sign-in?redirect=<path>` | signed out | signed in: the `redirect` path (same site only), else `/` |
| `/sign-in?plan=&period=` | signed out | signed in: the customise page with the choice |
| `/verify-email#token=…` | anyone | token refused: a form to send a new link |
| `/forgot-password` | signed out | signed in: `/settings/profile` |
| `/reset-password#token=…`, with a plan's `?plan=&period=` when one was chosen | anyone | token refused: link to `/forgot-password` |
| `/confirm-email#token=…` | anyone | token refused: message, link to `/settings/profile` |
| `/settings/profile` | signed in | signed out: `/sign-in?redirect=/settings/profile` |
| admin `/users/pending` | staff, `admin` | signed out: `/login?redirect=/users/pending`; `editor`: `/cms` |
| `/` | signed in | the last workspace opened (`/w/{workspaceId}`), else the first; signed out: `/sign-in` |
| every other dashboard page | signed in | signed out: `/sign-in?redirect=<path>` |

Any dashboard page takes `?lang=en|ar`: it opens in that language and remembers it. The landing's header links to `/sign-in?lang=<locale>` (Sign in) and `/sign-up?lang=<locale>` (its main button), at the landing's `DASHBOARD_URL`; its `/plan` page adds the chosen package (A plan chosen first).

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `POST /v1/auth/register` | `auth_register` | anyone, rate limited |
| `POST /v1/auth/email-verification` | `auth_verifyEmail` | anyone with a token |
| `POST /v1/auth/email-verification/resend` | `auth_resendVerification` | anyone, rate limited |
| `POST /v1/auth/login` | `auth_login` | anyone, rate limited |
| `POST /v1/auth/logout` | `auth_logout` | anyone (public, so a stale cookie can always be cleared); ends the session the cookie names |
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
    landing -- a package's button --> signup
    mail[email link] --> verify["/verify-email"] --> home["/w/{workspaceId}"]
    verify -- package chosen --> pay["/accounts/{accountId}/billing/customize: pay"]
    signin2["/sign-in with a package"] --> pay
    signin["/sign-in"] -- Sign in --> home
    signin -- not verified --> sent
    signin -- Forgot password --> forgot["/forgot-password"] --> mail2[email link] --> reset["/reset-password"] --> signin
    profile["/settings/profile"] -- Save / Change password / Change email / Sign out everywhere --> profile
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Create account | `/sign-up` form, anyone | `auth_register` | waits | "check your email" with the address; `validation_failed` under the fields, `signup_closed`, `signup_country_not_allowed`, `rate_limited` |
| Send the link again | "check your email" screen, `/verify-email` refusal, sign-in refusal | `auth_resendVerification` | waits | same answer whether or not the email exists; `rate_limited` |
| Open verification link | `/verify-email`, anyone | `auth_verifyEmail` | spinner | signed in, sent to the new workspace; `token_invalid` (used, expired or unknown) |
| Sign in | `/sign-in` form, anyone | `auth_login` | waits | session, back to `redirect`; `invalid_credentials`, `email_not_verified` (offers Send again), `sign_in_delayed` (shows when to retry), `rate_limited` |
| Forgot password | `/forgot-password` form | `auth_requestPasswordReset` | waits | "if an account exists, we sent an email"; `rate_limited` |
| Set new password | `/reset-password` form | `auth_resetPassword` | waits | every session ends, "password changed" email, sent to `/sign-in` with a notice; `token_invalid`, `validation_failed` |
| Save name, mobile and language | `/settings/profile`, signed in | `users_updateMe` | waits | saved; the language applies at once |
| Change password | `/settings/profile` dialog: current and new password | `users_changePassword` | waits | other sessions end, "password changed" email; `invalid_credentials` under Current password |
| Change email | `/settings/profile` dialog: new email and password | `users_requestEmailChange` | waits | "we sent a link to the new address"; `invalid_credentials` under Password |
| Confirm new email | `/confirm-email`, anyone | `users_confirmEmailChange` | spinner | email changed, the old address is told; `token_invalid`, `email_taken` |
| Verify by hand | admin `/users/pending`: search by email, row button, staff `admin`, confirm dialog | `pendingSignups_verify` | waits | the user, account and workspace are created as if the link were opened, other pending sign-ups for that email removed, audit event `user.email_verified_by_staff`; `not_found` (already verified, expired or removed) |
| Sign out | user menu (side bar foot) | `auth_logout` | waits | cached data dropped, `/sign-in` |
| Sign out everywhere | `/settings/profile` | `auth_logoutAll` | waits | every session ends, `/sign-in` |

`auth_confirmPassword` is not a page action: a destructive action (parts B and C) answers `reauth_required` when the password was not entered in the last 10 minutes, and the dashboard asks for it in a dialog, then retries.

Every write first gets a CSRF cookie (`GET /v1/csrf`) and can fail with `csrf_invalid`.

## Rules and edge cases

- **Sign-up fields:** name, email, password, business name (the first workspace). No country is asked: sign-up is from Egypt only (below). The language is the one the page is in. Passwords follow the staff rules: 12 to 128 characters, argon2id.
- **Emails are stored lowercase and trimmed**, and compared that way.
- **Registering a taken email** answers exactly like a new sign-up and stores nothing; the owner gets "someone tried to register with your email". Registering an email that only has pending sign-ups adds another pending sign-up.
- **Signing in before verifying** answers `invalid_credentials`, unless the password matches a pending sign-up for that email: then `email_not_verified`, which only someone who knows that password can see.
- **Wrong email and wrong password look the same** (`invalid_credentials`) and take the same time.
- **Growing delay, not lockout:** after 5 failed sign-ins for one email, each next attempt must wait longer (1 s, doubling, up to 15 minutes), answered with `sign_in_delayed` and `Retry-After`, from every IP. A correct password still has to wait. After 10 failures for one email from one IP, that IP is blocked for that email for 15 minutes and the user gets one "sign-in blocked" email per block. A stranger can slow sign-in for an email but never lock its owner out for long.
- **Rate limits per IP:** register 5 per hour; resend and reset requests 10 per hour; sign-in 30 per 15 minutes. Per email: 3 resends and 3 reset requests per hour, answered the same as success so they reveal nothing.
- **Verify by hand (staff):** for a customer whose verification email does not arrive. Staff find the pending sign-ups by exact email and verify one; the person then signs in with the password they chose. It does not sign anyone in, so `accounts.activated_at` (when the free AI credits are given) is set at their first sign-in instead. Staff must confirm the person owns the address another way (for example, they wrote from it to support), because verifying a stranger's attempt hands them that email. Each verification is an audit event with the staff member and the pending sign-up's id.
- **Reset** ends every session, sends "password changed", does not sign in, and clears any sign-in delay on that email (opening the link proved the inbox).
- **Password and email change** need the current password. A password change ends every other session. An email change sends a link to the new address (1 hour); when it is opened, the old address is told. If the new address already belongs to a user, that address gets a notice instead of a link and the request answers the same.
- **Sessions:** the staff rules (12 hours idle, 7 days at most, Redis, only a hash stored), in their own keys and cookie.
- **Links** use the dashboard origin from config (`DASHBOARD_URL`).
- **From the landing:** the header's Sign in and main button open the dashboard at the landing's own `DASHBOARD_URL`, in the visitor's language (`?lang=`, which wins over the saved choice and is then saved). Without that setting in production, the header shows no Sign in and its button scrolls to the page's end (`#start`). The pricing cards' buttons open the landing's `/plan`, which leads to sign-up or sign-in with the choice; the free start's card opens sign-up without one (A plan chosen first). Without that setting they lead to `#start`. While no plan can be bought (`subscriptionsOpen` false in `packages_listPublic`: payments off or new subscriptions paused), the package cards' buttons are off and say so, with a link to the contact page and a number to call; the free start's card still opens sign-up (changed 2026-12-24, landing-cms.md). The other "Get started" buttons on the page lead to its end (`#start`).
- **Layout:** from 1024px wide, sign-in and sign-up sit beside a brand panel (`AuthBrandPanel`: the promise, the six agents, a draft waiting for approval; decorative and inert, the brand blue in both themes). The page is exactly the window: the panel never scrolls and leaves out the draft, then its body text, on short windows; only the form side scrolls. Below 1024px the form stands alone. The other auth pages and the admin keep the centered card.
- **The logo leads to the website** on every dashboard auth page (and the panel's logo too): the landing's home in the page's language (`/` or `/ar`), at `VITE_WEBSITE_URL`, set when the dashboard is built.
- **Kill switch:** with `customer_signup` off, `auth_register` and `auth_verifyEmail` answer `signup_closed`; sign-in, reset and profile keep working.
- **From Egypt only** (plan 14, decided 2026-12-20): `auth_register` and `users_startAccount` answer `signup_country_not_allowed` unless Cloudflare's `CF-IPCountry` header is `EG`. The country is checked, never stored or logged. No header in production is refused; locally and in tests `SIGNUP_DEV_COUNTRY` stands in for it (refused in production). Confirming the email is not checked again, and joining an account by invite is not a sign-up, so both stay open. A VPN gets past it; accepted.
- **Arabic:** every page, error and email exists in English and Arabic, and the layout follows `dir`. Emails go in the user's language (for a pending sign-up, the page's language at sign-up).
- **Logs:** user and account ids and reason codes only; never an email address, name or token. Failed sign-in for an email with no user is logged with no id.

## Links

- Swagger operations: the operationIds in the API table
- Code: `apps/api/src/modules/core/auth/` (rules, jobs), `apps/api/src/modules/customer/auth/` (routes), `apps/api/src/modules/core/notifications/` (rules, jobs), `apps/api/src/modules/customer/notifications/` (routes), `apps/dashboard/src/modules/auth/`, `apps/dashboard/src/modules/settings/`
- New error codes: `email_not_verified`, `token_invalid`, `sign_in_delayed`, `signup_closed`, `signup_country_not_allowed`, `reauth_required`, `email_taken`
- Log events: `auth.signup_requested`, `auth.email_verified`, `users.pending_signup_verified` (by staff), `auth.account_started`, `auth.login_succeeded`, `auth.login_failed`, `auth.login_blocked`, `auth.logged_out`, `auth.password_reset_requested`, `auth.password_reset`, `auth.password_confirmed`, `users.profile_updated`, `users.password_changed`, `users.email_change_requested`, `users.email_changed`

## Code map

<!-- code-map
start: apps/api/src/modules/customer/auth/features/register/register.service.ts
files:
  apps/api/prisma/schema/accounts.prisma
  apps/api/src/infra/providers/email/**
  apps/api/src/modules/core/auth/**
  apps/api/src/modules/core/notifications/**
  !apps/api/src/modules/core/notifications/domain/email-suppressions.ts
  apps/api/src/modules/customer/auth/**
  !apps/api/src/modules/customer/auth/features/start-account/**
  apps/api/src/modules/admin/users/features/list-pending-signups/**
  apps/api/src/modules/admin/users/features/verify-pending-signup/**
  apps/api/src/modules/admin/users/domain/pending-signup*
  apps/admin/src/modules/users/features/pending-signups/**
  apps/admin/src/modules/users/features/verify-signup/**
  apps/admin/src/modules/users/shared/pending-signups-query.ts
  apps/dashboard/src/modules/auth/**
  !apps/dashboard/src/modules/auth/features/accept-invite/**
  !apps/dashboard/src/modules/auth/features/recover-account/**
  !apps/dashboard/src/modules/auth/shared/chosen-plan-card*
  apps/dashboard/src/modules/settings/**
  !apps/dashboard/src/modules/settings/features/delete-user/**
  !apps/dashboard/src/modules/settings/features/start-account/**
  !apps/dashboard/src/modules/settings/features/your-accounts/**
  apps/dashboard/src/lib/session*
  apps/dashboard/src/lib/user-menu*
  apps/api/test/integration/customer-auth.int-spec.ts
  apps/api/test/integration/pending-signups.int-spec.ts
  apps/dashboard/e2e/sign-up.spec.ts
  apps/dashboard/e2e/password.spec.ts
uses:
  core/onboarding: a new account's onboarding, answered in `auth_me`
  core/entitlements: a new account's free AI credits, and each account's plan and usage in `me`
  core/flags: `customer_signup` opens or closes sign-up
  core/packages: the form of a package key, for the plan chosen on the landing
  core/billing: keeps the plan chosen on the landing with the new account, until it is paid for
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/customer/auth/features/register/register.service.ts`. Sign-up and "send the link again". Both answer the same whatever the email, so they reveal nothing.

**`apps/admin/src/modules/users/features/`**

| File | What it is for |
| --- | --- |
| `pending-signups/pending-signups.page.tsx` | Search by exact email, then one row per waiting sign-up. Staff admins only (the route and the API check). |
| `verify-signup/use-verify-signup.ts` | Verifies one sign-up. It creates an account, so it waits for the API (not optimistic). |
| `verify-signup/verify-signup.dialog.tsx` | Asks staff to confirm they checked the person owns the address, then verifies. UI only; see useVerifySignup. |

**`apps/admin/src/modules/users/shared/`**

| File | What it is for |
| --- | --- |
| `pending-signups-query.ts` | Pending sign-ups for one exact email. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `accounts.prisma` | Customer accounts (docs/features/customer-accounts/). Staff tables never mix with these. |

**`apps/api/src/infra/providers/email/`**

| File | What it is for |
| --- | --- |
| `email-provider.port.ts` | Sending email, in our words (plans/04). Modules inject EMAIL_PROVIDER and import only this file. |
| `email-provider.registry.ts` | Picks the email adapter from config. The env schema has already checked the keys it needs. |

**`apps/api/src/infra/providers/email/adapters/`**

| File | What it is for |
| --- | --- |
| `resend.adapter.ts` | Resend over its HTTP API (https://resend.com/docs/api-reference/emails/send-email). The only file that talks to Resend. |
| `simulated-email.adapter.ts` | Sends nothing: keeps each email in `outbox` (and the outbox folder when set). Used locally and in tests. |
| `webhook-signature.ts` | Returns the event id (`svix-id`) when the request is signed with the secret and recent; throws otherwise. |

**`apps/api/src/infra/providers/email/contract/`**

| File | What it is for |
| --- | --- |
| `email-provider.contract.ts` | One suite every email adapter passes (plans/04, "Every adapter passes the same contract tests"). |
| `email-webhook.contract.ts` | Every email adapter reads webhooks the same way (admin-views-bounces-and-recovery.md, Email bounces). |

**`apps/api/src/modules/admin/users/domain/`**

| File | What it is for |
| --- | --- |
| `pending-signup.dto.ts` | A sign-up waiting for its email link, as staff see it. Never its password or token. |
| `pending-signups.ts` | Sign-ups still waiting for their link, as staff see them and verify them by hand (sign-up-and-sign-in.md). |

**`apps/api/src/modules/admin/users/features/`**

| File | What it is for |
| --- | --- |
| `list-pending-signups/list-pending-signups.controller.ts` | Staff admins look up the sign-ups still waiting for one email address (sign-up-and-sign-in.md). |
| `verify-pending-signup/verify-pending-signup.controller.ts` | Staff admins verify a sign-up by hand, after confirming another way that the person owns the address (sign-up-and-sign-in.md). |

**`apps/api/src/modules/core/auth/`**

| File | What it is for |
| --- | --- |
| `auth.module.ts` | Customer sign-in for every caller group (docs/features/customer-accounts/sign-up-and-sign-in.md): the session, the guard on customer routes, link tokens, and completing a sign-up. |
| `retention.ts` | What sign-up and sign-in leave behind once it has expired (docs/features/customer-accounts/sign-up-and-sign-in.md). |

**`apps/api/src/modules/core/auth/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `auth.events.ts` | Log event names (backend-logging skill). Ids and reason codes only: never an email, name or token. |  |
| `authenticated-user.ts` | The signed-in customer, set on the request by CustomerAuthGuard. |  |
| `customer-auth.guard.ts` | Global guard: every route outside /v1/admin and /v1/storefront needs a signed-in customer unless it is @Public(). It reads only the customer cookie, so a staff session is unknown here. |  |
| `decorators.ts` | The signed-in customer. Only on customer routes that are not @Public(). |  |
| `email-quota.ts` | Caps the emails one address gets, so nobody can flood an inbox through Orvistra. A refused request answers the same as a sent one, so it reveals nothing. |  |
| `email.ts` | Emails are stored lowercase and trimmed, and compared that way. |  |
| `errors.ts` | The refusals of sign-up and sign-in, each with its `errorCode`. A bad link and bad credentials each have one answer, so nothing is revealed. |  |
| `links.ts` | Dashboard links in emails. Tokens go in the fragment (`#token=`), never the query string, so they stay out of server logs and Referer headers. |  |
| `me.dto.ts` | Everything the dashboard needs to start, in one call. |  |
| `open-workspaces.ts` | Which workspaces a person can open (members-and-workspaces.md): the one rule `loadMe` (the dashboard's first answer) and anything else that acts for "every workspace of mine" (the top bar's counts, a live connection's rooms) read. |  |
| `password-fields.ts` | Validation shared by every body that carries a password or a link's token: a new password (12 to 128 characters), the current one, a token. |  |
| `person-phone.ts` | A person's own mobile (sign-up-and-sign-in.md, Your mobile number): optional, private, and read as a shopper's is. The dashboard's form reads it with the same function. |  |
| `recent-password.ts` | Throws reauth_required when the password was not typed recently in this session. For parts B and C. |  |
| `session-cookie.ts` | The customer session. The staff guard never reads it, nor this guard the staff cookie. |  |
| `sign-in-limiter.ts` | Growing delay, not lockout (sign-up-and-sign-in.md, Rules). A stranger can slow sign-in for an email but never lock its owner out for long. |  |
| `signup-completer.ts` | Turns a pending sign-up into the user, their account, its first workspace and the owner membership, and removes every other pending sign-up for that email. Used when the link is opened, and when staff verify by hand. | `Account`, `AccountMember`, `PendingSignup`, `User`, `Workspace` |
| `signup-country.ts` | Whether a sign-up may start from where the request came. With no header (no Cloudflare: locally, in tests) SIGNUP_DEV_COUNTRY stands in; the environment refuses it in production, so there a missing header is refused. |  |
| `signup-gate.ts` | The kill switch: with `customer_signup` off, sign-up and verification answer signup_closed. And the market: a new account starts only from Egypt (plan 14); joining one by invite is not a sign-up. |  |
| `tokens.ts` | The tokens in emailed links: how long each kind lives, making one, and hashing it. Only the hash is stored. |  |
| `user-session.store.ts` | Customer sessions (`session:user:*`): the staff rules, in their own keys. |  |

**`apps/api/src/modules/core/notifications/`**

| File | What it is for |
| --- | --- |
| `notifications.jobs.module.ts` | Public surface, for tests. |
| `notifications.module.ts` | Customer emails (docs/features/customer-accounts/README.md, Emails): modules ask Notifications to send; a job sends through the email port and respects suppressions. |
| `retention.ts` | Retention rules of email records (data-retention.md): a suppression is kept, as a hash, so a bounced address is never emailed again. |

**`apps/api/src/modules/core/notifications/domain/`**

| File | What it is for |
| --- | --- |
| `email-templates.ts` | Subject, HTML and plain text of one email. Values are escaped; Arabic is laid out right to left. |
| `notifications.events.ts` | Log event names (backend-logging skill). Never the recipient or the email's values. |
| `notifications.ts` | Queues an email. `key` names this one email (for example `verify-<pendingId>-<tokenHashPrefix>`): the same key twice queues once, and it is the provider's idempotency key, so a retried job never sends twice. |

**`apps/api/src/modules/core/notifications/domain/email-templates/`**

| File | What it is for |
| --- | --- |
| `accounts.ts` | Invites, members, workspaces and deleting. |
| `billing.ts` | Plans, payments, refunds, add-ons and gifts. |
| `designs.ts` | Custom designs (sites/custom-designs.md): each step that waits on the owner. |
| `recovery.ts` | Getting an account back, and accounts staff paused. |
| `shared.ts` | Words and formats several templates share. |
| `sign-in.ts` | Sign-up, sign-in, passwords and email changes. |
| `sites.ts` | A workspace's store: what staff did to it (sites/abuse-controls.md). Staff's reason is never in an email. |
| `stores.ts` | Emails sent for a store about an order (docs/features/commerce/orders.md): to the shopper at each step they wait on, and to the store's owner when an order arrives. |
| `support.ts` | Orvistra's support (support-chat.md): that an answer waits, never what it says. |
| `types.ts` | A renewing line that is a place: a workspace, or a workspace's website. |

**`apps/api/src/modules/core/notifications/jobs/`**

| File | What it is for |
| --- | --- |
| `send-email.processor.ts` | Renders one email and sends it through the email port. The job id is the idempotency key, so a retry after a lost answer never sends twice. |

**`apps/api/src/modules/customer/auth/`**

| File | What it is for |
| --- | --- |
| `auth.module.ts` | Dashboard routes for sign-up, sign-in and the signed-in person, and the guard on every customer route. |

**`apps/api/src/modules/customer/auth/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `profile.service.ts` | The signed-in person's own profile: their name, mobile and language, their password, and confirming it. | `User` |

**`apps/api/src/modules/customer/auth/features/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `confirm-password/confirm-password.controller.ts` | The signed-in person gives their password again before something that cannot be undone (sign-up-and-sign-in.md). Rate limited. |  |
| `email-change/email-change.controller.ts` | The signed-in person asks to change their email, and opens the link sent to the new address (sign-up-and-sign-in.md). |  |
| `email-change/email-change.service.ts` | Changing a person's sign-in email (sign-up-and-sign-in.md): a link goes to the new address, and only opening it switches the address and tells the old one. | `PendingSignup`, `User`, `UserToken` |
| `me/me.controller.ts` | The signed-in person with their accounts, workspaces and each account's plan and usage: what the dashboard loads first (sign-up-and-sign-in.md). |  |
| `me/me.service.ts` | The signed-in person with their accounts, workspaces and each account's usage, in one answer. |  |
| `password-reset/password-reset.controller.ts` | Forgot password: asking for the link, and setting the new password with it (sign-up-and-sign-in.md). Public, and rate limited. |  |
| `password-reset/password-reset.service.ts` | Resetting a forgotten password (sign-up-and-sign-in.md). Asking answers the same whether the email has a user or not; setting the password ends every session and does not sign in. | `User`, `UserToken` |
| `profile/profile.controller.ts` | The signed-in person changes their name, mobile, language or password (sign-up-and-sign-in.md). |  |
| `register/register.controller.ts` | Signing up, and sending the verification link again (sign-up-and-sign-in.md). Public, and rate limited. |  |
| `register/register.dto.ts` | What sign-up takes, and the body of the routes that take only an email (sign-up-and-sign-in.md). |  |
| `register/register.service.ts` | Sign-up and "send the link again". Both answer the same whatever the email, so they reveal nothing. | `PendingSignup` |
| `sign-in/sign-in.controller.ts` | Signing in, signing out, and signing out everywhere (sign-up-and-sign-in.md). |  |
| `sign-in/sign-in.dto.ts` | Checked loosely: a malformed email must still look like a wrong password. |  |
| `sign-in/sign-in.service.ts` | Checks an email and password and opens a session (sign-up-and-sign-in.md). Repeated failures are slowed down, and every failure answers the same way. | `Account`, `User` |
| `verify-email/verify-email.controller.ts` | Opening the verification link, which completes the sign-up (sign-up-and-sign-in.md). Public. |  |
| `verify-email/verify-email.dto.ts` | The body of a route that takes a link's token, and what a verified sign-up answers (sign-up-and-sign-in.md). |  |
| `verify-email/verify-email.service.ts` | Completes a sign-up when its link is opened (sign-up-and-sign-in.md): creates the user, the account and its first workspace, and signs the person in. |  |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `session.service.ts` | API calls for the signed-in session. Hooks and queries call these, never `api` directly. |
| `session.ts` | The signed-in session in the dashboard: the `me` read every page uses, signing out, where to go after sign-in, and the workspace opened last. |
| `user-menu.tsx` | The signed-in person's menu, at the foot of the side bar: who they are, their profile and language (saved on the profile), light or dark and what the side menu shows (kept in this browser); managing the account (members, workspaces and billing for its owner and admins, settings for its owner); and sign out. |

**`apps/dashboard/src/modules/auth/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the auth module. Other code imports only from here. |
| `messages.ts` | Auth module strings (`auth.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | The dashboard's signed-out pages: sign-in, sign-up, the email links, the invite and account recovery (sign-up-and-sign-in.md, Routes). A signed-in person is sent on. |

**`apps/dashboard/src/modules/auth/features/`**

| File | What it is for |
| --- | --- |
| `confirm-email/confirm-email.page.tsx` | Opens the email-change link. Works signed in or out. |
| `forgot-password/forgot-password.page.tsx` | UI only; see useForgotPassword. |
| `forgot-password/use-forgot-password.ts` | Asks for a reset link. The answer is the same whether or not the email has an account. |
| `reset-password/reset-password.page.tsx` | UI only; see useResetPassword. |
| `reset-password/reset-password.schema.ts` | The reset-password form's rules: a new password, typed twice. Mirrors the API's password rule. |
| `reset-password/use-reset-password.ts` | Sets the new password with the link's token. Every session ends, so cached data goes too. |
| `sign-in/sign-in.page.tsx` | Email and password. UI only; the logic is in useSignIn. |
| `sign-in/sign-in.schema.ts` | Sign-in only checks something was typed: the API decides whether it matches. |
| `sign-in/use-sign-in.ts` | Sign-in logic: the form, the call and what follows. No markup. |
| `sign-up/sign-up.page.tsx` | One screen: you and your first business. Then "check your email". |
| `sign-up/sign-up.schema.ts` | The sign-up form's rules. Mirrors the API's register body; the page's language is sent with it, for the emails. |
| `sign-up/use-sign-up.ts` | Sign-up logic: the form and the call, with the plan chosen on the landing if any. On success the page shows "check your email" for the address. |
| `verify-email/use-verify-email.ts` | Opening the link signs in; the new workspace, or paying for the plan chosen first, opens next. No markup. |
| `verify-email/verify-email.page.tsx` | Opens the verification link. Refused: a form to send a new one. |

**`apps/dashboard/src/modules/auth/shared/`**

| File | What it is for |
| --- | --- |
| `auth-brand-panel.tsx` | The brand side of sign-in and sign-up: what Orvistra is, the team's four roles, and a draft waiting for you. The brand blue in both themes. |
| `auth-links.tsx` | "Question? Link" under an auth form. |
| `auth-page.tsx` | AuthLayout for the dashboard: its name, and the logo leading to the website in the page's language. |
| `auth.service.ts` | API calls for signing up and in. Hooks call these, never `api` directly. |
| `link-token.ts` | Tokens already read on this page load, by path: React may run an initializer twice in development. |
| `resend-verification.tsx` | Sends the verification link again: a button when the email is known, else an email field too. |
| `use-link-action.ts` | Runs a single-use link's call once, when the page opens: the token is spent on the first try, so a second call (StrictMode's second effect) would always fail. No markup. |
| `use-resend-verification.ts` | "Send the link again". The answer is the same whether or not a sign-up is waiting. |

**`apps/dashboard/src/modules/settings/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the settings module. Other code imports only from here. |
| `messages.ts` | Settings module strings (`settings.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | The dashboard's settings page, `/settings/profile`: profile, password, email, accounts and deleting the user. |

**`apps/dashboard/src/modules/settings/features/`**

| File | What it is for |
| --- | --- |
| `change-email/change-email.dialog.tsx` | UI only; see useChangeEmail. |
| `change-email/use-change-email.ts` | Sends a link to the new address; a wrong password shows under its field. No markup. |
| `change-password/change-password.dialog.tsx` | UI only; see useChangePassword. |
| `change-password/change-password.schema.ts` | The change-password form's rules: the current password and a new one, typed twice. Mirrors the API's password rule. |
| `change-password/use-change-password.ts` | Needs the current password; a wrong one shows under its field. No markup. |
| `profile/profile.page.tsx` | Name, mobile and language, then sign-in details. The email and password changes and "sign out everywhere" are their own features, passed in by the route. |
| `profile/profile.schema.ts` | The profile form's rules: a name, a mobile if they want, and a language. Mirrors the API's profile body. |
| `profile/use-profile.ts` | Name, mobile and language. Saving switches the language at once. |
| `sign-out-everywhere/sign-out-everywhere.card.tsx` | Ends every session, this one too, then goes to sign-in. Waits for the API. |

**`apps/dashboard/src/modules/settings/shared/`**

| File | What it is for |
| --- | --- |
| `settings.service.ts` | API calls for the profile. Hooks call these, never `api` directly. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/billing` | keeps the plan chosen on the landing with the new account, until it is paid for | `ChosenPlans` |
| `core/entitlements` | a new account's free AI credits, and each account's plan and usage in `me` | `Entitlements`, `FreeCredits`, `PLAN_SOURCES`, `PlanSource`, `UsageDto`, `planSource` |
| `core/flags` | `customer_signup` opens or closes sign-up | `FeatureFlags` |
| `core/onboarding` | a new account's onboarding, answered in `auth_me` | `Onboarding`, `OnboardingDto` |
| `core/packages` | the form of a package key, for the plan chosen on the landing | `PlanChoiceDto` |

**Tests**

- `apps/admin/src/modules/users/features/pending-signups/pending-signups.page.test.tsx`
- `apps/admin/src/modules/users/features/verify-signup/verify-signup.dialog.test.tsx`
- `apps/api/src/infra/providers/email/adapters/resend.adapter.spec.ts`
- `apps/api/src/infra/providers/email/adapters/simulated-email.adapter.spec.ts`
- `apps/api/src/modules/core/auth/domain/recent-password.spec.ts`
- `apps/api/src/modules/core/auth/domain/sign-in-limiter.spec.ts`
- `apps/api/src/modules/core/auth/domain/signup-country.spec.ts`
- `apps/api/src/modules/core/notifications/domain/email-templates.spec.ts`
- `apps/api/src/modules/core/notifications/jobs/send-email.processor.spec.ts`
- `apps/api/test/integration/customer-auth.int-spec.ts`
- `apps/api/test/integration/pending-signups.int-spec.ts`
- `apps/dashboard/e2e/password.spec.ts`
- `apps/dashboard/e2e/sign-up.spec.ts`
- `apps/dashboard/src/lib/user-menu.test.tsx`
- `apps/dashboard/src/modules/auth/features/forgot-password/forgot-password.page.test.tsx`
- `apps/dashboard/src/modules/auth/features/sign-in/sign-in.page.test.tsx`
- `apps/dashboard/src/modules/auth/features/sign-up/sign-up.page.test.tsx`
- `apps/dashboard/src/modules/auth/features/sign-up/sign-up.schema.test.ts`
- `apps/dashboard/src/modules/auth/features/verify-email/verify-email.page.test.tsx`
- `apps/dashboard/src/modules/auth/shared/link-token.test.ts`
- `apps/dashboard/src/modules/settings/features/change-password/change-password.dialog.test.tsx`
- `apps/dashboard/src/modules/settings/features/profile/profile.page.test.tsx`
<!-- /code-map -->
