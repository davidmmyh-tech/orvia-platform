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
| admin | `/monitoring/outbox` | signed-in `admin` | as above; the page is the outbox's ([outbox.md](outbox.md)) |

Admins land on `/monitoring` after sign-in; editors on `/cms`.

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/monitoring/overview` | `monitoring_overview` | staff, `admin` |
| `GET /v1/admin/monitoring/logs?level=&q=&before=&limit=` | `monitoring_logs` | staff, `admin` |
| `GET /health/ready` | `health_ready` | anyone; the overview's readiness card asks it every 30 s ([health-checks.md](health-checks.md)) |

The outbox's three endpoints live under `/v1/admin/monitoring/outbox` and are listed in [outbox.md](outbox.md).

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
- Not built (decided 2026-12-11): history past 30 minutes (needs storage), telling staff when a rule fires (a firing rule is logged and shown on the page; it raises no staff alert and sends no email, though both now exist, [staff-alerts.md](staff-alerts.md)), several API instances (each one reports only itself, and the worker is not sampled).

## Links

- Swagger operations: `monitoring_overview`, `monitoring_logs`
- Code: `apps/api/src/modules/admin/monitoring`, `apps/api/src/infra/logger/recent-logs.ts`, `apps/admin/src/modules/monitoring`
- Log events: `monitoring.rule_firing`, `monitoring.rule_resolved` (warn and info, once per change), `monitoring.sample_failed`

## Code map

<!-- code-map
start: apps/api/src/modules/admin/monitoring/domain/monitoring.service.ts
files:
  !apps/api/src/modules/admin/monitoring/features/outbox/**
  !apps/admin/src/modules/monitoring/features/outbox/**
  apps/api/src/modules/admin/monitoring/**
  apps/api/src/infra/metrics/**
  apps/api/src/infra/process/**
  apps/admin/src/modules/monitoring/**
  apps/api/test/integration/monitoring.int-spec.ts
  apps/admin/e2e/monitoring.spec.ts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/admin/monitoring/domain/monitoring.service.ts`. Server monitoring of this API process (docs/features/server-monitoring.md).

