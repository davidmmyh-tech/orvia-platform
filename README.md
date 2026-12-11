# Orvia marketing

Landing page, user dashboard, super admin (with the CMS) and the NestJS API, in one pnpm workspace. Architecture and one-time setup: [SETUP.md](SETUP.md). Server and deploys: [deploy/README.md](deploy/README.md).

## Run locally

Needs Node 24, pnpm 11 and Docker.

```bash
pnpm install
pnpm services:up                     # Postgres and Redis in Docker
cp apps/api/.env.example apps/api/.env
pnpm dev                             # every app; or pnpm dev:landing
```

| App | URL |
| --- | --- |
| landing | http://localhost:3000 |
| api | http://localhost:4000 (Swagger: /docs/admin for staff routes, /docs for the rest) |
| dashboard | http://localhost:5173 |
| admin | http://localhost:5174 |

On an empty database, the admin opens on `/setup`: create your admin account there (no token needed locally).

The API worker runs separately: `pnpm --filter @orvia/api dev:worker`.

After an API change, run `pnpm api:generate` to refresh `openapi.json` and `@orvia/api-client`.

The landing runs as a Next server (`pnpm --filter @orvia/landing start` after a build). Set `CMS_API_URL` to read the CMS; without it, it uses the local copy in `@orvia/content`.
