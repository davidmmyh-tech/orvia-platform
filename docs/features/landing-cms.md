# Landing CMS

**Apps:** api, admin, landing
**Status:** planned

## Purpose

Orvia staff edit the landing page, pricing, contact and legal pages from the admin, in English and Arabic, without a code change. The landing stays a static site: publishing triggers a new build instead of the page reading the API at request time.

## Main flow

```mermaid
sequenceDiagram
    actor Staff
    participant Admin as admin (cms)
    participant API as api (content)
    participant Worker as worker
    participant Pages as Cloudflare Pages
    participant Landing as landing build

    Staff->>Admin: edit entry, save draft
    Admin->>API: save draft
    Staff->>Admin: publish
    Admin->>API: publish entry
    API->>API: new published version, audit content.published
    API->>Worker: job content.deploy-landing
    Worker->>Pages: call deploy hook
    Pages->>Landing: next build
    Landing->>API: get published entries
    API-->>Landing: content JSON
    Landing->>Landing: validate, fail the build on mismatch
    Landing-->>Pages: static files
```

- An entry holds both languages. Its shape is the matching type in `@orvia/content` (`LandingContent`, `Pricing`, `LegalDocument`, `ContactPage`), so the landing pages do not change.
- The schemas move into `@orvia/content` as zod schemas, shared by the API (validates saves) and the landing build (validates what it fetches). The TypeScript types are inferred from them.
- The deploy hook runs as a job, so a slow or failing hook never blocks the publish. Publishes close together collapse into one build (one pending job at a time).
- Without `CMS_API_URL`, the landing build uses the local files in `@orvia/content`. They also seed the database once (`content:seed`).

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| landing | `/`, `/ar` (home, with pricing) | anyone | — |
| landing | `/contact`, `/ar/contact` | anyone | — |
| landing | `/privacy`, `/ar/privacy`; `/terms`, `/ar/terms` | anyone | — |
| admin | editor pages: TBD | signed-in staff | signed out: `/login?redirect=<path>` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| save draft, publish, roll back, retry deploy: TBD | `content_*` | staff |
| read published entries: TBD | `content_*` | anyone (cached, rate limited) |

## Actions

```mermaid
flowchart LR
    editor[admin editor page] -- Save draft --> draft[draft saved]
    editor -- Publish --> published[new version] --> build[landing rebuild]
    history[version history] -- Roll back --> published
    monitor[deploy status] -- Retry deploy --> build
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Save draft | entry editor, staff | TBD | waits | draft saved; `validation_failed` under the field (`hero.headline.ar`), `content.draft_conflict` |
| Publish | entry editor, staff | TBD | waits | new published version, landing rebuild queued; `validation_failed` if `en` or `ar` is empty |
| Roll back | version history, staff | TBD | waits | an older version published again as a new version |
| Retry deploy | deploy status, staff | TBD | waits | the deploy job runs again |

## States

```mermaid
stateDiagram-v2
    [*] --> draft: content.saved
    draft --> draft: content.saved
    draft --> published: content.published
    published --> draft: content.saved
    published --> published: content.rolled_back
```

- Each entry has one working draft and a list of published versions. The latest published version is what the landing shows.
- Rollback publishes a copy of an older version as a new version. History is never rewritten.

## Rules and edge cases

- Entry keys: `landing`, `pricing`, `contact`, `legal.privacy`, `legal.terms`.
- Every save is validated against the entry's schema; failures return `validation_failed` with field paths (`hero.headline.ar`). Both `en` and `ar` must be filled to publish.
- Concurrent edits: a save carries the draft version it started from. If someone saved in between, the API refuses it (`content.draft_conflict`) instead of overwriting.
- Deploy hook failure: the job retries with backoff. After the last retry the admin shows the deploy as failed and can retry it. The published content stays stored.
- Permissions: only staff save, publish and roll back. Reading published content is public, because it is what the public site shows; it is cached and rate limited.
- Flag `landing-cms`, off by default. Off: the admin hides the editors and the API refuses writes; reads keep working, so landing builds never break. Kill switch: pausing the deploy hook from the admin.
- Admin monitoring: last publish per entry, last deploy result, failed deploy jobs with retry.
- Arabic: the editor shows `en` and `ar` side by side; `ar` fields are `dir="rtl"`. Arabic copy still needs native review before launch.

## Prerequisites

- **Staff sign-in (built with this feature).** Email and password; passwords hashed; a session cookie whose session lives in Redis, so it can be revoked. Cloudflare Access still guards the admin pages, but the API is a separate host and checks the session itself. Customers later reuse the same sessions with another role.
- **Deferred by decision (2026-12-10): audit and flags modules.** The first CMS release ships without the `landing-cms` flag, the kill switch and audit events, against the feature checklist. Saves and publishes record `updatedBy` and the time on the entry until the audit module exists; add the flag, kill switch and audit events then.

## Links

- Swagger operations: `content_*`
- Code: `apps/api/src/modules/content/`, `apps/admin/src/modules/cms/`, `packages/content/`
- Audit events: `content.saved`, `content.published`, `content.rolled_back`, `content.deploy_failed`
