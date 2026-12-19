# First-time setup

**Apps:** api, admin
**Status:** built (2026-12-11)

## Purpose

On a fresh install there are no staff accounts, so nobody can sign in. First-time setup lets the person installing Orvistra create the first admin (the owner) from the admin app, with their own username and password. It is part of auth. It closes for good as soon as any staff account exists. After that, admins create accounts on the Staff page (see staff-login.md).

## Main flow

```mermaid
sequenceDiagram
    actor Owner
    participant Admin as admin (auth)
    participant API as api (auth)
    participant DB as Postgres
    participant Redis

    Owner->>Admin: open the admin
    Admin->>API: GET auth setup
    API->>DB: any staff account?
    API-->>Admin: status open, tokenRequired
    Admin->>Owner: setup page (not the sign-in page)
    Owner->>Admin: setup token (servers only), name, username, password
    Admin->>API: POST auth setup
    API->>API: check the setup token
    API->>DB: lock, check still empty, create admin
    API->>Redis: create session
    API-->>Admin: 201 profile + orvistra_staff_session cookie
    Admin->>Owner: signed in, on the home page
```

## Routes

**Pages** (admin)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/setup` | anyone, while setup is `open` or `closed` (always asks the API) | `done`, or the API cannot be reached: `/login` |
| `/login` | — | sends you to `/setup` while no staff account exists; skips the check once this browser has seen `done` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/auth/setup` | `auth_setupStatus` | anyone |
| `POST /v1/admin/auth/setup` | `auth_setup` | anyone with the setup token (none needed locally), while no staff account exists; 5 per IP per 15 minutes |

## Actions

```mermaid
flowchart LR
    open["/login or /setup"] --> status{setup status}
    status -- open --> form["/setup form"] -- Create admin account --> home["/ (signed in)"]
    status -- closed --> note["/setup: use staff:create"]
    status -- done --> login["/login"]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Create admin account | `/setup` form, anyone (with the token on servers) | `POST /v1/admin/auth/setup` | waits; the button shows "Creating account…" | session cookie, `/`; this browser stores `done`; `setup_token_invalid` under Setup token, `setup_closed`, `setup_done`, `validation_failed` under the fields, `rate_limited`, `csrf_invalid` |

## States

```mermaid
stateDiagram-v2
    [*] --> closed: no staff, server without SETUP_TOKEN
    [*] --> open: no staff, local or SETUP_TOKEN set
    closed --> open: SETUP_TOKEN set and API restarted
    open --> done: first admin created
    closed --> done: first admin created with staff:create
    done --> [*]
```

`GET /v1/admin/auth/setup` returns the status. It is computed on each call: `done` when any staff account exists, otherwise `open` or `closed` depending on the token. Nothing is stored.

## Rules and edge cases

- **Protected by a setup token outside local.** The API is a public host, so on staging and production setup needs `SETUP_TOKEN` (an env var on the API, at least 32 characters). The owner types the same value on the setup page. Locally (`APP_ENV=local`) no token is needed.
- **No token, no setup page.** On a server without `SETUP_TOKEN`, setup is `closed`: create the first admin with `staff:create` instead (staff-login.md). Remove `SETUP_TOKEN` once setup is done; it does nothing after that.
- **Only once, even under a race.** Creation takes a Postgres advisory lock and checks again that there are no staff accounts, inside one transaction. Two setups at the same moment create one admin; the other gets `setup_done`.
- **The token is compared in constant time** (sha256 digests with `timingSafeEqual`), and never logged or returned.
- **Rate limit:** 5 attempts per IP per 15 minutes, so the token cannot be guessed.
- **Same account rules as any staff account:** username 3 to 32 of `a-z 0-9 . _ -`, stored lowercase; password 12 to 128 characters, stored as an argon2id hash. The role is always `admin`.
- **Signed in at once:** setup starts a session like a sign-in, so the owner lands on the home page.
- **Errors:** `setup_token_invalid` (403), `setup_closed` (403, no token configured), `setup_done` (409), `validation_failed`, `rate_limited`, `csrf_invalid`.
- **No feature flag or admin controls, by design.** Setup runs before any admin exists, so nobody could turn a flag on. It switches itself off for good with the first account, and on servers it stays closed without `SETUP_TOKEN`.
- **Audit:** the first admin is recorded as `staff.created` with the `system` actor, since nobody is signed in yet.
- **Language:** the admin is English only (decided 2026-12-12), so the setup page is too.

## Links

- Swagger operations: `auth_setupStatus`, `auth_setup`
- Code: `apps/api/src/modules/admin/auth/features/first-setup/`, `apps/admin/src/modules/auth/features/setup/`
- Tests: `apps/api/test/integration/first-setup.int-spec.ts`; e2e `apps/admin/e2e/first-setup.setup.ts` runs setup in the browser at the start of every e2e run (empty `orvia_e2e` database), and the other e2e tests sign in as that admin.
- Log events: `auth.setup_completed` (info, staff id), `auth.setup_refused` (warn, reason code only)

## Code map

<!-- code-map
start: apps/api/src/modules/admin/auth/features/first-setup/first-setup.service.ts
files:
  apps/api/src/modules/admin/auth/features/first-setup/**
  apps/admin/src/modules/auth/features/setup/**
  apps/api/test/integration/first-setup.int-spec.ts
  apps/admin/e2e/setup.spec.ts
  apps/admin/e2e/first-setup.setup.ts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/admin/auth/features/first-setup/first-setup.service.ts`. Creates the first admin on an empty install (docs/features/first-time-setup.md).

**`apps/admin/src/modules/auth/features/`**

| File | What it is for |
| --- | --- |
| `setup/setup.page.tsx` | Creates the first admin on an empty install (docs/features/first-time-setup.md). UI only; the logic is in useSetup. |
| `setup/setup.schema.ts` | First-time setup rules (docs/features/first-time-setup.md). The setup token is asked for on servers only. |
| `setup/use-setup.ts` | First-time setup logic: the form, the API call, and what follows. No markup. |

**`apps/api/src/modules/admin/auth/features/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `first-setup/first-setup.controller.ts` | Creating the first admin on a new server (first-time-setup.md). No sign-in: the setup token is the proof, and the routes close once an admin exists. |  |
| `first-setup/first-setup.dto.ts` | What first-time setup takes and answers: whether setup is open, closed or done, and the first admin's details with the setup token (first-time-setup.md). |  |
| `first-setup/first-setup.service.ts` | Creates the first admin on an empty install (docs/features/first-time-setup.md). | `StaffUser` |
| `first-setup/setup-token.ts` | Who may run first-time setup (docs/features/first-time-setup.md): locally anyone; on a server only with the configured SETUP_TOKEN, and nobody when none is configured. |  |

**Tests**

- `apps/admin/e2e/first-setup.setup.ts`
- `apps/admin/e2e/setup.spec.ts`
- `apps/admin/src/modules/auth/features/setup/setup.page.test.tsx`
- `apps/admin/src/modules/auth/features/setup/setup.schema.test.ts`
- `apps/api/src/modules/admin/auth/features/first-setup/setup-token.spec.ts`
- `apps/api/test/integration/first-setup.int-spec.ts`
<!-- /code-map -->
