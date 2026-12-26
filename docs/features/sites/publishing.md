# Publishing

**Status:** built 2026-12-19 (plan 10, stage 4a). A published store's pages are its template's ([templates.md](templates.md)); what they tell a search engine (robots.txt, the sitemap, each page's one address) is [seo.md](seo.md). Suspension, reports and taking an address back: [abuse-controls.md](abuse-controls.md). The server in front: `deploy/README.md`, Stores.
**Apps:** api, sites, dashboard
**Flag:** `storefront` (new, off by default). Off: nobody can publish (`publishing_closed`) and every published store answers "unavailable". Building, previews and the dashboard go on. It is what holds publishing back until the terms that say what may not be sold exist, and afterwards the kill switch for all stores. `sites` still closes the whole website area.

## What it is

The owner or an admin makes the store public, and takes it back to a draft. What a visitor meets on a store's address follows the store's state, which the API works out each time it is asked.

## Flow

```mermaid
sequenceDiagram
  participant M as Owner (dashboard)
  participant A as API
  participant S as sites
  participant V as Visitor
  M->>A: POST store/publish
  A->>A: publishRefusal? (the store, the plan, the switch)
  A->>A: published_at, audit
  A->>S: /api/revalidate (store, its slugs), through the outbox
  S->>S: forget what the slugs lead to, expire the store's pages
  V->>S: GET https://<slug>.<stores domain>/
  S->>A: by-slug (unless remembered, 60 s)
  A->>A: the store's state, now
  A-->>S: store | unavailable | moved | not found
  S-->>V: the page | 503 page | 301 | 404 page
```

## Rules

**Publishing.**

- **Public at once, with no review** (owner, plan 10). Staff see new stores and suspend ([abuse-controls.md](abuse-controls.md)).
- The owner and admins publish and unpublish; members read the state. Both are audited (`store.published`, `store.unpublished`, the store as the target).
- Publish is refused with the first thing in the way as its `errorCode`: the same key the store's `publish.refusal` shows beforehand ([store.md](store.md)), so the dashboard says why before anyone presses. The last of them is the store's own to lift: its four policies must be written (`policies_missing`, [templates.md](templates.md)), and the notice leads to where they are written.
- **Unpublishing is never closed** by the `storefront` flag or by the plan: taking a store down must always work. It is closed in a locked workspace like every change there; a locked workspace's store is already unavailable.
- Unpublishing deletes nothing and keeps the address.

**What an address leads to.** The API answers one of four things for a slug, working the state out at that moment:

| The store | Answer | A visitor gets |
| --- | --- | --- |
| published, its workspace has its website, the switch is on | `store` | the store |
| published, and its workspace lost its website or is locked, or the switch is off | `unavailable` | the "temporarily unavailable" page, **503** with `Retry-After` (`UNAVAILABLE_RETRY_SECONDS`), on every path, its data too |
| gave this address up, still holds it, and is public now | `moved` | **301** to the same path on its new address, or on the store's own domain |
| a draft, suspended, no such store, or an old address of a store that is not public | not found | the "no store at this address" page, **404** |

- An old address never shows "unavailable": it either leads on to a public store or nowhere.
- A deleted workspace's address is held for `SLUG_HOLD_DAYS` like one given up, so nobody takes a name its visitors know the day after. It leads nowhere. This is done when one workspace is deleted; when a whole account is deleted its stores' addresses are held for nobody (not built yet) and are free at once.

**A change with no request needs no job** (decided 2026-12-19, replacing the plan's cache-clearing job for a store's state).

- The sites app remembers what a slug leads to for `HOST_CACHE_SECONDS` (60). The answer carries the state, so a period that ended, a workspace that was locked, a website staff took back and the switch all show within that time, with nothing to run.
- The proxy decides before any page is served, so a cached page of a store that became unavailable is not shown.
- A publish, an unpublish and a change of address tell the sites app at once (`SITES_REVALIDATE_URL`): it forgets the slugs, and the store's own hostname when it has one ([own-domains.md](own-domains.md)), and expires the store's cached pages. The same call follows a suspension or its lifting, an address taken back and a domain gained or lost. The call goes through the outbox ([outbox.md](../outbox.md)): written with the change, sent right after it, tried again when it fails and shown to staff when it keeps failing. It never fails the change, and meanwhile the same 60 seconds heal what a slug leads to.
- With more than one copy of the sites app, the call reaches one: the others see a store taken down at once (the remembered answers are shared, in the cache Redis) and a store newly published within `UNKNOWN_HOST_SECONDS` (each copy's own list of slugs that led nowhere).

**The pages the proxy writes itself.**

- No store at the address, a store that is unavailable, the lookup down, a preview link that does not work, too many asks: each is a whole small page with its real status, written by the proxy with nothing to load, so it needs no store, API or cache.
- **They are the platform's own pages, in Orvistra's identity** (owner, 2026-12-19): the mark and name, the status, a title and a line, in light and dark. No store is known there, or none may be shown, so nothing of a store's look is used; a store that is not published and one whose plan ended show nothing of themselves. An address a public store has no page at is different: that is the store's own "not found" page, drawn by its template ([templates.md](templates.md)).
- The page repeats the few brand values it uses, since it cannot load the brand's stylesheet; a test reads `packages/brand/src/tokens.css` and fails when one differs.
- In Arabic when Arabic is the language the browser asks for first, English otherwise (no store's language is known there). Text from the `storefront.*` catalog in `@orvistra/i18n`.
- Never indexed (`X-Robots-Tag: noindex`) and never cached.

**The API's call into the sites app.**

- `POST /api/revalidate` with the internal key, on a host that is no store's (the internal network's). On a store's host the path is that store's own and leads nowhere. The tunnel refuses it from outside (`deploy/tunnel/render.sh`); the key is checked either way.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/website` (card "Publishing") | publish, unpublish: owner and admins; members read | shown once the store is set up; not for a suspended store |
| sites | `https://<slug>.<stores domain>/…` | anyone | the table above; 503 with a short wait when the lookup is down |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `POST /v1/workspaces/{workspaceId}/store/publish` | `store_publish` | the account's owner and admins |
| `DELETE /v1/workspaces/{workspaceId}/store/publish` | `store_unpublish` | the account's owner and admins |
| `GET /v1/storefront/stores/by-slug/{slug}` | `storefront_findStoreBySlug` | the sites app (internal key) |
| sites: `POST /api/revalidate` | — | the API (internal key) |

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Publish | dashboard, Your website, after a confirmation that names the address | `store_publish` | the dialog's button loads; it cannot close | the dialog closes and the page shows Published with a link to the store; a refusal stays in the dialog, in words, and the store is read again |
| Unpublish | the same card, after a confirmation | `store_unpublish` | the same | the page shows Draft |

Neither is optimistic: each decides what the public sees.

## Settings

| Where | Setting | For |
| --- | --- | --- |
| api | `SITES_REVALIDATE_URL` | the sites app's `/api/revalidate` on the internal network. Unset: the calls are skipped and a change shows within a minute |
| api | `STORES_PREVIEW_URL` | also gives the scheme and port of a store's own link (`StoreDto.url`): the same app serves both |

## Later

- An unavailable store answers 503 for everything, a placed order's page (`/order`) included. Orders exist now ([checkout.md](../commerce/checkout.md)); keeping that page working while the store is unavailable (plan 10 shared rules, section 4) is not built yet.
- The owner is told before a period ends that a store which stays unavailable loses its place in search; today the card says so once it is unavailable.

## Tests

- API unit: `store-state-rules.spec.ts` (the switch), `slug-rules.spec.ts` (`storeUrl`), `sites-cache.spec.ts`. API integration (`store.int-spec.ts`, "publishing"): who publishes, each refusal, the audit events, the switch closing publishing and taking stores down, the address following the workspace, old addresses, a deleted workspace's address.
- Sites unit: `store-lookup.test.ts` (each answer, forgetting), `request-path.test.ts`, `notice-page.test.ts`, `revalidate-rules.test.ts`, `host-rules.test.ts` (`movedLocation`).
- Sites e2e (`publishing.spec.ts`): the unavailable page and the no-store page with their status, in English and Arabic; the redirect; the revalidate route's key; a store taken down and brought back at once.
- Dashboard: `publish.card.test.tsx` (publish and unpublish held until the API answers, a refusal, a member, unavailable, Arabic); e2e in `website.spec.ts`.

## Code map

<!-- code-map
start: apps/api/src/modules/customer/site/features/publish/publish.controller.ts
files:
  apps/api/src/modules/customer/site/features/publish/**
  apps/api/src/modules/core/sites/domain/sites-cache.ts
  apps/api/src/modules/core/sites/domain/sites-cache.spec.ts
  apps/sites/lib/notice-page.ts
  apps/sites/lib/notice-page.test.ts
  apps/sites/lib/revalidate-rules.ts
  apps/sites/lib/revalidate-rules.test.ts
  apps/sites/app/api/revalidate/**
  apps/sites/e2e/publishing.spec.ts
  apps/dashboard/src/modules/site/features/publish/**
uses:
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is, for the audit trail
  core/outbox: a refused or unanswered call is a failure the outbox tries again
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/customer/site/features/publish/publish.controller.ts`. Publishing a workspace's store, and taking it back to a draft (docs/features/sites/publishing.md). The account's owner and admins only.

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `sites-cache.ts` | Tells the sites app to forget what it remembers about a store (docs/features/sites/publishing.md): which store its address leads to, and its cached pages. |

**`apps/api/src/modules/customer/site/features/`**

| File | What it is for |
| --- | --- |
| `publish/publish.controller.ts` | Publishing a workspace's store, and taking it back to a draft (docs/features/sites/publishing.md). The account's owner and admins only. |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `publish/publish.card.tsx` | Whether the store is public, and the way to change it (sites/publishing.md). The owner and admins publish and unpublish; members read. |
| `publish/publish.dialog.tsx` | Publishes the store, or takes it back to a draft, after a confirmation: either changes what the public sees at once. Closes when it is done; the page then shows the store's new state. |
| `publish/use-publish.ts` | Publishing a store and taking it back. No markup. |

**`apps/sites/app/api/revalidate/`**

| File | What it is for |
| --- | --- |
| `route.ts` | Called by the API when a store is published, unpublished or changes its address (docs/features/sites/publishing.md): what its slugs and its own hostname lead to is forgotten and its cached pages are stale at once, so the next visit sees the change. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `notice-page.ts` | Arabic when it is the language the browser asks for first, English otherwise: no store is known whose language could decide. |
| `revalidate-rules.ts` | What the API may ask this app to forget (docs/features/sites/publishing.md): one store's cached pages, and what a few slugs and own hostnames lead to. Pure: reads the body and says what is in it, or null. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | who the acting person is, for the audit trail | `AuthenticatedUser`, `CurrentUser` |
| `core/outbox` | a refused or unanswered call is a failure the outbox tries again | `OutboxFailure` |

**Tests**

- `apps/api/src/modules/core/sites/domain/sites-cache.spec.ts`
- `apps/dashboard/src/modules/site/features/publish/publish.card.test.tsx`
- `apps/sites/e2e/publishing.spec.ts`
- `apps/sites/lib/notice-page.test.ts`
- `apps/sites/lib/revalidate-rules.test.ts`
<!-- /code-map -->
