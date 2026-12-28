# Landing CMS

**Apps:** api, admin, landing
**Status:** built (2026-12-11), with audit events; without flag and kill switch (see Prerequisites). Changed 2026-12-20: the home page's words left the CMS (The home page), and the landing opens in the browser's language with the switch for everyone, in EGP (Which language opens, plan 14). Changed 2026-12-24: a refund and exchange policy page (`legal.refund`), a footer with the company's pages and how to reach us, a menu for narrow screens, and the packages' buttons off while no plan can be bought (The home page).

## Purpose

Orvistra staff edit what changes without a release, in English and Arabic: the contact page and the legal pages here, and pricing under Packages ([billing/packages-and-prices.md](billing/packages-and-prices.md)). The landing is a Next server: it renders pages per request from CMS content it caches, and a publish tells it to read the content again.

## The home page

- **Its words are code, not CMS content** (decided 2026-12-20, the owner: "simplify the CMS, only the changeable parts"). They live in `apps/landing/copy/` (`en.ts`, `ar.ts`, one `LandingCopy` shape both are checked against), with the header and footer. A change is a release. Structure (the order, icons and which role does what) is in the components under `apps/landing/components/home/`; the copy holds only text, by key.
- **What it tells is one idea: one chat that conducts a team** (decided 2026-12-27, the owner: orchestration, one chat screen; it replaced the tour of the flow and the one-click setups). In order: the chat at work (`stage.tsx`: a message is chosen and sent, the reply, the person's yes, then each role plays its part on its line, and the roles not needed rest), the scroll scene (`gather.tsx`: the six roles' shapes, scattered with a worry each, gather as the page scrolls into the Orvistra mark, the ring and the conductor's dot; drawn from the scroll position alone, over 8 screens of scrolling, so it is never passed unfinished), the same job two ways to try (`easier.tsx`: eight chores with AI tools to tick off, or one message to approve; added 2026-12-27, the owner: "easier than using AI" is to be highlighted), what the person does in three steps, the team as a band the visitor can play (`band.tsx`, `lib/band.ts`: eight beats a role, sounds made in the browser, silent until pressed), the store's templates, selling, what is coming, pricing, questions and an empty message that leads to the plans. Every scene of the chat is work the Team chat can start ([ai-and-chat.md](ai-and-chat.md), Proposals); every claim is something built or decided. Arabic needs native review.
- **With reduced motion** the chat shows its finished scene, the scroll scene is the finished mark in a section of ordinary height, and the band's shapes do not move.
- **What is coming has a section of its own** (decided 2026-12-27, `coming.tsx`, in the header's links too): what the dashboard marks "Soon" (social messages, online payment, couriers, marketplaces) and nothing else: a store at its own domain is built, so it is told with the store. When one opens, take it off here too. No dates.
- **The product pictures on it are drawn in code** (a workspace, a store, an orders list): made-up names, no prices and no real business.
- **The templates are shown from their own sample stores** ([sites/demo.md](sites/demo.md)): one tab per public template that has a thumbnail (`lib/templates.ts`), with its own name, summary and kinds of products, and a "See it live" link to its sample store at `STORE_DEMO_URL` (`/<template>`, `/<template>/ar` on the Arabic page), opened in a new tab. Without `STORE_DEMO_URL` in production the cards have no link; locally it falls back to the sites app's demo host.
- **The pricing section holds any number of packages** (decided 2026-12-24, the owner: four cards in a row were cramped). The free start is a ticket of its own above them. One package is a wide ticket like it; two to four sit in one row; more wrap in rows of three. From four packages of more than one kind, a switch narrows them to a kind (marketing, store, both: the API's `kind`). A card shows the first 6 lines of what it includes and opens the rest in place. The switch's and the toggle's words are the landing's copy (`pricingView`).
- **Each way in is a ticket** (decided 2026-12-27, the owner asked for something more playful; `pricing-ticket.tsx`): what it includes on the body, the price and the button on a stub that lifts when it is reached for. The whole stub is the button's link: the place that is pressed stays still while the slip in it moves, so a press near its edge lands too. A price rolls when the period changes. The package staff highlight is the dark one with the blue stub; the free start's stub is yellow. With reduced motion everything is in its place and nothing moves.
- **Pricing opens with the free account's ticket**, then one per package on sale: each lists what the package includes, worked out from the package itself (`packageFacts`), then the lines staff wrote ([billing/packages-and-prices.md](billing/packages-and-prices.md), [billing/free-account.md](billing/free-account.md)). A package's one button opens `/plan` with the package and the period on show (`lib/chosen-plan.ts`).
- **The plan page** (`/plan`, decided 2026-12-26) is step one of Plan, Account, Pay: the visitor adds to the package, sees the API's total, and goes on to sign-up or sign-in in the dashboard with the choice in the address ([billing/customize-a-plan.md](billing/customize-a-plan.md)). It is not listed by search engines. The language switch keeps the choice.
- **While no plan can be bought** (`packages_listPublic` answers `subscriptionsOpen: false`: no payment provider is active, or the `customer_subscriptions` flag is off), every package's button is off and says so, and under the cards a line offers the contact page for a demo and the phone number (`plansClosed` in the copy). The free card's button stays. The landing reads the packages again once a minute (`PACKAGES_MAX_AGE_SECONDS`), since this changes with no publish.
- **The country is under the name** in the header and the footer ("Egypt", «مصر»; `site-brand.tsx`), so it is clear at once that Orvistra is for Egypt only.
- **The header** has the page's sections, the language switch, light and dark mode, and Sign in and the main button, which open the dashboard at `DASHBOARD_URL` in the page's language (`?lang=`); without it in production there is no Sign in and the main button leads to the page's `#start`. Under the `xl` width the sections and Sign in move into a menu opened by one button; it closes on Escape, on a link, and on moving to another page.
- **The footer**, on every page: the page's sections, the company's pages (privacy, terms, refunds and exchange, contact) and how to reach us: the email, the phone and the address in Egypt, kept once in `lib/contact.ts` (the address is written in each language; the email and phone are always left to right).
- The old `landing` entry's rows stay stored and are no longer listed or read.

## Which language opens

Decided 2026-12-20 (the owner, plan 14), in `apps/landing/lib/first-locale.ts` and `proxy.ts`. Everyone sees the same site: the visitor's country decides nothing here, and prices are in EGP for all.

- **The first page follows the browser:** an English page sends the visitor to its Arabic twin when the browser ranks Arabic above English (`Accept-Language`, by its weights). No header, or neither language in it (most crawlers): English.
- **Every page has the switch** to the other language. Using it saves the choice in the `orvistra-locale` cookie for a year, and the choice wins over the browser's from then on.
- **An Arabic address opens as sent** (a shared link, a search engine); it is never redirected.
- The redirect is a 307 marked `private, no-store`, and an English page that stays says `Vary: Accept-Language, Cookie`: where it leads depends on the visitor.
- The switch's link is not prefetched, so the choice is saved before the next page is asked for.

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
    API->>Worker: job content.refresh-landing (or join the one still queued)
    Worker->>Landing: POST /api/revalidate (shared secret)
    Landing->>Landing: mark the cached content stale
    Landing->>API: get published content
    API-->>Landing: content JSON (validated against the schemas)
    Landing-->>Worker: 204 (502 when the API could not be read: retried)
    Visitor->>Landing: open a page
    Landing-->>Visitor: page from the cached content
```

- An entry holds both languages. Its shape is a zod schema in `@orvistra/content` (`contentSchemas`); the TypeScript types (`ContactPage`, `LegalDocument`) are inferred from it. The API validates saves with it, the landing validates what it reads, and the admin builds its editor form from it. A field added to a schema later gets a `.default(...)`, so content saved before it still validates. The landing drops a key it does not know rather than refusing the answer, so a reply cached before an entry was removed still reads.
- The API runs `@orvistra/content` from its `dist/` (the API build builds it first); the landing and admin compile its source.
- The landing caches the content until a publish, with no time limit (decided 2026-12-11). All pages share one cached read, so one refresh updates every page. Until the refresh completes, and whenever the API is down, visitors get the last cached copy. A new landing container starts with an empty cache and reads on the first visit.
- The refresh runs as a job, so a slow or down landing never blocks the publish. Publishes close together collapse into one refresh: while one is still `queued`, a new publish joins it.
- Without `CMS_API_URL`, the landing uses the local files in `@orvistra/content`. They also seed the database once (`pnpm --filter @orvistra/api content:seed`).

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| landing | `/`, `/ar` (home, with pricing) | anyone | an English page sends a visitor whose browser prefers Arabic to `/ar` unless they chose English (Which language opens) |
| landing | `/plan`, `/ar/plan` (customise a package before an account) | anyone | the same redirect as the home page, keeping the choice; no such plan or plans closed: said, with a link to the plans |
| landing | `/contact`, `/ar/contact` | anyone | the same redirect as the home page |
| landing | `/privacy`, `/ar/privacy`; `/terms`, `/ar/terms`; `/refund`, `/ar/refund` | anyone | the same redirect as the home page |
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
| `GET /v1/admin/content/refreshes` | `content_listRefreshes` | staff |
| `POST /v1/admin/content/refreshes/{refreshId}/retry` | `content_retryRefresh` | staff |
| `GET /v1/content/published` | `content_published` | anyone (cached 60 s, 30 a minute per IP) |
| `GET /v1/packages` | `packages_listPublic` | anyone; the pricing section's text, the packages on sale and `subscriptionsOpen` ([billing/packages-and-prices.md](billing/packages-and-prices.md)) |
| landing `POST /api/revalidate` | — | the worker, with `x-revalidate-secret` (401 `unauthorized` without it); the tunnel answers 404 from outside (`deploy/tunnel/render.sh`) |
| landing `GET /api/health` | — | the container's health check; reads no content |

## Actions

```mermaid
flowchart LR
    editor[entry editor] -- Save draft --> draft[draft saved]
    editor -- Publish --> published[new version] --> refresh[landing refresh]
    history[version history] -- Publish again --> published
    refreshes[landing refreshes] -- Retry --> refresh
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Save draft | entry editor, staff | `content_saveDraft` | button disabled | a new form from the saved draft; `validation_failed` under the field (`title.ar`), `content_draft_conflict` on the form |
| Publish | entry editor, staff; only with no unsaved edits | `content_publish` | button disabled | new published version, landing refresh queued; empty fields are named before calling the API (`validation_failed`, `rule: required`); `content_no_changes`, `content_draft_conflict` |
| Publish again (roll back) | version history, staff, after a confirm dialog | `content_rollback` | dialog stays open | an older version published again as a new version, the draft reset to it; `content_no_changes` for the live version |
| Retry | landing refreshes, staff, failed refreshes only | `content_retryRefresh` | button disabled | the refresh is queued again with fresh attempts; `content_refresh_not_failed` |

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

- Entry keys: `contact`, `legal.privacy`, `legal.terms`, `legal.refund` (the refund policy for what an account pays Orvistra, added 2026-12-24; a store's own returns policy is the store's). A new key is stored by the deploy's `content-seed` step. The list shows only these; a stored row of another key (the old `landing`) is left alone and not listed.
- **Pricing is not CMS content.** The pricing section (its text, each package's card and prices) is edited under Packages, and a change there refreshes the landing like a publish ([billing/packages-and-prices.md](billing/packages-and-prices.md)). `content:seed` also seeds the section's text.
- Every save is validated against the entry's schema; failures return `validation_failed` with field paths and rules (`tooLong`, `unknownField`, `invalid`). Drafts may hold empty strings; publishing needs every string filled, in both languages, every link set.
- Links: `#section`, `/page`, `https://` or `mailto:`. Anything else (`http:`, `javascript:`) is refused.
- Concurrent edits: a save carries the draft version it started from (`baseVersion`). If someone saved in between, the API refuses it (`content_draft_conflict`) instead of overwriting.
- Refresh failure (landing down, or the landing could not read the API): the job retries 5 times with backoff, each call with a 10 s timeout. After the last retry the refresh is `failed` with its reason (`hook_timeout`, `hook_unreachable`, `hook_status_<n>`), and staff can retry it. The published content stays stored, and the landing keeps the last copy it read.
- No `LANDING_REVALIDATE_URL` (local): refreshes end as `skipped`. `LANDING_REVALIDATE_SECRET` is shared by the API and the landing and is never logged.
- Permissions: any signed-in staff member (admin or editor) saves, publishes, rolls back and retries. Reading published content is public, because it is what the public site shows.
- The landing reads the API with a 5 s timeout and 2 attempts. With an empty cache and no API, a page shows an error; with a cached copy, it never does.
- Editing: each section of an entry is a locked summary until Edit, one section open at a time; lists (a contact page's channels, a legal page's sections and paragraphs) are summary rows, one item open at a time. Done checks the piece, Cancel puts it back (and takes a just-added item away). A piece with an error opens by itself. Save draft still saves the whole entry.
- Arabic: the editor itself is English only, like the rest of the admin, but it edits both languages of the content: `en` and `ar` side by side, `ar` fields `dir="rtl"`. Arabic copy still needs native review before launch.

## Prerequisites

- **Staff sign-in:** built (staff-login.md).
- **Audit:** publish, rollback and a retried landing refresh are audit events (`content.published`, `content.rolled_back`, `content.refresh_retried`) with the version numbers. Draft saves are not: nothing public changes, and the entry records who saved last.
- **Still deferred (decided 2026-12-10): the `landing-cms` flag and the kill switch.** The flags module now exists (feature-flags-and-audit.md); add the flag (off: the admin hides the editors and the API refuses writes, reads keep working) and the kill switch (pause the landing refresh) when this feature is next changed.

## Links

- Swagger operations: `content_*`
- Code: `apps/api/src/modules/core/content/` (rules, jobs), `apps/api/src/modules/admin/content/` (routes), `apps/api/src/modules/public/published-content/`, `apps/admin/src/modules/cms/`, `packages/content/`
- Log events: `content.saved`, `content.published`, `content.rolled_back`, `content.refresh_failed`; audit events `content.published`, `content.rolled_back`, `content.refresh_retried`

## Code map

<!-- code-map
start: apps/api/src/modules/core/content/domain/content-entries.ts
files:
  apps/api/src/modules/core/content/**
  apps/api/src/modules/admin/content/**
  apps/api/src/modules/public/published-content/**
  apps/api/src/scripts/content-seed.ts
  apps/admin/src/modules/cms/**
  apps/api/test/integration/content.int-spec.ts
  apps/admin/e2e/cms.spec.ts
uses:
  core/packages: the published pricing section is checked against the packages on sale
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/content/domain/content-entries.ts`. The CMS entries (docs/features/landing-cms.md): reading them, saving a draft, publishing it, publishing an older version again, and what the landing reads. Who may call what is the controllers' job.

**`apps/admin/src/modules/cms/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the cms module. Other code imports only from here. |
| `routes.tsx` | The admin's CMS pages (landing-cms.md): the entry list at `/cms` and one entry's editor at `/cms/$entryKey`. |

**`apps/admin/src/modules/cms/features/`**

| File | What it is for |
| --- | --- |
| `edit-entry/content-fields.tsx` | The entry's fields, rendered from its schema (describeSchema). Rendering only: values, validation and saving are in useEditEntry, opening and closing pieces in usePieceEditor. |
| `edit-entry/content-summary.tsx` | Read-only view of part of the entry, shown while it is locked. Rendering only. |
| `edit-entry/edit-entry.page.tsx` | Edits one entry, English and Arabic side by side. UI only; see useEditEntry. |
| `edit-entry/edit-entry.schema.ts` | The entry editor's rules. Pure: no React. |
| `edit-entry/use-edit-entry.ts` | The entry editor: the form, save draft and publish. No markup. |
| `edit-entry/use-piece-editor.ts` | One piece of the entry open at a time (a section, or one item of a list); the rest show as summaries. Opening keeps a copy of the piece: Cancel puts it back, Done checks the piece and closes it when it is valid. |
| `entry-list/entry-list.page.tsx` | Every CMS entry and whether its draft is live. Any signed-in staff member. |
| `landing-refreshes/landing-refreshes.panel.tsx` | The latest landing refreshes and their result; a failed one can be retried. UI only; see useLandingRefreshes. |
| `landing-refreshes/use-landing-refreshes.ts` | Recent landing refreshes, followed while one runs, and retrying a failed one. No markup. |
| `version-history/use-version-history.ts` | An entry's published versions, and publishing an older one again. No markup. |
| `version-history/version-history.panel.tsx` | Published versions, newest first, each one can be published again. UI only; see useVersionHistory. |

**`apps/admin/src/modules/cms/shared/`**

| File | What it is for |
| --- | --- |
| `cms-labels.ts` | Words for the CMS: each entry's name, a refresh's status and failure reason, and field and option labels. English only: the admin has no catalogs. |
| `cms-queries.ts` | The CMS's reads with their cache keys, and what is read again after a publish or a rollback. |
| `cms.service.ts` | API calls of the CMS module (landing-cms.md). Hooks and queries call these, never `api` directly. |

**`apps/api/src/modules/admin/content/`**

| File | What it is for |
| --- | --- |
| `content.module.ts` | Staff routes for the landing CMS. |

**`apps/api/src/modules/admin/content/features/`**

| File | What it is for |
| --- | --- |
| `get-entry/get-entry.controller.ts` | Any staff member reads one CMS entry with its draft (landing-cms.md). |
| `list-entries/list-entries.controller.ts` | Any staff member lists the CMS entries, in the order of the landing (landing-cms.md). |
| `list-refreshes/list-refreshes.controller.ts` | Any staff member reads the latest landing refreshes and how each ended (landing-cms.md). |
| `list-versions/list-versions.controller.ts` | Enough history to roll back to; older versions stay stored. |
| `publish-entry/publish-entry.controller.ts` | Staff publish an entry's draft as a new version, which queues a landing refresh (landing-cms.md). |
| `retry-refresh/retry-refresh.controller.ts` | Staff put a failed landing refresh back in the queue (landing-cms.md). |
| `rollback-entry/rollback-entry.controller.ts` | Staff publish an older version of an entry again, as a new version (landing-cms.md). |
| `save-draft/save-draft.controller.ts` | Staff save an entry's draft over the version they loaded; a save by someone else since is a conflict (landing-cms.md). |

**`apps/api/src/modules/core/content/`**

| File | What it is for |
| --- | --- |
| `content.jobs.module.ts` | Public surface, for tests. |
| `content.module.ts` | The landing's content (docs/features/landing-cms.md): entries, their published versions, and the refresh that tells the landing to read them again. |
| `retention.ts` | The landing's content and its publishing history: no customer data. |

**`apps/api/src/modules/core/content/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `content-entries.ts` | The CMS entries (docs/features/landing-cms.md): reading them, saving a draft, publishing it, publishing an older version again, and what the landing reads. Who may call what is the controllers' job. | `ContentEntry` |
| `content-entry.dto.ts` | An entry with its draft, for the editor. |  |
| `content-key.ts` | The `:key` route param: one of the entry keys, else 404. |  |
| `content-publisher.ts` | Adds a published version, with its audit event. History is never rewritten: a rollback is a new version that copies an older one. | `ContentEntry`, `ContentVersion` |
| `content-validation.ts` | Checks an entry's content against its schema in `@orvistra/content`: loosely for a draft, fully before a publish. Problems come back as rule keys the apps translate. |  |
| `content.events.ts` | Log event names (backend-logging skill). These become audit events once the audit module exists (docs/features/landing-cms.md, Prerequisites). |  |
| `landing-refresh.dto.ts` | One landing refresh, as the refresh status list shows it. |  |
| `landing-refreshes.ts` | Queues landing refreshes. Publishes close together collapse into one refresh: while a refresh is still queued (not yet calling the hook), a new publish joins it, since the build reads the content when it runs. | `LandingRefresh` |
| `publish-result.dto.ts` | After a publish or rollback: the entry, and the landing refresh that will show it. |  |
| `seed-content.ts` | Stores the repo's content (@orvistra/content local files) as version 1 of every entry that does not exist yet. Safe to run again: existing entries are never touched. | `ContentEntry` |

**`apps/api/src/modules/core/content/jobs/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `landing-refresh-hook.ts` | Adapter for the landing's revalidate endpoint: it marks the landing's cached CMS content stale, so the next visit shows what was published. Tests replace it with a fake. |  |
| `refresh-landing.processor.ts` | Calls the landing revalidate endpoint for one LandingRefresh row. Safe to run twice: a refresh already done is left alone. | `LandingRefresh` |

**`apps/api/src/modules/public/published-content/`**

| File | What it is for |
| --- | --- |
| `published-content.module.ts` | The published landing content, read by the landing (docs/features/landing-cms.md). No sign-in. |

**`apps/api/src/modules/public/published-content/features/`**

| File | What it is for |
| --- | --- |
| `published-content/published-content.controller.ts` | What the landing reads: the latest published version of every entry (landing-cms.md). Public, cached for a minute. |

**`apps/api/src/scripts/`**

| File | What it is for |
| --- | --- |
| `content-seed.ts` | Stores the repo's landing content as version 1 of every CMS entry that does not exist yet (docs/features/landing-cms.md), and the pricing section's text if it has none (billing/packages-and-prices.md). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/packages` | the published pricing section is checked against the packages on sale | `Packages` |

**Tests**

- `apps/admin/e2e/cms.spec.ts`
- `apps/admin/src/modules/cms/features/edit-entry/edit-entry.page.test.tsx`
- `apps/admin/src/modules/cms/features/edit-entry/edit-entry.schema.test.ts`
- `apps/admin/src/modules/cms/features/landing-refreshes/landing-refreshes.panel.test.tsx`
- `apps/admin/src/modules/cms/features/version-history/version-history.panel.test.tsx`
- `apps/api/src/modules/core/content/jobs/landing-refresh-hook.spec.ts`
- `apps/api/test/integration/content.int-spec.ts`
<!-- /code-map -->
