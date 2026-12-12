---
name: feature-creation
description: The definition of done for building a new feature in Orvia (apps/api, dashboard, admin), from plan to release. Covers admin monitoring and controls, feature flags, permissions, audit, API contract, English and Arabic, tests, logging and docs. Use when starting, building or reviewing a new feature, or a large change to one.
---

# Feature creation

A feature is done when every section below is done. Each section points to the skill that holds its detailed rules. Do not repeat those rules here.

## 1. Plan (before code)

- Write `docs/features/<feature>.md` from the template, with the main flow diagram, the routes (page paths and endpoints) and the actions (`feature-documentation` skill). Agree on it before building.
- List the data the feature owns, its statuses, who can do what, and which third parties it calls.
- Decide the flag name (`<feature>`) and what the admin must see and control (section 3).

## 2. Build

- **API contract:** endpoints, DTOs and errors documented with Swagger, then `pnpm api:generate` (`api-documentation` skill).
- **Permissions:** every endpoint states who may call it (customer of the team, staff, admin) and is enforced by a guard. A customer can never reach another team's data.
- **Audit events:** every staff action and every change to approvals, prices, content or roles writes an audit event.
- **Logging:** event names as constants, third-party calls and job summaries logged, nothing sensitive (`backend-logging` skill).
- **Failure handling:** third-party calls have a timeout, retries with a limit, and a clear state when they give up. Webhooks and payment events are idempotent.
- **Data changes:** schema changes go in a migration that can run on live data. Backfills run as a job, not inside the migration.
- **Display text is a frontend job.** The backend is English only and never returns text meant for display. It returns keys and enums (`errorCode`, status enums, message keys), and the frontend turns them into text. In the dashboard every new key or enum value gets English and Arabic text in the same PR, in the module's own `messages.ts` (`defineMessages("<module>", { en, ar })`), registered once in the app's `lib/i18n.ts`. The admin is English only and writes its text in place. API error text goes in `@orvia/i18n` (`catalogs/errors.ts`), in both languages.
- **Frontend:** pages, forms and components follow the `frontend` skill (shared components, no native pickers, forms through `useAppForm`).

## 3. Admin monitoring and controls

Every feature gives the admin a way to see it and to stop it.

- **Feature flag:** the feature sits behind a flag, off by default. The admin can turn it on or off globally and per team. Turning it off stops new work without breaking work in progress.
- **Kill switch:** features that call paid or external services (AI providers, email, payments) must be stoppable from the admin without a deploy.
- **Monitoring view:** the admin shows the feature's key numbers: usage, items in each status, failures, and items stuck in a status for too long.
- **Recovery actions:** where a job can fail, the admin can see the failed items and retry or cancel them.
- **Limits:** usage that costs money has a per-team limit the admin can change.
- Every admin control is permission-checked and writes an audit event.

## 4. Tests

Follow the `testing` skill. At minimum: unit tests for the rules, integration tests for each endpoint including permission refusals and audit events, and an e2e test for the main flow (in English and Arabic in the dashboard; English in the admin). Test the flag both on and off.

## 5. Release

- Ship with the flag off. Turn it on for a test team in staging, then for real teams.
- Check the logs and the admin monitoring view after turning it on.
- Know how to turn it off: the flag, and whether data written so far needs clean-up.

## Definition of done

1. Feature doc written, with the flow diagram, routes and actions matching the code, and listed in the index.
2. Swagger complete, spec and client regenerated.
3. Permissions enforced and tested.
4. Audit events written and tested.
5. Logs follow the logging rules.
6. Admin has the flag, kill switch (if external services), monitoring and recovery actions.
7. Backend returns keys and enums only; every one has text in the frontend (English and Arabic in the dashboard).
8. Unit, integration and e2e tests pass, flag on and off.
9. Release plan: flag off, staging, rollout, off-switch known.