**`apps/admin/src/modules/monitoring/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the monitoring module. Other code imports only from here. |
| `routes.tsx` | The admin's monitoring pages: the server overview at `/monitoring`, the logs at `/monitoring/logs` (server-monitoring.md) and the outbox at `/monitoring/outbox` (outbox.md). Admins only. |

**`apps/admin/src/modules/monitoring/features/`**

| File | What it is for |
| --- | --- |
| `server-overview/api-health.card.tsx` | The API's readiness (database and Redis), from the public health check. |
| `server-overview/chart-card.tsx` | One measure over the live history, with its newest value and a table view of every sample. |
| `server-overview/line-chart.tsx` | One series over time (dataviz skill): a 2px line in the brand blue, hairline gridlines, a dashed limit line that names its value, the newest value at the line's end, and a crosshair with a tooltip on hover and on the arrow keys. |
| `server-overview/rule-badge.tsx` | The badge a stat card shows while the rule watching its value is above its limit. |
| `server-overview/server-overview.page.tsx` | Health and performance of the API server: tiles, live charts, alert rules and slow routes. |
| `server-overview/server-overview.schema.ts` | Pure rules of the overview page: which unit each value has, and what the rules add up to. |
| `server-overview/use-api-health.ts` | Readiness of the API, refreshed every 30 seconds (SETUP.md step 0.6). |
| `server-overview/use-server-overview.ts` | The live overview, polled every 5 s while the tab is visible. |
| `view-logs/use-view-logs.ts` | The recent log lines, a page at a time: the level and the search go to the API, older pages load as the end of the list comes into view. Live (off at first) refreshes the loaded pages every 5 s. |
| `view-logs/view-logs.page.tsx` | The API's recent log lines, newest first: level, search, live updates, older pages on scroll. |
| `view-logs/view-logs.schema.ts` | Pure rules of the logs view. |

**`apps/admin/src/modules/monitoring/shared/`**

| File | What it is for |
| --- | --- |
| `monitoring-format.ts` | Number formats of the monitoring pages. Pure: the locale comes in, Intl does the rest, so Arabic shows its own digits and separators. |
| `monitoring-layout.tsx` | The monitoring pages' title and sections (the sheet's tabs, as links: each section has its address). |
| `monitoring-queries.ts` | The monitoring module's reads with their cache keys, and how often each is asked again. |
| `monitoring.service.ts` | API calls of the monitoring module. Hooks and queries call these, never `api` directly. |

**`apps/api/src/infra/metrics/`**

| File | What it is for |
| --- | --- |
| `daily-counters.ts` | Daily counts the admin shows (admin-views-bounces-and-recovery.md, Admin controls), for facts no table keeps: failed sign-ins, emails sent. Kept 31 days in Redis; a lost count only dims a chart. |

**`apps/api/src/infra/process/`**

| File | What it is for |
| --- | --- |
| `process-name.ts` | Which process this is. Set first thing in `main.ts` and `worker.ts`; scripts and tests keep the default. |

**`apps/api/src/modules/admin/monitoring/`**

| File | What it is for |
| --- | --- |
| `monitoring.module.ts` | Public surface: the service for tests, and the timing middleware. AppModule applies the middleware to every route: applied here, the admin route prefix would limit it to /v1/admin. |

**`apps/api/src/modules/admin/monitoring/domain/`**

| File | What it is for |
| --- | --- |
| `alert-rules.ts` | The monitoring rules and how a sample is judged against one (server-monitoring.md): which number a rule watches, its limit, and whether it is breached. Pure. |
| `host-stats.ts` | Reads the machine the API runs on: memory, load and disk (server-monitoring.md). |
| `latency-histogram.ts` | Upper bounds of the latency buckets, in ms. Percentiles report a bucket's upper bound. |
| `live-series.ts` | A fixed-size list that drops the oldest item when full. Holds the live chart history. |
| `monitoring.dto.ts` | What the monitoring routes answer (server-monitoring.md): the process, the host, the database, requests by route, the alert rules and the samples of the chart. |
| `monitoring.events.ts` | Log event names of the monitoring module (backend-logging skill, rule 7). |
| `monitoring.service.ts` | Server monitoring of this API process (docs/features/server-monitoring.md). |
| `process-stats.ts` | Reads this Node process. The event-loop delay recorder runs between samples and restarts on each. |
| `request-stats.ts` | HTTP request stats of this process. Two views: the last minute (a sliding window, all routes together, for the live rates) and per route since the process started. |
| `sample.ts` | One point of the live history. Every value is measured at the same tick. |

**`apps/api/src/modules/admin/monitoring/features/`**

| File | What it is for |
| --- | --- |
| `get-overview/get-overview.controller.ts` | Staff admins read the server's health and performance now (server-monitoring.md). |
| `list-logs/list-logs.controller.ts` | Staff admins read the API's recent log lines (server-monitoring.md). |
| `record-requests/request-timing.middleware.ts` | Times every API request for the monitoring view. A middleware, not an interceptor, so requests refused by a guard (401, 403) and unknown paths (404) count too. |

**Tests**

- `apps/admin/e2e/monitoring.spec.ts`
- `apps/admin/src/modules/monitoring/features/server-overview/api-health.card.test.tsx`
- `apps/admin/src/modules/monitoring/features/server-overview/server-overview.page.test.tsx`
- `apps/admin/src/modules/monitoring/features/server-overview/server-overview.schema.test.ts`
- `apps/admin/src/modules/monitoring/features/view-logs/view-logs.page.test.tsx`
- `apps/admin/src/modules/monitoring/features/view-logs/view-logs.schema.test.ts`
- `apps/admin/src/modules/monitoring/shared/monitoring-format.test.ts`
- `apps/api/src/modules/admin/monitoring/domain/alert-rules.spec.ts`
- `apps/api/src/modules/admin/monitoring/domain/latency-histogram.spec.ts`
- `apps/api/src/modules/admin/monitoring/domain/request-stats.spec.ts`
- `apps/api/test/integration/monitoring.int-spec.ts`
<!-- /code-map -->
