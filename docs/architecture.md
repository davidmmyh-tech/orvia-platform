# Architecture

How the system is shaped so it can grow, and the rules that keep it that way. Decided 2026-12-14. One-time setup steps are in [SETUP.md](SETUP.md); the server is in [deploy/README.md](../deploy/README.md); what is left for later is in [later-decisions.md](later-decisions.md).

## Processes and where state lives

```mermaid
flowchart LR
  visitor((Visitor)) --> cf[Cloudflare]
  cf --> tunnel[tunnel, the server's one way in]
  tunnel --> landing[landing]
  tunnel --> sites[sites, every store's pages]
  tunnel --> static[dashboard and admin, static files]
  tunnel --> api[api, any number of copies]
  landing --> api
  sites --> api
  api --> pg[(Postgres)]
  api --> rq[(Redis: queues and sessions)]
  api --> rc[(Redis: cache)]
  worker[worker] --> pg
  worker --> rq
  worker --> rc
  api -. traces .-> otlp[trace collector]
  worker -. traces .-> otlp
```

The rule behind every choice below: **a process holds no state of its own.** Anything that must outlive a request or be seen by another copy lives in Postgres or Redis. That is what lets the API run as several copies and the worker be split, without a code change.

Two things are kept in a process on purpose, and neither is business state: server monitoring's samples and recent log lines (each API copy reports only itself, [features/server-monitoring.md](features/server-monitoring.md)) and each process's 5-second copy of the feature flags ([features/feature-flags-and-audit.md](features/feature-flags-and-audit.md)). The landing and the sites app each keep their own page cache, so each runs as one copy for now ([later-decisions.md](later-decisions.md)).

| State | Lives in | If it is lost |
| --- | --- | --- |
| Business data | Postgres | Restore from backup |
| Customers' files, and the public copies of a public store's pictures | The server's own disk, behind the storage port (one volume the API and the worker share; the sites app reads its `public/` folder only) | Gone: files are not backed up yet ([later-decisions.md](later-decisions.md)); the public copies are made again from the private files |
| Jobs, sessions, sign-in limits, quotas, counters, the live connection's tickets and its messages between copies | Redis: queues and sessions | People are signed out, queued work is gone |
| Cached reads, request rate-limit windows | Redis: cache | Nothing: reads go to the database, windows start again |

## API layers

Three layers under `apps/api/src/`. A layer imports only from the layers above it in this table; the first row is the foundation, and its three folders may use each other.

| Layer | Holds | Knows about HTTP |
| --- | --- | --- |
| `config/`, `common/`, `infra/` | Env schema; error and response shapes, security helpers; database, Redis, queue, cache, logger, telemetry, outside services (ports and adapters) | Shapes and guards only |
| `modules/core/` | Business rules and data access, jobs, retention rules | No controllers |
| `modules/admin/`, `modules/customer/`, `modules/public/`, `modules/storefront/` | Controllers and feature services, one group per kind of caller | Yes |

The live connection's socket gateway is the one way in that is not a controller: it lives in `modules/core/realtime` and lets a socket in only with a ticket a group's controller issued ([features/realtime.md](features/realtime.md)).

### Core and the caller groups

A business area is split in two when more than one group uses it, or when the worker runs it:

- `modules/core/<module>/` holds its `domain/`, its `jobs/` and its retention rules. No controllers.
- `modules/<group>/<module>/` holds the `features/` that one kind of caller reaches: staff (`admin`), the dashboard (`customer`), anyone (`public`), or a store's visitors through the sites app (`storefront`).

`storefront` is not `public`: its routes live under `/v1/storefront`, are reached only by `apps/sites` with the internal key on the internal network, and are refused on the public API host. Each group has its guard, chosen by path (`common/security/route-groups.ts`): staff sessions for `/v1/admin`, the key and a store for `/v1/storefront`, a customer session for the rest. Together they deny by default ([features/sites/request-path.md](features/sites/request-path.md)).

An area that only one group uses, and that has no jobs, stays whole in that group with its own `domain/`.

Rules (lint-enforced):

1. `core` never imports from `admin`, `customer`, `public` or `storefront`.
2. `admin`, `customer`, `public` and `storefront` never import from each other. What two of them need moves to `core`.
3. A module is reached from outside only through `<module>.module.ts` or `<module>.jobs.module.ts`.
4. A feature never imports from another feature.
5. The worker's modules are `core` only, so it runs no controllers and no guards. (The retention registry in `bootstrap/` still reads every module's rule list, the admin-only ones included.)

