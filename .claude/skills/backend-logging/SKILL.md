---
name: backend-logging
description: Logging rules for apps/api (NestJS backend). Use when adding or reviewing log calls, error handling, logger setup, or when deciding whether something should be logged or recorded as an audit event.
---

# Backend logging (apps/api)

Logger: `nestjs-pino`. One-time logger setup (packages, env vars, module config) is in `SETUP.md` in the project root, section 8.

## Rules

1. **Logs are not records.** Approvals, price or CMS changes, role changes and data exports are audit events in the database (`audit_events`), not log lines. Logs can be dropped; audit records cannot.
2. **Never log:**
   - secrets: passwords, tokens, session ids, one-time codes, API keys, webhook secrets, `process.env` or config objects;
   - payment data: card numbers, CVV, bank details (log the provider's payment id and status);
   - customer content: briefs, generated copy, files, comments, chat (log the id and type);
   - personal data: name, email, phone, address, IP (log the internal id);
   - request or response bodies and full headers;
   - whole entities (`logger.info(user)`).
3. **Log once, at the boundary.** Services throw. The global exception filter logs. Never log and rethrow.
4. **Constant message, values in fields.** Write `logger.info({ event, approvalId }, 'Approval submitted')`, never a message built from values. Messages are short English sentences.
5. **Use the logger only.** No `console.*`.
6. **One id follows the work.** Pass `req.id` into queued jobs and send it as `x-request-id` on calls to our own services, so one request can be traced across the whole system.
7. **Event names are constants.** Each module keeps its event names in one file (for example `approvals.events.ts`). No string literals scattered through the code.
8. **Every error returns its key (`errorCode`) and a constant English message** (`api-documentation` skill, rule 6); the apps show their own text for the key. **Every 5xx returns a `requestId`** and a generic message. Never return stack traces or internal messages.

## Levels

| Level | Use when | Examples |
| --- | --- | --- |
| `fatal` | The process cannot continue and exits. | Missing config at boot, database unreachable at startup. |
| `error` | An operation failed and someone may need to look. | Unhandled 5xx, job failed for good, payment capture failed, third party failed after retries. |
| `warn` | Handled, but unusual, or likely to become an error. | Retry succeeded, fallback config used, webhook signature mismatch, repeated login failures. |
| `info` | A business or lifecycle fact an operator wants in production. | Startup, job summary, approval submitted, task moved to "needs review". |
| `debug` | Developer tracing. Local and staging only. | See the debug list below. |

Rule of thumb: if support must answer "why did this fail?" from production logs, use `info` or above with fields. Otherwise use `debug`.

The global exception filter already logs every 5xx at `error`, once, with the `requestId`: `http.unhandled_error`, or `http.dependency_unavailable` (with `dependency`: `database` or `redis`) when Postgres or Redis cannot be reached, which answers 503 `service_unavailable`. Do not log an exception again before rethrowing it.

When telemetry is on (`docs/architecture.md`), the logger adds `traceId` to every line written inside a traced request or job; never add it yourself. Spans follow these same rules: nothing goes in a span attribute or a span name that could not go in a log line. The filter also records the 5xx on the request's span, so do not record it again.

Expected 4xx responses are not `error`. Log them only if the pattern matters, such as repeated failed logins (`warn`).

## When to log

- **Startup:** app started, port, names of config keys loaded (never values).
- **Third-party calls** (payments, email, AI providers, storage): operation, provider, status, `durationMs`, attempt, `errorCode`.
- **Jobs:** started, finished, retried, failed. One summary per job, never per item.
- **Auth:** login success and failure (`userId` and reason code), token refresh failure, access denied on sensitive resources.
- **State changes:** the id and `from` / `to` status, for example `task.status_changed`.
- **Handled exceptions you do not rethrow:** `warn` with the reason.
- **Staff config changes:** `info` in the log, and always an audit event.

Inbound requests are logged automatically, one line each. Do not add a second line for the same request. Health checks and polling are ignored.

## Debug only

Keep these at `debug`:

- ORM and SQL queries and their timings;
- workflow and agent pipeline decisions (which agent ran, which branch);
- third-party response shapes, with secrets and personal fields removed;
- cache hit and miss details;
- stack traces of errors handled on purpose.

To debug an incident in production, set `LOG_LEVEL=debug` for a short time, link the incident in the change note, and turn it off again.

## Field names

| Field | Meaning |
| --- | --- |
| `event` | `area.past_tense_action`, for example `job.failed`. Renaming breaks dashboards, so treat it as an API. |
| `req.id` | Request id, added automatically by the logger. Never set it by hand. |
| `userId`, `teamId`, `<entity>Id` | Internal ids only. |
| `durationMs`, `count` | Timing and batch size. |
| `errorCode` | Our stable code, for example `PROVIDER_TIMEOUT`. Map vendor errors to it at the adapter. |
| `err` | The error object (use this key so the stack is written). |

## Audit events

Write an audit event in the same transaction as the change, when possible. Fields: `actorId`, `action`, `targetType`, `targetId`, `before` and `after` (changed fields only), `requestId`, `occurredAt`.

## Review checklist

1. Is the level chosen by who must act?
2. Is the message constant, with values in fields?
3. Is there no secret, payment data, customer content or personal data?
4. Is it logged once, at the right boundary?
5. Should it be an audit event, not a log line?