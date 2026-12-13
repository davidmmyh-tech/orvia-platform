# Health checks

**Apps:** api, landing
**Status:** live; the external uptime tool and its alert channel are not chosen yet (`docs/SETUP.md` section 9)

## Purpose

Machines, not people, ask whether a server is up: Docker restarts a container that stops answering, and an uptime check alerts staff when the API cannot serve traffic. Liveness and readiness are separate on purpose, so a database outage makes the API "not ready" without Docker restarting it in a loop.

## Main flow

```mermaid
sequenceDiagram
    participant D as Docker healthcheck
    participant U as Uptime check (tool TBD)
    participant A as api
    participant L as landing
    participant P as Postgres
    participant R as Redis
    D->>A: GET /health
    A-->>D: 200, no dependency checked
    D->>L: GET /api/health
    L-->>D: 200, no CMS read
    U->>A: GET /health/ready
    A->>P: SELECT 1 (1.5 s timeout)
    A->>R: PING (1 s timeout)
    alt both answer
        A-->>U: 200
    else one is down or slow
        A-->>U: 503 service_unavailable, details name each service down
    end
```

## Routes

**Pages**

None.

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /health` | `health_live` | anyone, no session |
| `GET /health/ready` | `health_ready` | anyone, no session |
| `GET /api/health` (landing) | — | anyone; used by the landing container's healthcheck |

## Actions

No person acts here. The callers are the healthchecks in `deploy/compose.prod.yml` (liveness only) and, once chosen, the external uptime check (`/health/ready` and the landing root).

## Rules and edge cases

- **Outside `/v1`.** The health paths are not versioned, so probes never change with the API version (`apps/api/src/bootstrap/configure-app.ts`).
- **Liveness checks nothing.** `GET /health` answers as long as the process runs. A dependency check there would let a database outage restart the API forever.
- **Readiness checks what every request needs:** Postgres and Redis. A service counts as down when it errors or misses its timeout. The 503 uses the usual `ErrorResponse`, with `{ field: "<service>", rule: "down" }` per service down.
- **The landing's health reads no CMS content**, so the container is healthy before the first seed and while the API is down (visitors then get the last cached copy).
- **Kept out of the numbers.** Health requests are skipped by the request log and by the request timing that feeds [server monitoring](server-monitoring.md), since probes poll them every few seconds. They are also exempt from rate limits.

## Links

- Code: `apps/api/src/modules/public/health`, `apps/landing/app/api/health`
- Setup and the pending uptime decision: `docs/SETUP.md` step 0.6 and section 9
- Server monitoring: [server-monitoring.md](server-monitoring.md)
