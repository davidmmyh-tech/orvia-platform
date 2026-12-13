# Landing CMS

**Apps:** api, admin, landing
**Status:** built (2026-12-11), with audit events; without flag and kill switch (see Prerequisites)

## Purpose

Orvia staff edit the landing page, contact and legal pages from the admin, in English and Arabic, without a code change or a deploy. The landing is a Next server: it renders pages per request from CMS content it caches, and a publish tells it to read the content again.

## Main flow

```mermaid
sequenceDiagram
    actor Staff
    participant Admin as admin (cms)
    participant API as api (content)
    participant Worker as worker
    participant Landing as landing (Next server)
    actor Visitor

    Staff->>Admin: edit entry, save draft
    Admin->>API: save draft (baseVersion)
    Staff->>Admin: publish
    Admin->>API: publish entry (draftVersion)
    API->>API: new published version, clear the published cache
    API->>Worker: job content.deploy-landing (or join the one still queued)
    Worker->>Landing: POST /api/revalidate (shared secret)
    Landing->>Landing: mark the cached content stale
    Landing->>API: get published content
    API-->>Landing: content JSON (validated against the schemas)
    Landing-->>Worker: 204 (502 when the API could not be read: retried)
    Visitor->>Landing: open a page
    Landing-->>Visitor: page from the cached content
```

