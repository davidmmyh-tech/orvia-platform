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
