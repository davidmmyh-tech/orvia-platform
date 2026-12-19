# Dashboard

Customer app: team home, approval inbox, billing, settings. Vite + React SPA, served from a container on the VPS (deploy/README.md). Designs in `design/` are identity reference only, not final.

The app shell, language switch, form fields and pickers come from `@orvistra/ui/app`, shared with the admin; pages follow the `frontend` skill.

The e2e tests run against the real API and worker, on their own database (`orvia_dashboard_e2e`) and Redis db (3), with their own API (:4110) and dashboard (:5176), so they never touch your dev data or the admin's e2e run. Each run starts from an empty install with sign-up open. Before: `pnpm services:up` and `pnpm --filter @orvistra/api build` (the e2e API and worker run the build).