- An entry holds both languages. Its shape is a zod schema in `@orvia/content` (`contentSchemas`); the TypeScript types (`LandingContent`, `ContactPage`, `LegalDocument`) are inferred from it. The API validates saves with it, the landing validates what it reads, and the admin builds its editor form from it. A field added to a schema later gets a `.default(...)`, so content saved before it still validates (the header's `signIn` label is one).
- The API runs `@orvia/content` from its `dist/` (the API build builds it first); the landing and admin compile its source.
- The landing caches the content until a publish, with no time limit (decided 2026-12-11). All pages share one cached read, so one refresh updates every page. Until the refresh completes, and whenever the API is down, visitors get the last cached copy. A new landing container starts with an empty cache and reads on the first visit.
- The refresh runs as a job, so a slow or down landing never blocks the publish. Publishes close together collapse into one refresh: while one is still `queued`, a new publish joins it. In code and in the API these are still named deploys (`LandingDeploy`, `content_listDeploys`).
- Without `CMS_API_URL`, the landing uses the local files in `@orvia/content`. They also seed the database once (`pnpm --filter @orvia/api content:seed`).

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| landing | `/`, `/ar` (home, with pricing) | anyone | — |
| landing | `/contact`, `/ar/contact` | anyone | — |
| landing | `/privacy`, `/ar/privacy`; `/terms`, `/ar/terms` | anyone | — |
| admin | `/cms` (entries and landing refreshes) | signed-in staff | signed out: `/login?redirect=<path>` |
| admin | `/cms/$entryKey` (editor and version history) | signed-in staff | signed out: `/login?redirect=<path>`; unknown key: not found |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/content/entries` | `content_listEntries` | staff |
| `GET /v1/admin/content/entries/{key}` | `content_getEntry` | staff |
| `PUT /v1/admin/content/entries/{key}/draft` | `content_saveDraft` | staff |
| `POST /v1/admin/content/entries/{key}/publish` | `content_publish` | staff |
| `GET /v1/admin/content/entries/{key}/versions` | `content_listVersions` | staff |
| `POST /v1/admin/content/entries/{key}/versions/{version}/rollback` | `content_rollback` | staff |
| `GET /v1/admin/content/deploys` | `content_listDeploys` | staff |
| `POST /v1/admin/content/deploys/{deployId}/retry` | `content_retryDeploy` | staff |
| `GET /v1/content/published` | `content_published` | anyone (cached 60 s, 30 a minute per IP) |
| landing `POST /api/revalidate` | — | the worker, with `x-revalidate-secret`; Caddy answers 404 from outside |

## Actions

```mermaid
flowchart LR
    editor[entry editor] -- Save draft --> draft[draft saved]
    editor -- Publish --> published[new version] --> refresh[landing refresh]
    history[version history] -- Publish again --> published
    deploys[landing refreshes] -- Retry --> refresh
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Save draft | entry editor, staff | `content_saveDraft` | button disabled | a new form from the saved draft; `validation_failed` under the field (`hero.headline.ar`), `content_draft_conflict` on the form |
| Publish | entry editor, staff; only with no unsaved edits | `content_publish` | button disabled | new published version, landing refresh queued; empty fields are named before calling the API (`validation_failed`, `rule: required`); `content_no_changes`, `content_draft_conflict` |
| Publish again (roll back) | version history, staff, after a confirm dialog | `content_rollback` | dialog stays open | an older version published again as a new version, the draft reset to it; `content_no_changes` for the live version |
| Retry | landing refreshes, staff, failed refreshes only | `content_retryDeploy` | button disabled | the deploy is queued again with fresh attempts; `content_deploy_not_failed` |

## States

```mermaid
stateDiagram-v2
    [*] --> draft: content.saved
    draft --> draft: content.saved
    draft --> published: content.published
    published --> draft: content.saved
    published --> published: content.rolled_back
```

```mermaid
stateDiagram-v2
    [*] --> queued: publish or rollback
    queued --> running: worker picks it up
    running --> succeeded: landing refreshed
    running --> skipped: no revalidate URL configured
    running --> queued: call failed, retries left
    running --> failed: call failed, last attempt
    failed --> queued: Retry
```

- Each entry has one working draft and a list of published versions. The latest published version is what the landing shows.
- Rollback publishes a copy of an older version as a new version. History is never rewritten.

## Rules and edge cases

- Entry keys: `landing`, `contact`, `legal.privacy`, `legal.terms`.
- **Pricing is not CMS content.** The pricing section (its text, each package's card and prices) is edited under Packages, and a change there refreshes the landing like a publish ([billing/packages-and-prices.md](billing/packages-and-prices.md)). `content:seed` also seeds the section's text.
- Every save is validated against the entry's schema; failures return `validation_failed` with field paths and rules (`tooLong`, `unknownField`, `invalid`). Drafts may hold empty strings; publishing needs every string filled, in both languages, every link set.
- Links: `#section`, `/page`, `https://` or `mailto:`. Anything else (`http:`, `javascript:`) is refused.
- Concurrent edits: a save carries the draft version it started from (`baseVersion`). If someone saved in between, the API refuses it (`content_draft_conflict`) instead of overwriting.
- Refresh failure (landing down, or the landing could not read the API): the job retries 5 times with backoff, each call with a 10 s timeout. After the last retry the refresh is `failed` with its reason (`hook_timeout`, `hook_unreachable`, `hook_status_<n>`), and staff can retry it. The published content stays stored, and the landing keeps the last copy it read.
- No `LANDING_REVALIDATE_URL` (local): refreshes end as `skipped`. `LANDING_REVALIDATE_SECRET` is shared by the API and the landing and is never logged.
- Permissions: any signed-in staff member (admin or editor) saves, publishes, rolls back and retries. Reading published content is public, because it is what the public site shows.
- The landing reads the API with a 5 s timeout and 2 attempts. With an empty cache and no API, a page shows an error; with a cached copy, it never does.
- Editing: each section of an entry is a locked summary until Edit, one section open at a time; lists (links, plans, channels…) are summary rows, one item open at a time. Done checks the piece, Cancel puts it back (and takes a just-added item away). A piece with an error opens by itself. Save draft still saves the whole entry.
- Arabic: the editor itself is English only, like the rest of the admin, but it edits both languages of the content: `en` and `ar` side by side, `ar` fields `dir="rtl"`. Arabic copy still needs native review before launch.

## Prerequisites

- **Staff sign-in:** built (staff-login.md).
- **Audit:** publish, rollback and a retried landing refresh are audit events (`content.published`, `content.rolled_back`, `content.deploy_retried`) with the version numbers. Draft saves are not: nothing public changes, and the entry records who saved last.
- **Still deferred (decided 2026-12-10): the `landing-cms` flag and the kill switch.** The flags module now exists (feature-flags-and-audit.md); add the flag (off: the admin hides the editors and the API refuses writes, reads keep working) and the kill switch (pause the landing refresh) when this feature is next changed.

## Links

- Swagger operations: `content_*`
- Code: `apps/api/src/modules/admin/content/`, `apps/api/src/modules/public/published-content/`, `apps/admin/src/modules/cms/`, `packages/content/`
- Log events: `content.saved`, `content.published`, `content.rolled_back`, `content.deploy_failed`; audit events `content.published`, `content.rolled_back`, `content.deploy_retried`
