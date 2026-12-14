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
