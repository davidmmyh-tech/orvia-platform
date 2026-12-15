# Feature name

**Apps:** api, dashboard, admin (keep those that apply)
**Status:** planned / in progress / live

## Purpose

Who uses this feature, and what problem it solves. Two or three sentences.

## Main flow

```mermaid
flowchart TD
    A[User starts] --> B{Decision}
    B -- yes --> C[Result]
    B -- no --> D[Other result]
```

Short notes on the steps the diagram does not make obvious.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/example` | signed-in `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| landing | `/example`, `/ar/example` | anyone | — |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/examples` | `examples_list` | staff, any role |
| `PATCH /v1/examples/{exampleId}` | `examples_update` | staff, `admin` |

## Actions

```mermaid
flowchart LR
    page[/example] --> toggle[switch: enable] --> list[list updated]
    page --> create[New: dialog] --> save[Save] --> list
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Enable or disable | row switch, `admin` | `PATCH /v1/examples/{exampleId}` | optimistic: shown at once, goes back on refusal | row updated; `forbidden`, `not_found` |
| Create | New dialog, `admin` | `POST /v1/examples` | waits; dialog cannot close | dialog closes, list refreshed; `validation_failed` under the fields |

## States (if the feature has statuses)

```mermaid
stateDiagram-v2
    [*] --> working
    working --> needs_review
    needs_review --> approved
    approved --> [*]
```

What moves an object between states, and who can do it.

## Rules and edge cases

- Business rules the code enforces, and why.
- What happens on failure (third party down, retry, timeout).
- Permissions: who can see and do what.
- Arabic or RTL differences, if any.

## Links

- Swagger operations: `module_action`
- Code: `apps/api/src/...`
- Audit events and log events this feature writes

## Code map

<!-- code-map
start: apps/api/src/modules/core/example/domain/examples.ts
files:
  apps/api/src/modules/core/example/**
  apps/api/src/modules/customer/example/**
  apps/api/test/integration/example.int-spec.ts
  apps/dashboard/src/modules/example/**
uses:
  core/entitlements: why this feature needs it
-->
<!-- /code-map -->
