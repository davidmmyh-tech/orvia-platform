# Setup (one time)

Run these steps once. Step 0 scaffolds the apps; steps 1 to 8 prepare tests and logging, before the first test is written. Day-to-day rules and commands are in the skills (`.claude/skills/`). How the system is shaped to grow (layers, stores, telemetry) is in [architecture.md](architecture.md), which wins where the two differ.

**Status (2026-12-10):** done, except what waits on a decision in section 9: the per-worker test database (step 6), and CI's scanning (0.8). CI itself is GitHub Actions (decided 2026-12-19, `deploy/README.md`). The server steps in `deploy/README.md` are done on the server itself.

## 0. Architecture scaffold

### 0.1 Stack

| Part | Choice |
| --- | --- |
| `apps/api` | NestJS, Postgres, Prisma, `/v1` prefix from the start; a worker process from the same code |
| Queue and cache | Two Redis instances (queues and sessions; cache), BullMQ, `@nestjs/cache-manager` |
| Telemetry | OpenTelemetry over OTLP, off unless an endpoint is set |
| `apps/dashboard`, `apps/admin` | Vite, React, TanStack Router, TanStack Query; static SPAs |
| Auth | Session cookie issued by the API; roles `customer` and `staff`; admin on its own subdomain |
| App i18n | `packages/i18n`; English and Arabic, `<html lang/dir>` switched at runtime (no reload) |
| CMS to landing | The landing renders per request (SSR) from CMS content it caches (the contact and legal pages, and pricing); publishing in the admin revalidates that cache, so no deploy is needed (decided 2026-12-11, replacing the first plan of a deploy hook and a static build). The home page's own words are code in `apps/landing/copy/` (decided 2026-12-20) |

Types flow one way: API code → `openapi.json` → `@orvistra/api-client` (step 6c). No shared DTO package.

### 0.2 Modules and features

Every app is split into **modules** (a business area) holding **features** (one use case each, such as "approve task", not a whole screen).

API (`apps/api/src/`):

```
main.ts, app.module.ts
config/                  # env schema and validation
common/                  # ErrorResponse, pagination, filters, guards, interceptors
infra/                   # database, queue, cache, logger, telemetry; outside services under providers/<capability>/ (port, adapters, simulator)
modules/core/<module>/   # business rules more than one group uses, or the worker runs; no controllers
  <module>.module.ts     # exports the module's public services
  <module>.jobs.module.ts # its processors; only the worker imports it
  domain/                # entities, rules, data access
  jobs/
modules/<group>/<module>/ # groups: admin (staff, served under /v1/admin/*), public (no session), customer, storefront (the sites app, /v1/storefront/*)
  <module>.module.ts     # wires the module's features
  domain/                # only what this group alone uses; shared rules are in core
  features/<feature>/
    <feature>.controller.ts
    <feature>.service.ts
    <feature>.dto.ts
    <feature>.spec.ts
```

Imports inside a module are relative; anything outside it is imported from `@/` (= `src/`).

Dashboard and admin (`apps/<app>/src/`):

```
main.tsx, router.tsx     # router.tsx mounts each module's routes
lib/                     # api-client instance, auth, i18n setup
modules/<module>/
  index.ts               # the module's public surface
  routes.tsx
  shared/                # components, hooks and queries used by several features
  features/<feature>/    # <feature>.schema.ts (rules), use-<feature>.ts (logic), <feature>.page.tsx or .dialog.tsx (UI)
```

Components used by two or more apps live in `packages/ui` (`@orvistra/ui/app`), not in an app (`frontend` skill).


