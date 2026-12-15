# orvia-marketing

Orvia: hire your marketing team in minutes.

## Decisions

- Landing is a Next server (SSR) in a container on the VPS, decided 2026-12-11. Pages render per request from CMS content Next caches until a publish revalidates it; a copy change needs no deploy.
- English is the default at the root; Arabic under `/ar`. No `/en` or `[locale]` segment.
- Landing: switching language is a full reload (separate root layouts, correct `<html lang/dir>`). Accepted on purpose. The dashboard switches in place.
- The super admin is English only, decided 2026-12-12: no catalogs, no language switch, text written in place. Its CMS still edits the landing's English and Arabic content.
- Tailwind + shadcn/ui in every UI; shadcn components live in `packages/ui`. When shadcn has a component for what is needed, install it (with the library it brings) rather than hand-building one; no need to ask (decided 2026-12-13). A component two or more apps use lives there too (`@orvia/ui/app`). No browser-native date, time or file inputs (lint-enforced); files take drag and drop. Details: `frontend` skill.
- Dashboard and super admin: React.js. Backend: NestJS. The CMS lives in the super admin and feeds `@orvia/content`.
- Lists of items in a form are summary rows, edited one item at a time; long forms open one section at a time from a locked summary. Never all inputs spread at once. Details: `frontend` skill.
- Outside services (email, payments, AI models) go through a port in `apps/api/src/infra/providers/<capability>/`; modules inject the port, only adapters touch the vendor (lint-enforced), and every adapter, the simulator included, passes the capability's contract tests. Email is Resend, AI text is Runware (decided 2026-12-14; Ollama removed); local and tests use the simulators. Every simulator is behind two switches, both on: `SIMULATIONS_ENABLED=true` for all of them (off by default, refused in production) and its capability's own `<CAPABILITY>_PROVIDER_SIMULATION_ENABLED=true` (decided 2026-12-14), checked by the env schema and again when it is built.
- API structure, decided 2026-12-14 (`docs/architecture.md`): business rules that more than one caller group uses, or that the worker runs, live in `modules/core/<module>` (domain, jobs, retention rules; no controllers); `modules/admin`, `modules/customer` and `modules/public` hold only the features their caller reaches. `core` never imports a group, the groups never import each other, and the worker imports `core` only (lint-enforced). Imports are relative inside a module and `@/` (= `apps/api/src`) outside it.
- A process holds no state of its own, decided 2026-12-14: what must outlive a request lives in Postgres or Redis, so the API can run as several copies. Two Redis instances: `REDIS_URL` (queues, sessions, limits, counters; never evicts) and `CACHE_REDIS_URL` (cache and request rate-limit windows; may lose any key). A new key goes in the cache instance only if losing it is harmless.
- Telemetry is OpenTelemetry over OTLP, decided 2026-12-14: off unless `TELEMETRY_OTLP_ENDPOINT` is set, started before any other import in `main.ts` and `worker.ts`, and the one outside service not behind a provider port (it cannot be injected). No bodies, query strings or personal data in span attributes.
- Frontend data and forms: TanStack Query for server state; Zustand if client state ever needs a store (decided 2026-12-12, not added yet); React Hook Form + Zod for forms, through `useAppForm` (API errors under their fields; drafts are opt-in with `draftKey`, never on forms with passwords or tokens). Each feature splits rules (`*.schema.ts`, pure), logic (`use-*.ts` hook: form, query, mutation) and UI (`*.page.tsx` / `*.dialog.tsx`, rendering only).

## Rules

- Voice: calm, clear, in control. Say "your team" and "you approve"; never "AI-generated".
- Never invent brand values; the sources are `design/Identity.dc.html` and the component states in `design/Components.dc.html` and the table variants in `design/Tables.dc.html`, through `packages/brand/src/tokens.css` (`design` skill). Ask if one is missing.
- Every public page exists in English and Arabic. Use logical classes (`ms-`, `pe-`, `text-start`).
- No real customer names, prices or claims without a source.
- Never name a vendor outside `apps/api/src/infra/providers/` (lint-enforced). Config keys are named by capability with a `_PROVIDER` prefix (`AI_PROVIDER_API_KEY`, `EMAIL_PROVIDER_API_KEY`, never `RUNWARE_…` or `RESEND_…`); the vendor is only the value of a `*_PROVIDER` setting. A new vendor goes in `VENDOR_NAMES` in `packages/config/eslint/nest.js`.
- `apps/api/.env.example` and `deploy/env/api.env.example` list every setting the API reads, none commented out; an empty value means unset.
- Tests never reach a real provider: `apps/api/test/setup-env.ts` forces every provider to its simulator, empties the keys and the telemetry endpoint and blocks `fetch` to any host but this machine; the e2e configs pin the same. A new provider or key is added there too.
- One source of truth, decided 2026-12-15. A rule, a number or a default lives in one place and everything else reads it from there: an account's limits are computed only in `Entitlements.plan`, a default is one named constant, a text is one catalog entry. The API decides and the apps show what it answers; an app never works a business rule out again from raw data. The one copy allowed is a form's bounds, repeated in its `*.schema.ts` so the person sees the error before sending: it says which API rule it mirrors, and the API still checks. Before adding a check, a constant or a calculation, look for the one that exists and extend it.
- One responsibility, decided 2026-12-15. A file has one job and one reason to change. In the API a controller reads the request, says who may call and calls a service: no database access (lint-enforced) and no business rule in it. Services are the injectable classes in a module's `domain/` (or a feature's `*.service.ts` when only that feature uses it); pure rules sit in `*-rules.ts` with no database and no clock of their own. In the apps the split is `*.schema.ts` (rules), `use-*.ts` (data and logic), `*.page.tsx` / `*.dialog.tsx` (markup), `*.service.ts` (API calls). When a second job appears in a file, split it then; do not split what has one job to make it look layered.
- The frontend owns all display text, decided 2026-12-15. The API always answers with a key (`errorCode`, a status enum, a count) and, on an error, a constant English `message` for developers and logs; never a translated text or a sentence meant for a person. The app turns the key into text (dashboard: the module's `messages.ts` in English and Arabic; admin: written in place; API errors: `@orvia/i18n`). An API message is never shown, and a new key or enum value gets its text in the same change.
- Every server state is shown, decided 2026-12-15. Whatever reads or changes server data shows each state it can be in: loading, failed (what happened, and a way to try again), not found, empty (and what to do next), refused (no access, limit reached), and for an action: running, done, failed. Never a blank area, an endless loader or a silent failure. Details: `frontend` skill.
- Commit only when asked.

## Status

- Still building: there is no live server, no deployed env file and no real data yet (noted 2026-12-14). Renames and breaking changes to config, schema or API need no migration plan for a server and no deploy warning.
- Dashboard designs are identity reference only, not final.
- Placeholders needing real input before launch: pricing, legal `[bracketed]` facts, Arabic copy (needs native review).
- The shadcn CLI writes a wrong `cn` import, adds a `cn` npm package and uses `@/` imports; fix them after every `add` (`frontend` skill).
- The `prisma` CLI's npm `latest` tag is a v8 release candidate. Stay on Prisma 7 (`^7`) until v8 is stable.
- NestJS 12 is ESM only. API Jest runs with `--experimental-vm-modules` (in the scripts); do not drop it.
- In PowerShell 5.1, `Set-Content -Encoding utf8` writes a BOM, which breaks shell scripts and JSON. Use the file tools.
