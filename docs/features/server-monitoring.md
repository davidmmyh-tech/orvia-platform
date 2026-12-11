# Server monitoring

**Apps:** api, admin
**Status:** live

## Purpose

Admins see whether the API server is healthy and fast right now, and read its recent logs, without logging in to the server. It covers the API process, its host and the database. Inspired by the bod portal's monitoring, cut to what one API server needs.

## Main flow

```mermaid
flowchart TD
    T[Every 5 s, in the API] --> S[Sample: process, host, database ping, last minute of requests]
    S --> R[Keep the last 360 samples: 30 minutes]
    R --> E{Each rule: above its limit?}
    E -- no --> OK[ok]
    E -- yes, not for its whole duration --> P[pending: Watch]
    E -- yes, for its whole duration --> F[firing: Alert, logged once]
    Q[Every API request] --> M[Timed by route pattern on finish] --> S
    L[Every log line] --> B[Last 500 lines, as written, redacted]
    A[Admin opens /monitoring] --> O[GET overview, every 5 s while the tab is visible]
    A --> G[/monitoring/logs: GET logs]
```

- Everything is in the API process's memory. A restart starts over; the host keeps the full log.
- Requests are grouped by route pattern (`/v1/admin/content/entries/:key`), never the raw address, which holds ids. Requests a guard refuses (401, 403) and unknown paths (404) count; `/health` does not, since the uptime check polls it.
- The log view reads the same lines pino writes to stdout, after its redaction, so nothing appears there that the log does not already hold.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/monitoring` | signed-in `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/monitoring/logs` | signed-in `admin` | as above |

Admins land on `/monitoring` after sign-in; editors on `/cms`.

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/monitoring/overview` | `monitoring_overview` | staff, `admin` |
| `GET /v1/admin/monitoring/logs?level=&q=&before=&limit=` | `monitoring_logs` | staff, `admin` |

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Read the overview | `/monitoring`, `admin` | `GET /v1/admin/monitoring/overview` every 5 s | skeleton rows the first time; after, the last answer stays | tiles, charts, rules, slow routes; `forbidden` |
| Pick a level | logs, level select | `GET /v1/admin/monitoring/logs?level=…&limit=25` | previous lines at reduced opacity | the newest 25 lines from that level up |
| Search | logs, search field | the same, with `q`, 300 ms after typing stops | previous lines at reduced opacity | lines whose message, event or request id contain every word |
| Older lines | scrolling near the end, or Load older lines | the same, with `before` = the last page's `nextCursor` | button busy | 25 more; the list stops at 200 and points to level and search |
| Live on or off | logs, switch (off when the page opens) | refreshes the loaded pages every 5 s when on; Refresh button when off | Refresh: its icon turns | — |
| Open a line | logs, row button | none | — | the line's other fields, as JSON |

## States

```mermaid
stateDiagram-v2
    [*] --> ok
    ok --> pending: value above the limit
    pending --> firing: above for the rule's whole duration
    pending --> ok: one sample under the limit
    firing --> ok: one sample under the limit
```

| Rule | Goes off when |
| --- | --- |
| Event-loop delay (p99) | above 200 ms for 2 min |
| Heap use | above 85 % for 5 min |
| Server memory | above 90 % for 5 min |
| Disk space | above 85 % for 10 min |
| CPU (share of one core) | above 90 % for 5 min |
| Server error rate | above 2 % for 5 min; minutes under 20 requests are skipped |
| Database response | above 500 ms for 2 min; no answer in 1.5 s counts |

## Rules and edge cases

- Admin only, in the API (`@StaffOnly("admin")`) and in the admin's routes and navigation.
- Read-only: no audit events and no feature flag; nothing in it changes data.
- The log view keeps pino's lines as written and parses them only when read: redaction happens as pino writes, so a hook or formatter would see secrets. A line over 16,384 characters keeps its level, time, message, event and request id, not its fields.
- A disk that cannot be read shows "Not readable" and never fires its rule. Load average is zero on Windows and shows "Not on this system".
- Charts run left to right in both languages, like numbers. Each has one series, a dashed limit line and a table view.
- Not built (decided 2026-12-11): history past 30 minutes (needs storage), alert emails (no email service yet), several API instances (each one reports only itself).

## Links

- Swagger operations: `monitoring_overview`, `monitoring_logs`
- Code: `apps/api/src/modules/admin/monitoring`, `apps/api/src/infra/logger/recent-logs.ts`, `apps/admin/src/modules/monitoring`
- Log events: `monitoring.rule_firing`, `monitoring.rule_resolved` (warn and info, once per change), `monitoring.sample_failed`
