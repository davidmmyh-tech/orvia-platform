# Feature flags and audit events

**Apps:** api, admin
**Status:** built (2026-12-11)

## Purpose

Two things every feature needs (feature-creation skill). **Flags** let an admin stop a feature, or keep a new one closed, without a deploy. **Audit events** record who changed what, and outlive the logs: the before and after of a change are cleared after 1 year and the event is deleted after 2 (data-retention.md). Both are platform pieces: features use them, and they have no customer-facing side.

## Main flow

```mermaid
sequenceDiagram
    actor Admin
    participant AdminApp as admin (flags)
    participant API as api (admin/flags)
    participant DB as Postgres
    participant Feature as any API process or worker

    Admin->>AdminApp: switch "Customer sign-up" on
    AdminApp->>API: PUT flag (enabled: true)
    API->>DB: one transaction: feature_flags row + audit_events row
    API-->>AdminApp: the flag
    Feature->>DB: isEnabled(customer_signup), at most every 5 s
    Feature-->>Feature: new work allowed
```

- **Flags are declared in code** (`flag-registry.ts`), so code can only ask for a flag that exists, and the admin can only show flags it has text for (a typecheck fails otherwise). A database row exists once a flag is first switched; no row means off.
- **Off until turned on.** A new feature ships with its flag off.
- **Each process caches flags for 5 seconds**, so a switch reaches every API process and the worker within that time. Code checks the flag when new work starts, so turning it off stops new work and leaves work already started alone.
- **An audit event commits with its change** (same transaction where there is one), so neither exists without the other.

## Routes

**Pages** (admin)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/flags` | staff, `admin` | signed out: `/login?redirect=/flags`; `editor`: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/flags` | `flags_list` | staff, `admin` |
| `PUT /v1/admin/flags/{flagKey}` | `flags_set` | staff, `admin` |
| `GET /v1/admin/audit-events` | `audit_list` | staff, `admin` |
| `GET /v1/flags` | `flags_get` | anyone, signed in or not |

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Turn a flag on or off | `/flags`, row switch, `admin` | `PUT /v1/admin/flags/{flagKey}` | optimistic: the switch moves at once, goes back on refusal | audit event `flag.changed`; `forbidden`, `not_found`, shown in the row |

`audit_list` has no page yet: the admin views for customer accounts (customer-accounts, part D) add one. Until then it serves support through Swagger.

## Rules and edge cases

- **Flags are global for now.** Per-account overrides come with customer accounts, once accounts exist.
- **The customer apps read the flags** (`flags_get`) to hide or disable what is off before anyone asks: sign-up and recovery requests say they are closed, invite buttons are disabled with why. It lists only the customer-facing flags (`CUSTOMER_FLAG_KEYS`), never staff-only switches. It is public because the sign-up page reads it before anyone signs in. The API still refuses on its own; the screen may lag a switch by the flags cache.
- **Setting a flag to its current value** changes nothing and writes no audit event.
- **What an audit event holds:** actor (`staff`, `user` or `system` with no id, for scripts and jobs), action, target, the changed fields before and after, and the request id, which joins it to that request's log lines. Ids and enums only: never secrets, names, emails or content. A name change is recorded as `displayNameChanged: true`.
- **Audit events are never changed or deleted**, and have no foreign keys, so they outlive the staff member or object they mention. Deleting a customer's personal data (customer-accounts, part C) must not need to touch them.
- **What is audited today:** flag changes; staff created (including the first admin, with the `system` actor), password reset, role, status or name changed; content published, rolled back, landing refresh retried. Each new feature adds its actions to `audit-actions.ts`.
- **Writing:** `AuditLog` (`apps/api/src/infra/audit`) can be injected anywhere, API or worker; reading is only through the admin module.
- **Language:** the admin is English only (decided 2026-12-12), so the flags page is too.

## Links

- Swagger operations: `flags_list`, `flags_set`, `audit_list`
- Code: `apps/api/src/infra/audit/`, `apps/api/src/modules/core/flags/` (rules, jobs), `apps/api/src/modules/admin/flags/` (routes), `apps/api/src/modules/admin/audit/`, `apps/admin/src/modules/flags/`
- Audit actions: `flag.changed`, `staff.created`, `staff.password_reset`, `staff.updated`, `content.published`, `content.rolled_back`, `content.refresh_retried`
- Log events: `flag.changed`

## Code map