- API: `core/` for the business rules, and four groups by who calls: `admin/` (staff, served under `/v1/admin/*`), `public/` (no session), `customer/` and `storefront/` (a store's visitors through `apps/sites`, under `/v1/storefront/*` with the internal key). The modules in each are the folders under `apps/api/src/modules/<group>/`; what each does is in `docs/features/`. Why and the import direction: [architecture.md](architecture.md).
- API groups are isolated: each has its own session cookie, guard and allowed origins (`ADMIN_ORIGINS` for `admin/`), and its own Swagger UI (`/docs/admin`, `/docs`).
- Dashboard and admin: the modules are the folders under `apps/<app>/src/modules/`.

Scaffold each module empty, plus one example feature per app (`approvals/submit-approval` in the API, `approvals/inbox` in the dashboard, `cms/edit-landing` in the admin).

### 0.3 Rules

1. A feature never imports from another feature. Shared code goes in the module's `domain/` (API) or `shared/` (React).
2. A module is used by others only through its public surface: exported services in `<module>.module.ts`, or `index.ts` in React.
3. API: `core` never imports a group, and the groups never import each other. The worker imports `core` only.
4. One feature, one doc in `docs/features/`.
5. Feature flags gate a feature folder, not a whole module.

### 0.4 Packages to add

- `packages/config` (`@orvistra/config`): shared tsconfig presets and ESLint config. It enforces rules 1 to 3 with its own `module-boundaries` rule, so a cross-feature or cross-group import fails lint.
- `packages/i18n` (`@orvistra/i18n`): UI strings for dashboard and admin in `en` and `ar`, plus `dir` helpers. The landing's home page words are in `apps/landing/copy/`; its CMS entries' shapes and seed copy stay in `@orvistra/content`.
- `packages/api-client` and `packages/testing`: see steps 6b and 6c.

### 0.5 Landing CMS

The CMS lives in the admin (`cms` module) and is stored by the API (`content` module). The landing renders per request (SSR) from cached CMS content.

Flow: admin saves and publishes → API stores the content → worker calls the landing's revalidate endpoint → the landing reads the published content again and caches it until the next publish.

1. The worker reads `LANDING_REVALIDATE_URL` and `LANDING_REVALIDATE_SECRET` (env vars, never committed).
2. The landing reads published content from `CMS_API_URL` (`apps/landing/lib/content.ts`). Without it, it uses the local files in `@orvistra/content`, which stay the fallback for local runs and the seed for the database.
3. The landing validates the content against the `@orvistra/content` schemas. When the API is down, visitors keep getting the last cached copy.

The content model and CMS features are planned per feature (`docs/features/`), not here. Preview is not decided (see section 9).

### 0.6 Server monitoring

Covers the API in production. The logger is set up in step 8.

1. **Health checks.** `modules/public/health` with `@nestjs/terminus`: `GET /health` (liveness, no dependencies) and `GET /health/ready` (database and other required services). Both are excluded from request logs (step 8.3).
2. **Uptime.** An external uptime check calls `/health/ready` and the landing root every minute and alerts on failure. The tool is not decided (see section 9).
3. **Errors and traces.** The global exception filter logs every 5xx with its `requestId` and records it on the request's trace. Traces leave as OTLP (decided 2026-12-14, [architecture.md](architecture.md)); which service receives them is not decided (see `later-decisions.md`).
4. **Metrics.** Request count, latency and error rate per route, plus process memory and event-loop lag. Start with the admin `monitoring` module reading from the database and logs. A metrics store is only added if that becomes too slow (see section 9).
5. **Admin view.** The admin `monitoring` module shows API health, recent errors, deploy status of the landing (last publish and hook result) and usage per workspace.
6. **Alerts.** Start with alerts on: `/health/ready` failing, 5xx rate above a threshold, and a failed landing refresh hook. The thresholds and the alert channel are not decided (see section 9).

As built (2026-12-24): items 1, 3 and 4 are in [features/health-checks.md](features/health-checks.md) and [features/server-monitoring.md](features/server-monitoring.md) (the metrics are kept in the API process's memory, not read from the database). Of item 5 the admin has the API's health, its logs and the outbox under `/monitoring`, and the landing's refreshes on `/cms`; usage per workspace is not there. Items 2 and 6 are not set up: a firing rule is logged and shown, and nobody is told.

### 0.7 Queue and cache

Two Redis instances (decided 2026-12-14): one for queues and sessions, which never drops a key, and one for the cache and rate-limit windows, which may drop any key. What goes where: [architecture.md](architecture.md). Locally one Redis in Docker serves both (`CACHE_REDIS_URL` empty, step 0.9); staging and production run two.

1. **Queue.** BullMQ through `@nestjs/bullmq`. Anything slow or retryable runs as a job, not in the request: the team's work, emails, the landing refresh hook, payment webhooks.
2. **Worker process.** Same codebase as the API, separate entry point (`apps/api/src/worker.ts`) and separate process, so jobs never slow down requests and each scales on its own. The API only adds jobs; the worker only runs them.
3. **Job rules.** Every job has a retry limit with backoff, is safe to run twice (idempotent), and carries the `requestId` that created it, for logs. Jobs that fail after the last retry are kept, not dropped.
4. **Where queues live.** Each module declares its own queues and processors in its core folder (`modules/core/<module>/jobs/`). Queue names are `<module>.<job>`, for example `content.refresh-landing`.
5. **Cache.** `@nestjs/cache-manager` on the cache Redis. Cache reads only, always with a TTL, and keys prefixed by module (`<module>:<key>`). The database stays the source of truth: losing the cache must never lose data.
6. **Monitoring.** Queue depth, failed jobs and worker liveness go into `/health/ready` and the admin `monitoring` module (step 0.6). The admin can re-run a failed job. Not built yet (2026-12-24): the worker writes a heartbeat to Redis (`worker:heartbeat`) that nothing reads, `/health/ready` checks Postgres and Redis only, and the admin retries only a failed landing refresh and a stopped outbox row.

### 0.8 Security basics

Set these up with the scaffold, before the first feature.

1. **Headers.** `helmet` in the API. A strict Content Security Policy for the dashboard and admin, set at the static host (not set yet: `deploy/static/nginx.conf` sends `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy` only). HTTPS only, with HSTS.
2. **CORS.** Allow only the dashboard and admin origins of the current environment, from an env var. Never `*` with credentials.
3. **Sessions.** Cookies are `HttpOnly`, `Secure`, `SameSite=Lax`, scoped to the API domain. Sessions are stored server side (Redis) so they can be revoked.
4. **CSRF.** Required because auth uses cookies. Every state-changing request must carry a CSRF token (double-submit cookie, sent as a header by `@orvistra/api-client`). The API rejects requests without it.
5. **Rate limiting.** `@nestjs/throttler` with Redis storage (the cache instance), so limits hold across API instances. A global default per IP, and stricter limits on login, sign-up, password reset and public CMS reads.
6. **Input.** A global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`, so unknown fields are rejected.
7. **Secrets.** Locally: `.env` files, git-ignored, with a committed `.env.example`. Staging and production: root-only env files on the server, never in the repo (step 0.10). The config module (step 0.9) refuses to start if a required secret is missing.
8. **CI scanning.** Dependency audit (`pnpm audit` or Dependabot/Renovate), secret scanning (gitleaks or GitHub secret scanning), and a lockfile check. Block merges on high-severity findings.

### 0.9 Environments and deployment

Three environments: `local`, `staging`, `production`. Staging runs the same build as production; only config differs.

What to set up now:

1. **Config module.** `apps/api/src/config/` validates every env var at startup (with zod or `@nestjs/config` + a schema) and exits with a clear message if one is missing or wrong. Code reads config from this module only, never from `process.env` directly.
2. **`APP_ENV`.** An explicit variable with `local`, `staging` or `production`. Behaviour depends on `APP_ENV` or on flags such as `SWAGGER_ENABLED`, never on `NODE_ENV` (see step 6c).
3. **Env examples.** A committed `.env.example` in every app that has config (`api`, `dashboard`, `admin`, `landing`, `sites`), with placeholder values only. The API's lists every setting its schema reads (`apps/api/src/config/env.ts`), none commented out, and `deploy/env/api.env.example` lists the same for a server.
4. **Local services.** A `compose.yml` at the root with Postgres and Redis (one Redis locally: with `CACHE_REDIS_URL` empty, `REDIS_URL` serves both), and a root script `pnpm services:up`. `pnpm dev` starts them itself, applies migrations, then runs every app and the worker against them.
5. **Migrations.** Only through Prisma migration files, committed. Deploys run `prisma migrate deploy` before the new API starts. Nobody changes a staging or production database by hand.
6. **Staging data.** Fake data from a seed script (`pnpm --filter @orvistra/api db:seed`), built from the `@orvistra/testing` factories. Never copy production data into staging.
7. **Builds.** Every app builds once per commit. The same artifact goes to staging, then to production.

CI is GitHub Actions, and the registry is GitHub's (decided 2026-12-19).

### 0.10 Hosting

Start on one Hostinger VPS (KVM 2) behind Cloudflare, on the custom domain. Move to more servers or managed services when the load needs it; the Docker setup below moves with you.

Domains (`<domain>` is the custom domain, not chosen here):

| Host | Serves | Runs on |
| --- | --- | --- |
| `<domain>` | landing (`/` English, `/ar` Arabic) | VPS (Next server) |
| `app.<domain>` | dashboard | VPS (static files in an nginx container) |
| `admin.<domain>` | admin, behind Cloudflare Access (staff only) | VPS (static files in an nginx container) |
| `api.<domain>` | API | VPS |
| `<slug>.<stores domain>`, `preview.` and `demo.<stores domain>` | every store's pages, previews and the templates' sample stores | VPS (the sites Next server) |
| `staging.<domain>`, `staging-api.<domain>` | the landing and the API, for staging | VPS |

The dashboard and admin are static builds served from nginx containers on the VPS (decided 2026-12-19; it replaced Cloudflare Pages), built by CI like the other images. The landing, the stores and the API run on the VPS as well (step 0.5). Staging has no dashboard or admin of its own yet.

On the VPS, everything runs with Docker Compose (`deploy/compose.prod.yml`):

- `tunnel`: a Cloudflare Tunnel, the only way in; no service has an open port. Its routes (`deploy/tunnel/render.sh`) send `api.<domain>` to the API, `<domain>` to the landing and `*.<stores domain>` to the stores.
- `api` and `worker`: the same image, two commands (step 0.7).
- `landing`: the Next server (`apps/landing/Dockerfile`).
- `sites`: every store's pages, a second Next server (`apps/sites/Dockerfile`).
- `dashboard` and `admin`: each app's static build in an nginx container (`deploy/static/nginx.conf`).
- `postgres`, `redis` and `redis-cache`: private network only, never exposed to the internet.

Server rules:

1. **Cloudflare in front, through a tunnel** (decided 2026-12-19, replacing Caddy). DNS proxied (orange cloud) to the tunnel, which connects out from the VPS: no origin certificate, and the firewall allows SSH from your IP only, with no web port open.
2. **SSH.** Key login only, no root login, no passwords. fail2ban on. Automatic security updates on.
3. **Cloudflare features.** WAF managed rules on, rate limiting rules on login and sign-up (on top of step 0.8), Turnstile on public forms, Cloudflare Access on `admin.<domain>`.
4. **Secrets.** No cloud secrets manager on a VPS. Keep production secrets in env files on the server, readable by root only, outside the repo. Keep an encrypted copy (SOPS with age) in a private place for recovery. This replaces the secrets manager in step 0.8 for now.
5. **Real client IP.** Cloudflare writes the visitor's address last in `X-Forwarded-For`, and the tunnel is the only thing that reaches the apps, so they trust one hop (`TRUST_PROXY=1`): rate limits and logs see the real user, and an entry the visitor sent is never read.
6. **Backups.** Nightly `pg_dump` from a cron container, encrypted, uploaded to Cloudflare R2 (off the server), kept 30 days. Hostinger snapshots weekly on top. Restore one backup into staging every month to prove it works.
7. **Staging.** A second Compose project on the same VPS (`deploy/compose.staging.yml`) with its own database, Redis and secrets, and lower memory limits. Move it to its own server if it competes with production.
8. **Resource limits.** Every container has a memory limit, so one service cannot take down the others. Watch memory first: Postgres, Redis, API, worker and staging share one machine.
9. **Deploy.** CI builds the five images (api, landing, sites, dashboard, admin) on `main`, each only when what its Dockerfile copies changed, and pushes them to a registry under the commit's SHA. A deploy is CI reaching the VPS by SSH through the tunnel and running one command there: pull the images, run migrations (`prisma migrate deploy`), and restart only the services whose image or settings changed (`deploy/README.md`). A rollback is the same with an older commit.

Files to add with the scaffold: `deploy/compose.prod.yml`, `deploy/compose.staging.yml`, `deploy/tunnel/`, `deploy/backup/`, `deploy/README.md` (the server checklist above, as steps).

### 0.11 Cleanup before the first commit

- Done (2026-12-11): the `cn` npm dependency is gone from `packages/ui`; `cn` comes from `src/lib/utils.ts`. Some shadcn `add` runs put it back: remove it again (`frontend` skill).

## 1. Prerequisites

- Node 24 and pnpm 11 (see `.nvmrc` and the root README).
- Docker, for local Postgres and Redis (step 0.9).

## 2. Install test tools

Run from the repo root. Install the latest versions; do not pin them here.

API (Jest, Nest testing, HTTP):

```bash
pnpm --filter @orvistra/api add -D jest ts-jest @types/jest @nestjs/testing supertest @types/supertest
```

Dashboard and admin (Vitest, Testing Library, Playwright):

```bash
pnpm --filter @orvistra/dashboard add -D vitest jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom @playwright/test
pnpm --filter @orvistra/admin add -D vitest jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom @playwright/test
```

Playwright browsers (once per machine):

```bash
pnpm --filter @orvistra/dashboard exec playwright install --with-deps chromium
```

## 3. Configure each runner

**API (`apps/api/jest.config.js`, plain JS so Jest needs no TypeScript loader).** Use Jest `projects`, one per test type, each with a name the scripts can select:

- `unit`: `src/**/*.spec.ts`
- `integration`: `test/integration/**/*.int-spec.ts`
- `e2e`: `test/e2e/**/*.e2e-spec.ts`

Add a setup file to every project that sets `process.env.LOG_LEVEL ??= 'silent'`. Do this in code, not in the script, so it works on Windows.

**Dashboard and admin (`vitest.config.ts`).** Use `environment: 'jsdom'` and a setup file that imports `@testing-library/jest-dom/vitest`.

**Dashboard and admin (`playwright.config.ts`).** Set:

- `testDir: './e2e'`
- `retries: process.env.CI ? 2 : 0`
- `trace: 'retain-on-failure'`
- `webServer` that starts the app the test needs.

## 4. Add scripts

In `apps/api/package.json`, the same four scripts (`test`, `test:watch`, `test:int`, `test:e2e`), each running `jest --selectProjects <project>`. NestJS 12 is ESM only, so the scripts start Jest through `node --experimental-vm-modules node_modules/jest/bin/jest.js`.

In `apps/dashboard/package.json` and `apps/admin/package.json`:

```json
"test": "vitest run",
"test:watch": "vitest",
"test:e2e": "playwright test"
```

In the root `package.json`:

```json
"test": "turbo run test",
"test:int": "turbo run test:int",
"test:e2e": "turbo run test:e2e"
```

In `turbo.json`, add the tasks. Integration and e2e tasks must not be cached, because they depend on external state:

```json
"test": {},
"test:int": { "cache": false },
"test:e2e": { "cache": false }
```

Check the `--selectProjects` flag against the installed Jest version when you first run the scripts.

## 5. Environment files

- `apps/api/.env.test.example` (committed) lists the test variables, with placeholder values only.
- `apps/api/.env.test` is the real local copy. It is git-ignored by the root `.gitignore` (`.env.*`).

## 6. Test database (partly set up)

For now, the local Postgres (`compose.yml`) also holds an `orvia_test` database, which the API integration tests use; they run four files at a time, each Jest worker on its own copy (`orvia_test_2`… and its own Redis db, made by the tests' setup: `apps/api/test/worker-stores.ts`). The admin, dashboard and sites e2e tests each have their own stores (`orvia_e2e` and Redis db 2; `orvia_dashboard_e2e` and Redis db 3; `orvia_sites_e2e` and Redis db 15; emptied at the start of each run) and their own servers, so they never touch dev data or each other. Still pending: Docker or testcontainers for isolated test databases (see section 9). When that is decided, add:

- the database service to a `docker-compose.test.yml` (or a testcontainers helper);
- a `pnpm --filter @orvistra/api test:db` command that starts it;
- the test database URL in `.env.test.example`;
- one database or schema per Jest worker (use `JEST_WORKER_ID` in the name), created and migrated in a global setup file.

## 6b. Shared test package

Create `packages/testing` named `@orvistra/testing` (private, workspace package). It holds factories, fakes for third-party adapters, and test-app builders. Add it as a dev dependency of each app: `pnpm --filter @orvistra/api add -D @orvistra/testing@workspace:*` (same for dashboard and admin).

## 6c. API contract (spec and client from the API code)

1. In `apps/api`, install `@nestjs/swagger` and document controllers and DTOs with it.
2. Add a script in `apps/api` that boots the app without listening and writes the spec to `apps/api/openapi.json` (`SwaggerModule.createDocument`). Commit the file.
3. Create `packages/api-client` named `@orvistra/api-client`. Install `openapi-typescript` as a dev dependency, and generate `src/schema.ts` from `../../apps/api/openapi.json`.
4. Add a root script `api:generate` that runs step 2, then step 3.
5. Add `@orvistra/api-client@workspace:*` to dashboard and admin. Do not add it to `apps/api`.
6. In CI, run `pnpm api:generate` and fail if `git diff --exit-code` shows changes. This stops stale types from shipping.
7. Serve Swagger UI at `/docs/admin` (staff routes) and `/docs` (the rest) (`SwaggerModule.setup`) in staging and locally only. Gate it on an explicit flag, `SWAGGER_ENABLED=true`, set in staging and in local `.env` files (and in `apps/api/.env.example`), never in production. Do not gate it on `NODE_ENV`, because staging may run with `NODE_ENV=production`.
8. Define the shared schemas once in `apps/api/src/common/`: the success envelope (every 2xx body is `{ data }`; 204 has no body), `ErrorResponse` (`statusCode`, `errorCode`, `message`, `requestId`, and `details` for `validation_failed` field errors and the down services of a failed readiness check) and the pagination shape (once its style is decided, section 9). An interceptor wraps every success in `{ data }`, the global exception filter returns `ErrorResponse`, and a contract test fails if any documented response breaks either shape (`api-documentation` skill). An unreachable Postgres or Redis returns 503 `service_unavailable`, not 500.

## 7. Check the setup

Until the first test file exists, `--passWithNoTests` lets the API scripts pass. Then:

1. `pnpm test`
2. `pnpm --filter @orvistra/dashboard test:e2e`

Write one smoke test for each runner to confirm the wiring before real tests are added.

## 8. Logging (apps/api)

The logging rules are in the backend-logging skill (`.claude/skills/backend-logging/SKILL.md`). This section is the one-time logger setup.

### 8.1 Packages

```bash
pnpm --filter @orvistra/api add nestjs-pino pino pino-http
pnpm --filter @orvistra/api add -D pino-pretty
```

Peer ranges checked on 2026-12-10: `nestjs-pino` 5.3.2 needs `pino` ^10, `pino-http` ^11, and `@nestjs/core` ^11 or ^12. Check them again when installing.

`pino-pretty` is for local output only. Production logs must stay one JSON object per line.

### 8.2 Environment variables

Add these to `apps/api/.env.example`, never to a real `.env`:

| Variable | Values | Default |
| --- | --- | --- |
| `LOG_LEVEL` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` | `info` in production, `debug` locally |
| `NODE_ENV` | `development`, `production`, `test` | |

### 8.3 Module config (`apps/api/src/app.module.ts`)

Check the types when you install.

```ts
import { randomUUID } from 'node:crypto';
import { LoggerModule } from 'nestjs-pino';

const isProd = process.env.NODE_ENV === 'production';

LoggerModule.forRoot({
  pinoHttp: {
    level: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
    genReqId: (req, res) => {
      const id = req.headers['x-request-id'] ?? randomUUID();
      res.setHeader('x-request-id', String(id));
      return String(id);
    },
    // Exact paths only. "*.field" matches one level deep, so keep secrets out of logged objects in the first place.
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.password',
        '*.token',
        '*.accessToken',
        '*.refreshToken',
        '*.apiKey',
        '*.cardNumber',
        '*.cvv',
      ],
      censor: '[REDACTED]',
    },
    serializers: {
      // Log the path only. Query strings can carry tokens and emails.
      req: (req) => ({ id: req.id, method: req.method, path: req.url?.split('?')[0] }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    autoLogging: { ignore: (req) => req.url === '/health' },
    transport: isProd ? undefined : { target: 'pino-pretty', options: { singleLine: true } },
  },
});
```

### 8.4 Bootstrap (`apps/api/src/main.ts`)

Buffer startup logs, and send Nest's own logs through pino:

```ts
import { Logger } from 'nestjs-pino';

const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
```

### 8.5 Service logger

```ts
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

@Injectable()
export class ApprovalsService {
  constructor(@InjectPinoLogger(ApprovalsService.name) private readonly logger: PinoLogger) {}

  async submit(input: SubmitApprovalInput) {
    // ...
    this.logger.info({ event: 'approval.submitted', approvalId, teamId, agent: 'designer' }, 'Approval submitted');
  }
}
```

### 8.6 Checks

- The test setup in step 3 sets `LOG_LEVEL=silent`.
- The redaction test described in the testing skill must pass before the auth and payment modules are merged.

## 9. Pending decisions

Not decided. Ask before setting up any of these, because each one changes the setup above. Decided since and no longer here: feature flags are a database table switched from the admin ([features/feature-flags-and-audit.md](features/feature-flags-and-audit.md)), and lists are paged by cursor (`apps/api/src/common/responses/cursor-page.ts`).

- **Custom domain** (step 0.10): the domain name itself.
- **When to leave the single VPS** (step 0.10): for example, a separate server for staging or managed Postgres once there are paying customers.
- **CMS preview** (step 0.5): a preview build of the landing that reads drafts, or a preview inside the admin.
- **Uptime tool and alert channel** (step 0.6): which tool, which channel (email, Slack), and the 5xx threshold.
- **Integration database** (step 6): Postgres in Docker or testcontainers, or a shared test server.
- **CI:** whether a failed check blocks a merge, and its scanning (step 0.8: no dependency audit, secret scanning or lockfile check runs yet). Shard Playwright (`--shard=1/4`) and use Turborepo remote caching once the suite is slow.
- **Postman contract tests in CI:** whether a collection built from `apps/api/openapi.json` runs on each PR (see the `postman:ci-integration` skill).
- **Spec linting and breaking-change checks in CI:** a linter (Spectral, or Postman's lint) and an OpenAPI diff against `main`.
- **Admin monitoring data:** read counts from the database, or add a metrics store. Database queries are enough to start.
- **API mocking tool for dashboard and admin tests:** MSW is the usual choice. Not chosen yet.
- **Coverage thresholds:** none set. Review the must-have areas in the testing skill first.
- **Log shipping and retention** (step 8): where logs go, and how long they are kept.
- **IP addresses in security logs:** whether they are kept, and for how long.
