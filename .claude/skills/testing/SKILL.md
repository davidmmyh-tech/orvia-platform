---
name: testing
description: Testing rules for the Orvistra monorepo: unit, integration and e2e tests for apps/api (NestJS), the React apps (dashboard, admin), the sites app (every store's pages) and the shared packages (ui, api-client). The landing app is excluded. Use when writing, reviewing or running tests, choosing which test type to write, handling third-party services in tests, or creating test data.
---

# Testing

## Tools (decided)

| App | Unit | Integration | E2E |
| --- | --- | --- | --- |
| `apps/api` (NestJS) | Jest + `@nestjs/testing` | Jest + `@nestjs/testing` + supertest, real database | None yet; the apps' e2e covers the API |
| `apps/dashboard`, `apps/admin` (React) | Vitest + Testing Library | Vitest with mocked API responses | Playwright against the running app with the API |
| `apps/sites` (Next, every store's pages) | Vitest, the pure rules in `lib/` | — | Playwright against its production build with the API |
| `packages/ui`, `packages/api-client` | Vitest (+ Testing Library for components) | — | covered by the apps' e2e |

Keep one runner per app. Do not mix Jest and Vitest inside `apps/api`.

## Test types

- **Unit:** one class or pure function. Dependencies are fakes (in-memory implementations of the ports), not mocks of every method. Fast, no I/O, no timers.
- **Integration:** an API module with its real database, HTTP through supertest, and the real guards, pipes and filters. Test the use cases that matter: approval flow, permissions, audit event written with each change, state transitions.
- **E2E:** a user journey through the real UI and API. Keep it to the critical paths (sign up and hire a team, review and approve work, admin edits CMS content). Do not repeat unit cases here.

## Rules

1. **Real database for integration.** Never mock the repository in an integration test. A mock passes when the SQL is wrong.
2. **Third-party services are never called from tests.** Payments, email, AI providers and storage go through an adapter. Tests use a fake adapter. Contract tests against vendor sandboxes live in a separate suite, run on demand, with keys from environment variables.
3. **Each test owns its data.** Create data with factories in the test, and clean up with a transaction rollback or truncate. No test depends on another test's data or run order.
4. **Deterministic.** Inject the clock and ids. No real `Date.now()` or random values in assertions. No sleeps; wait for a condition.
5. **Both languages.** Dashboard UI tests run in English and in Arabic (RTL). Check `lang` and `dir` on the page, and that the Arabic text is present. The admin is English only: no Arabic tests there.
6. **Tests check the audit trail.** A test that changes an approval, a price, CMS content or a role also asserts the audit event exists.
7. **Logs stay clean.** Auth and payment tests assert that no secret appears in the logs (see the `backend-logging` skill).
8. **Test data is fake.** No real customer names, emails, prices or claims, even in fixtures. Use obvious placeholders such as `test-team-1`.
9. **Test environment config** is in `.env.test.example` (committed). Real values never go in the repo.
10. **Parallel-safe.** Tests run in parallel. Each worker uses its own database or schema, and each test uses unique ids. No shared global state between tests.
11. **Shared helpers live in `@orvistra/testing`** (`packages/testing`): factories, fakes for third-party adapters, and test-app builders. Never copy a factory or fake between apps.
12. **The API code is the contract.** The API's controllers and DTOs produce the OpenAPI spec, and `@orvistra/api-client` types are generated from it. Never write API types by hand, and never import `apps/api` into a frontend.
    - Dashboard and admin unit and component tests mock the API with responses typed from `@orvistra/api-client`, so an API change breaks the mock at compile time.
    - E2E tests use the real API, with no mocks, on their own stores: never the dev database or dev Redis. Sites e2e starts its own API (:4120) and sites server (:3101) on `orvia_sites_e2e` and Redis db 15, reaches stores at `<slug>.localhost:3101`, and sends any other host in the `Host` header. Admin e2e starts its own API (:4100) and admin (:5175) on `orvia_e2e` and Redis db 2; dashboard e2e its own API (:4110), worker and dashboard (:5176) on `orvia_dashboard_e2e` and Redis db 3, so both can run at once. Each is emptied at the start of its run (`e2e/global-setup.ts`, through `@orvistra/testing/e2e`).
    - Dashboard e2e reads emails from the worker's simulated outbox (`test-results/outbox`, `e2e/outbox.ts`), gives each test its own addresses and its own visitor IP (`e2e/test.ts`, so per-IP limits never mix tests), and imports `test` from `./test`, not `@playwright/test`.
    - After changing a controller or DTO, regenerate the spec and client (`pnpm api:generate`) and commit both.
13. **Frontend behaviour that users rely on is tested where it lives.**
    - A form's schema has unit tests. Its hook or component test checks that an API error lands under the right field.
    - A quick action (optimistic) has a test that the screen changes before the API answers, and goes back with an error when the API refuses: hold the mocked reply until the test releases it.
    - A shared component in `@orvistra/ui/app` is tested in `packages/ui`, in English and Arabic, rendered inside the shared messages.
14. **Flaky tests are fixed or quarantined the same day.** Do not add retries to make a test pass. In Playwright, retries only in CI, and traces are kept on failure.

## Must-have coverage

Write these tests before the feature is called done:

- authentication and token refresh;
- permissions: a customer sees only their own team's work, and an admin action is refused for a normal user;
- every state change in an approval or task flow;
- payment and webhook handling: signature check, and idempotency (the same event twice is applied once);
- audit events for every staff change;
- redaction: no secret or personal data in the logs;
- server states in the apps: each page that reads data is tested loading, failed and empty next to the filled case, and not found or refused where it can happen (`frontend` skill, Server state).

Do not set a global coverage percentage yet. Review coverage on these areas instead.

## Naming and location

- Unit tests sit next to the code: `approvals.service.spec.ts`, `Button.test.tsx`.
- API integration tests: `apps/api/test/integration/*.int-spec.ts`.
- API e2e tests: none yet (`apps/api/test/e2e/*.e2e-spec.ts` when one is written).
- Playwright tests: `apps/<app>/e2e/*.spec.ts`.

## Commands

Run from the repo root. Test tools must be set up first (see `docs/SETUP.md`).

| Command | What it runs |
| --- | --- |
| `pnpm test` | Unit tests in all apps |
| `pnpm test:int` | API integration tests (needs the test database) |
| `pnpm test:e2e` | E2E tests in all apps that have them |
| `pnpm api:generate` | Regenerate the OpenAPI spec and `@orvistra/api-client` from the API code |
| `pnpm --filter @orvistra/api test` | API unit tests |
| `pnpm --filter @orvistra/api test:watch` | API unit tests, watch mode |
| `pnpm --filter @orvistra/api test:int` | API integration tests |
| `pnpm --filter @orvistra/api test:e2e` | API e2e tests (none yet; passes with no tests) |
| `pnpm --filter @orvistra/dashboard test` | Dashboard unit tests |
| `pnpm --filter @orvistra/dashboard test:e2e` | Dashboard e2e tests |
| `pnpm --filter @orvistra/admin test` | Admin unit tests |
| `pnpm --filter @orvistra/admin test:e2e` | Admin e2e tests |
| `pnpm --filter @orvistra/ui test` | Shared components and their helpers |
| `pnpm --filter @orvistra/api-client test` | Query helpers (`optimisticUpdate`) |

Run only what changed since `main` (use this before pushing):

- `pnpm turbo run test --filter=...[origin/main]`
- `pnpm turbo run test:int --filter=...[origin/main]`

Run one file or one test:

- `pnpm --filter @orvistra/api test -- approvals.service.spec.ts`
- `pnpm --filter @orvistra/api test -- -t "rejects a second approval"`
- `pnpm --filter @orvistra/dashboard test:e2e -- review.spec.ts`
- `pnpm --filter @orvistra/dashboard test:e2e -- --grep "Arabic"`

Do not set `LOG_LEVEL` by hand. The test setup sets it to `silent`.

## Known pitfalls

Mistakes that have cost a run before. Add one when a test fails for a reason that is not a bug.

**API integration**
- **Clock jumps end sessions.** After `t.clock.advance` past a session's life (days, months), sign the user in again (`browser.signInCustomer(email)`) before the next call, or it answers 401.
- **The FakeClock moves.** Fixtures advance it, so compare dates to each other (`endsAt - startsAt`, or values from the response), not to a date written in the test.
- **The database enforces rules too.** A package needs its first version in the same nested `create`; a user owns one account. Insert test data the way the code does, not row by row.
- **`reset` empties every table of the schema** (`test/integration/helpers.ts`): a new table needs nothing. **New flags go in the flags list** in `flags-and-audit.int-spec.ts`.
- **Integration files run side by side, four at a time,** each Jest worker on its own database (`orvia_test`, `orvia_test_2`…) and Redis db (`test/worker-stores.ts`; the setup makes and migrates them). A test never names a database or a Redis db itself, and never relies on another file having run.
- **Simulators keep state across tests:** call their `reset()` in `beforeEach`.
- **Landing refreshes merge while one is queued**, so a second save does not add a deploy row. Check the cleared cache (the public list) instead.
- **An `async` helper returns a Promise**, so `helper().expect(200)` fails. Pass the expected status into the helper.

**Frontend (dashboard, admin)**
- A feature never imports another feature, not even in a test: split the test, or move the shared piece to `shared/`.
- A dialog that refreshes its page's queries on success can unmount before its confirmation shows. Refresh when the dialog closes.

**E2E (Playwright)**
- **E2E builds what it runs, apart from dev:** each suite compiles the API into `apps/api/dist-e2e-<suite>` and serves its app's production build from `dist-e2e`, fresh each run. Never point e2e at `apps/api/dist`: `nest build` empties it under your running `pnpm dev`.
- **An e2e database is migrated before it is emptied,** so it still holds the last run's rows when a new migration runs. A migration that adds a check must deal with the rows that exist (seen with stage 1's stand-in stores), which is also what a real database needs.
- **Run both suites with `pnpm test:e2e --continue`**, so one failure does not stop the other. Workers are fixed (dashboard 3, admin 2): more browsers than that on an 8-core machine beside the dev stack stalled single steps past their waits.
- **The simulated email outbox is written atomically** (temp file, then rename). Keep it so: the tests poll that folder and once read half a file.
- **An optimistic UI change is not the save.** Before checking an effect elsewhere (another session, a reload), wait for the API response (`page.waitForResponse`).
- **The Orvistra loader is a `status` too.** Scope a status check to its form or dialog (`page.locator("form").getByRole("status")`), never the whole page.
- **Match text exactly** (`{ exact: true }`) when a number can be a prefix of another ("1 of 1" in "1 of 10" while a list reloads).
- **Wait for the page you land on, not text both pages share:** after paying, "Test Starter" is on the plans page and billing; "Active" is only on billing.
- **Staff sign-in is limited to 10 tries per address in 15 minutes, and the admin run shares one address.** A test that only needs to be signed in starts from the saved session (`test.use({ storageState: ADMIN_STATE_FILE })`); only a test about signing in signs in.
- **Seed SQL written by hand goes stale when a table gains a required column.** When a migration adds one, search the e2e folders for inserts into that table.
- **A drag near the window's bottom edge scrolls the page by itself**, and the target slides from under the pointer. Put the target in the middle of the window before a mouse drag (`scrollIntoView({ block: "center" })`), and wait for the page to mark the target before letting go.
- **Read the starting state instead of assuming a fresh database** (the CMS test reads the live version first), so a retry or a second run passes too.

## Review checklist

1. Is the test the lowest level that proves the behaviour?
2. Are third-party services faked, not called?
3. Does the test create and clean its own data?
4. Are time and random values controlled?
5. For dashboard UI: is it covered in English and Arabic?
6. For changes that touch state, permissions or money: is there an audit or permission assertion?