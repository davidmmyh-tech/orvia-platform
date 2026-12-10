# Landing CMS

**Apps:** api, admin, landing
**Status:** planned

## Purpose

Orvia staff edit the landing page, pricing, contact and legal pages from the admin, in English and Arabic, without a code change. The landing stays a static site: publishing content triggers a new build instead of the page reading the API at request time.

## Main flow

```mermaid
sequenceDiagram
    actor Staff
    participant Admin as admin (cms)
    participant API as api (content)
    participant Worker as worker
    participant Pages as Cloudflare Pages
    participant Landing as landing build

    Staff->>Admin: edit entry, save
    Admin->>API: save draft
    Staff->>Admin: publish
    Admin->>API: publish entry
    API->>API: new published version, audit content.published
    API->>Worker: job content.deploy-landing
    Worker->>Pages: call deploy hook
    Pages->>Landing: next build
    Landing->>API: get published entries
    API-->>Landing: content JSON
    Landing->>Landing: validate, fail build on mismatch
    Landing-->>Pages: static files
```

- An entry holds both languages. Its shape is the matching type in `@orvia/content` (`LandingContent`, `Pricing`, `LegalDocument`, `ContactPage`), so the landing pages do not change.
- The deploy hook runs as a job, so a slow or failing hook never blocks the publish. Several publishes close together collapse into one build.
- Without `CMS_API_URL`, the landing build uses the local files in `@orvia/content`. They also seed the database once.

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
- The API validates every save against the entry's schema and rejects it with an `errorCode`. Both `en` and `ar` must be filled to publish.
- Concurrent edits: a save carries the draft version it started from. If someone saved in between, the API rejects it (`content.draft_conflict`) instead of overwriting.
- Deploy hook failure: the job retries with backoff. After the last retry the admin shows the deploy as failed and can retry it. The published content is still stored.
- Permissions: only staff edit, publish and roll back. Reading published content is public, because it is what the public site shows.
- Flag `landing-cms`, off by default. Off: the admin hides the editors and the API refuses writes; reads keep working so landing builds never break. Kill switch: the deploy hook can be paused from the admin.
- Admin monitoring: last publish per entry, last deploy result, failed deploy jobs with retry.
- Arabic: the editor shows `en` and `ar` side by side; `ar` fields are `dir="rtl"`. Arabic copy still needs native review before launch.

## Links

- Swagger operations: `content_*`
- Code: `apps/api/src/modules/content/`, `apps/admin/src/modules/cms/`, `packages/content/`
- Audit events: `content.saved`, `content.published`, `content.rolled_back`, `content.deploy_failed`