<!-- code-map
start: apps/api/src/modules/core/flags/domain/feature-flags.ts
files:
  apps/api/src/modules/core/flags/**
  apps/api/src/modules/admin/flags/**
  apps/api/src/modules/customer/flags/**
  apps/api/src/infra/audit/**
  apps/api/src/modules/admin/audit/**
  apps/admin/src/modules/flags/**
  apps/dashboard/src/lib/flags*
  apps/dashboard/src/lib/flag-gate*
  apps/api/test/integration/flags-and-audit.int-spec.ts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/flags/domain/feature-flags.ts`. Reads and switches feature flags. Code asks `isEnabled` at the start of new work, so turning a flag off stops new work and leaves work already started alone.

**`apps/admin/src/modules/flags/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the flags module. Other code imports only from here. |
| `routes.tsx` | The admin's feature flags page, `/flags` (feature-flags-and-audit.md). Admins only. |

**`apps/admin/src/modules/flags/features/`**

| File | What it is for |
| --- | --- |
| `flag-list/flag-list.page.tsx` | Every feature flag the API knows. Admin only (the route and the API both check). |
| `set-flag/set-flag.switch.tsx` | The on/off switch of one flag, with its status. UI only; the change shows at once (see useSetFlag). |
| `set-flag/use-set-flag.ts` | Turns one flag on or off: shown at once, goes back if the API refuses, refetched when done. |

**`apps/admin/src/modules/flags/shared/`**

| File | What it is for |
| --- | --- |
| `flags-query.ts` | The flag list's read, and the name and description of each flag. A new flag in the API fails the typecheck here until it has text. |
| `flags.service.ts` | API calls of the flags module. Hooks and queries call these, never `api` directly. |

**`apps/api/src/infra/audit/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `audit-actions.ts` | Every audit action, `<area>.<past_tense>`. Renaming one breaks searches over old records, so treat these as an API. |  |
| `audit-log.ts` | Writes audit events (backend-logging, "Audit events"): who changed what, kept for good. Logs can be dropped; these cannot. | `AuditEvent` |
| `audit.module.ts` | Writes audit events, for every module (docs/features/feature-flags-and-audit.md). Reading them is the admin audit module's job (modules/admin/audit). |  |

**`apps/api/src/modules/admin/audit/`**

| File | What it is for |
| --- | --- |
| `audit.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | The audit trail (docs/features/feature-flags-and-audit.md), decided 2026-12-13. |

**`apps/api/src/modules/admin/audit/domain/`**

| File | What it is for |
| --- | --- |
| `audit-event.dto.ts` | An audit event as staff read it, the page of them, and the filters of the list (feature-flags-and-audit.md). |
| `audit-events.ts` | Reading the audit trail (feature-flags-and-audit.md): newest first, a page at a time. Writing is AuditLog's job. |

**`apps/api/src/modules/admin/audit/features/`**

| File | What it is for |
| --- | --- |
| `list-audit-events/list-audit-events.controller.ts` | Staff admins read the audit trail, newest first, filtered by target or actor (feature-flags-and-audit.md). |

**`apps/api/src/modules/admin/flags/`**

| File | What it is for |
| --- | --- |
| `flags.module.ts` | Staff routes for feature flags. The flags themselves are in core. |

**`apps/api/src/modules/admin/flags/features/`**

| File | What it is for |
| --- | --- |
| `list-flags/list-flags.controller.ts` | Staff admins list every feature flag with its state (feature-flags-and-audit.md). |
| `set-flag/set-flag.controller.ts` | Staff admins turn a feature flag on or off; the change is an audit event (feature-flags-and-audit.md). |

**`apps/api/src/modules/core/flags/`**

| File | What it is for |
| --- | --- |
| `flags.module.ts` | Feature flags (docs/features/feature-flags-and-audit.md): one switch per key feature, read by any module through FeatureFlags. |
| `retention.ts` | Retention rules of the flags module (data-retention.md): flags are kept, one current row each. |

**`apps/api/src/modules/core/flags/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `feature-flags.ts` | Reads and switches feature flags. Code asks `isEnabled` at the start of new work, so turning a flag off stops new work and leaves work already started alone. | `FeatureFlag` |
| `flag-registry.ts` | Every feature flag, declared here so code can only ask for a flag that exists. A flag is off until an admin turns it on. |  |
| `flag.dto.ts` | A feature flag as the API answers it, and the body that sets one (feature-flags-and-audit.md). |  |
| `flags.events.ts` | Log event names (backend-logging skill). Each change is also an audit event (`flag.changed`). |  |

**`apps/api/src/modules/customer/flags/`**

| File | What it is for |
| --- | --- |
| `flags.module.ts` | What the customer apps read of the feature flags (docs/features/feature-flags-and-audit.md). |

**`apps/api/src/modules/customer/flags/features/`**

| File | What it is for |
| --- | --- |
| `flag-states/flag-states.controller.ts` | Public: the sign-up page reads it before anyone signs in. Flags hold no secrets. |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `flag-gate.tsx` | An action (`children`) while its feature is on. Off, a disabled button with the same `label` and why. |
| `flags.ts` | The customer-facing feature flags: on or off (`flags_get`). |

**Tests**

- `apps/admin/src/modules/flags/features/flag-list/flag-list.page.test.tsx`
- `apps/admin/src/modules/flags/features/set-flag/set-flag.switch.test.tsx`
- `apps/api/test/integration/flags-and-audit.int-spec.ts`
<!-- /code-map -->