Why: the business rules have one home whoever calls them, the dependency graph has one direction, and a group (or the worker) can later become its own deployable without untangling anything.

### Imports

Inside a module, imports are relative. Anything outside the module is imported from `@/`, which is `apps/api/src/`. No import climbs out of its module with `../`.

## Postgres

- Each process opens one pool with a set size (`DATABASE_POOL_MAX`). The sum over every API copy and worker must stay under Postgres's `max_connections`, with room left for migrations, backups and a person with `psql`. Raise the number of copies and this is the first number to check.
- Every statement has a time limit (`DATABASE_STATEMENT_TIMEOUT_MS`), so one bad query fails instead of holding a connection. The worker's limit is longer than the API's: retention and exports run there.
- A request that cannot get a connection in 10 seconds fails with 503 instead of waiting. A statement that hits its time limit is a 500: it is a slow query to fix, not an outage.
- Each process names itself to Postgres (`orvistra-api`, `orvistra-worker`), so `pg_stat_activity` shows who holds what.

## Redis

Two instances, because the two kinds of data need opposite rules.

| | Queues and sessions (`REDIS_URL`) | Cache (`CACHE_REDIS_URL`) |
| --- | --- | --- |
| Holds | BullMQ jobs, sessions, sign-in limits, email quotas, daily counters, stores' visit counts, the live connection's tickets and adapter ([realtime.md](features/realtime.md)), retention's locks, the worker heartbeat | `cache-manager` entries, request rate-limit windows |
| When full | Refuses writes (`noeviction`): a job is never dropped silently | Drops the least recently used key (`allkeys-lru`) |
| On disk | Yes (append-only file) | No |
| When down | The API is not ready (503) | Reads go to the database; rate limiting lets requests through and logs it |

A key goes in the cache instance only if losing it at any moment is harmless. Everything else goes in the first.

A job a saved change must not lose goes through the outbox ([outbox.md](features/outbox.md)): a row written in the change's own transaction and sent at least once, so whatever receives it accepts a repeat. Queuing it straight after the commit loses it to a crash between the two.

## Telemetry

Traces and errors leave the process as OpenTelemetry (OTLP), a vendor-neutral protocol. Which service receives them is a deploy setting, never code.

- Off unless `TELEMETRY_OTLP_ENDPOINT` is set. Local runs and tests send nothing.
- Traced without any code in the modules: incoming requests (named after their route), Postgres queries, Redis commands and outgoing `fetch` calls (the outside services). Adding a job and running it are spans of the same trace, so a request can be followed into the worker.
- Every 5xx is recorded on its span with the stack. Logs carry `traceId` beside `requestId`, so a log line leads to its trace and back.
- `TELEMETRY_SAMPLE_RATIO` sets the share of new traces recorded. A trace is recorded whole or not at all, so an error in an unsampled request is in the logs only. The queue's own upkeep is never traced.
- Traces follow the logging rules (`backend-logging` skill): no request or response bodies and no personal data in span attributes. Query strings are cut from every address before a span leaves, SQL is recorded with placeholders and never values, and a Redis span holds only the command's name.
- Spans are sent every few seconds and flushed on shutdown.

Telemetry is the one outside service that is not behind a port in `infra/providers/`: it must start before any other code loads, so it cannot be injected. It lives in `infra/telemetry/`, and no vendor is named there either.

## What comes next

Not started. Each is recorded in [later-decisions.md](later-decisions.md) with what triggers it.

1. Point-in-time database backups, and a scheduled restore test.
2. Two API copies behind the tunnel, which also makes a deploy cause no downtime.
3. AI replies that survive a restart (drain on shutdown first).
4. A worker per kind of queue, so slow jobs never delay emails or billing.
5. Landing pages cached at Cloudflare and purged on publish.
6. Postgres and staging off the app server.
7. Keyset pagination and monthly partitions for the tables that only grow.
8. A read replica for admin lists and reports.
9. Object storage with direct uploads. Files are on the server's own disk behind the storage port (the owner's choice, 2026-12-19); it waits until one server's disk or traffic is no longer enough.
