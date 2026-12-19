# Super admin

Internal app for Orvistra staff: CMS, feature flags, users and monitoring. Vite + React SPA, served from a container on the VPS behind Cloudflare Access. Designs in `design/` are identity reference only, not final.

Every page except `/login` and `/setup` needs a staff session (docs/features/staff-login.md). On an empty database, opening the admin leads to `/setup`, where you create the first admin; locally no setup token is needed (docs/features/first-time-setup.md). Later admins create the other accounts on `/staff`. Without the admin app: `pnpm --filter @orvistra/api build`, then in `apps/api` run `pnpm staff:create --username <name> --name "<display name>"`.

Shared components (layouts, form fields, date and time pickers, file drop zone) come from `@orvistra/ui/app`; forms, server state and quick actions follow the `frontend` skill.

The e2e tests run against the real API, on their own database (`orvia_e2e`) and Redis db (2), with their own API (:4100) and admin (:5175), so they never touch your dev data or servers. Each run starts from an empty install and creates the admin through first-time setup. Before: `pnpm services:up` and `pnpm --filter @orvistra/api build` (the e2e API runs the build).
