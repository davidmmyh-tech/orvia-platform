# Orvistra marketing

Landing page, user dashboard, super admin (with the CMS) and the NestJS API, in one pnpm workspace. Architecture: [docs/architecture.md](docs/architecture.md). One-time setup: [docs/SETUP.md](docs/SETUP.md). Server and deploys: [deploy/README.md](deploy/README.md).

## Run locally

Needs Node 24, pnpm 11 and Docker.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm dev                             # everything; or pnpm dev:landing
```

| App | URL |
| --- | --- |
| landing | http://localhost:3000 |
| api | http://localhost:4000 (Swagger: /docs/admin for staff routes, /docs for the rest) |
| dashboard | http://localhost:5173 |
| admin | http://localhost:5174 |

On an empty database, the admin opens on `/setup`: create your admin account there (no token needed locally).

`pnpm dev` first starts Postgres and Redis in Docker (Docker Desktop must be running), builds `@orvistra/content`, applies new migrations and generates the Prisma client (`pnpm dev:prepare`). Then it runs every app and the API worker, which sends emails, runs scheduled jobs and refreshes the landing after a publish or a price change.

For the landing to show what the admin publishes, set in `apps/landing/.env.local`: `CMS_API_URL=http://localhost:4000` and `LANDING_REVALIDATE_SECRET`, the same value as in `apps/api/.env` with `LANDING_REVALIDATE_URL=http://localhost:3000/api/revalidate`. Without them, the landing shows the copy and placeholder packages in `@orvistra/content`.

After an API change, run `pnpm api:generate` to refresh `openapi.json` and `@orvistra/api-client`.

The landing runs as a Next server (`pnpm --filter @orvistra/landing start` after a build). Set `CMS_API_URL` to read the CMS; without it, it uses the local copy in `@orvistra/content`.
