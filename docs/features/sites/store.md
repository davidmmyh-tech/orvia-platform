# The store, its address and who may publish

**Status:** built 2026-12-18 (plan 10, stage 2). A store has its first facts and a state. Publishing it is [publishing.md](publishing.md).
**Apps:** api, dashboard, admin
**Flag:** `sites` (existing). Off: the dashboard's website area and its routes answer `sites_closed`; stores stay as they are.

## What it is

Every workspace has a store. It starts as an empty draft; the account's owner or an admin gives it an address (its slug) and languages, and from then on it can be built. Whether it may be public is decided by the plan, per workspace, in one place.

## Flow

```mermaid
flowchart TD
  O[Open Your website] --> R[GET store: the row is made at the first look]
  R --> S{set up?}
  S -- no --> F[Form: address, languages]
  S -- yes --> V[Facts, state, what stands in the way of publishing]
  F --> C[slug-check while typing]
  F --> P[PUT store]
  V -- Edit --> F
  P --> X{address free?}
  X -- no --> T[slug_taken under the field]
  X -- yes --> W[saved; an address given up is held for the account]
  W --> V
```

```mermaid
stateDiagram-v2
  [*] --> draft: every workspace
  draft --> published: published (stage 4)
  published --> unavailable: the workspace loses its website, is locked, or the plan ends
  unavailable --> published: it has its website again
  draft --> suspended: staff
  published --> suspended: staff
  unavailable --> suspended: staff
```

## Rules

**Every workspace has one** (owner, 2026-12-18).

- There is no "create a store". The row is made the first time anyone looks (`Stores.forWorkspace`), so workspaces older than this stage have one too. Until it is set up it has no address.
- Set-up is one step: address and languages (English, Arabic or both, with one main language). Every store is in Egypt and sells in EGP, neither asked (decided 2026-12-20). The database refuses a store that has some of these and not the others, and a published store that is not set up.
- Anyone who can open the workspace reads its store. The account's owner and admins set it up and change its facts. A person has no role of the store's own: what they may do in each of its areas follows their role in the account, by that area's rules. (The Store manager and the Web designer are roles of the team, not people's permissions.)
- A locked workspace's store is read and cannot change (`workspace_locked`, the workspace's own guard).

**The address.**

- 3 to 40 characters: lowercase letters, digits and single hyphens between them, and not a reserved name (`RESERVED_SLUGS`: names Orvistra needs on the stores domain, or that would pass for Orvistra). Stores may answer under the brand's own domain (decided 2026-12-22), so every host the tunnel routes there (`api`, `app`, `admin`, `staging`, `staging-api`, `ssh`) is reserved too; `slug-rules.spec.ts` reads `deploy/tunnel/render.sh` and fails when one is not. The form mirrors the shape; the API decides, and alone knows the reserved names. An address staff took back reads as reserved as well, for everyone ([abuse-controls.md](abuse-controls.md)).
- It is taken when the set-up is saved and is the store's for as long as the store exists: a draft keeps its address without a time limit (owner, 2026-12-18; the plan's 14-day hold on a draft's address is dropped).
- One address, one store, checked by the database: of two saves at the same moment one gets `slug_taken`.
- An address a store gives up by taking another is held for its account for `SLUG_HOLD_DAYS` (90): no other account can take it, any store of the same account can. After that anyone can.
- A visitor on an address the store gave up is sent to its new one, and a deleted workspace's address is held the same way ([publishing.md](publishing.md)).
- `slug-check` exists so the form can answer while the person types. It is rate limited, because it says which addresses exist. Saving checks again.

**Who may publish: one answer, per workspace.**

- `Entitlements.website(workspaceId)` is the only place that decides: a workspace **has its website** when the account pays for a plan, the workspace is not locked, and its website is either switched on (within what the plan covers or a paid slot, [renewing-lines.md](../billing/renewing-lines.md)) or given by staff.
- `publishRefusal` gives the first thing in the way, as a key the dashboard turns into text: `store_suspended`, `store_not_set_up`, `publishing_closed` (staff's `storefront` switch is off), `workspace_locked`, `plan_required` (no paying subscription: the free account, or a plan that ended), `website_not_paid`, and last `policies_missing` (a policy is empty in the store's default language, [templates.md](templates.md)). The policies are no part of the store's state: a store that is public stays public.
- **Building is free everywhere:** on any plan and on the free account a store is set up, edited and previewed, its products and custom pages too. Only publishing needs a paid plan (owner, 2026-12-18: with no plan, edit and never publish; 2026-12-21: no trial, `publish_needs_plan` removed, [free-account.md](../billing/free-account.md)).
- **A website staff give** (`website_given_at`) is for one workspace, with a reason, audited. It uses none of the account's website places and is charged to no one. It counts only while the account pays for a plan: it never makes an account with no plan able to publish.

**State is computed, never stored.**

- The store keeps three facts: set up, published at, suspended at. Its state is worked out from them and from the plan's answer each time (`storeState`): `draft`, `published`, `unavailable` (published, and the workspace does not have its website now) or `suspended`.
- So a renewal that locks a workspace, a plan that ends or a website switched off makes the store unavailable at that moment with nothing to run, and having the website again publishes it again. Nothing is deleted.
- What a store's address leads to follows its state ([publishing.md](publishing.md)). A draft's address leads nowhere.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/website` | anyone who can open the workspace; the form: owner and admins | home, for a workspace the user cannot open; a notice with `sites` off |
| admin | `/accounts/$accountId` (section "Websites and stores") | staff admins | `/cms` |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/store` | `store_get` | a member of the workspace |
| `PUT /v1/workspaces/{workspaceId}/store` | `store_save` | the account's owner and admins |
| `GET /v1/workspaces/{workspaceId}/store/slug-check` | `store_checkSlug` | the account's owner and admins |
| `GET /v1/admin/customer-accounts/{accountId}/websites` | `customerAccounts_listWebsites` | staff admins |
| `PUT /v1/admin/customer-accounts/{accountId}/websites/{workspaceId}` | `customerAccounts_giveWebsite` | staff admins |

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Set up the store, or change its facts | dashboard, Your website | `store_save` | the button loads | the facts, read only; `slug_taken` and the address's problems under the field; other refusals above the buttons |
| Check an address | the form, while typing | `store_checkSlug` | "Checking this address…" in the hint's place | free, reserved or taken, in the same place |
| Give a workspace a website, or take it back | admin, the account's page | `customerAccounts_giveWebsite` | the dialog's button loads; it cannot close | "Given." or "Taken back."; the row changes when the dialog closes; a refusal stays in the dialog with the reason typed |

## Admin

- The account's page lists every workspace with where its website comes from, whether it counts now, the store's address and its state.
- **Audit:** `workspace.website_given`, `workspace.website_removed` (target: the workspace; the account and the reason in `after`). Asking for what already is records nothing.
- The kill switch of the website area is the `sites` flag; the one for stores in public is `storefront` ([publishing.md](publishing.md)). Numbers across all stores, and suspending one, are in [abuse-controls.md](abuse-controls.md).

## Settings

| Where | Setting | For |
| --- | --- | --- |
| api | `STORES_DOMAIN` | the same value as the sites app's; only so the dashboard can show a store's address. Unset: the address is shown without its domain |

## Data

- `stores`: one per workspace, deleted with it.
- `store_slug_holds`: removed by the retention job once `held_until` passes (`sites.slug_holds`).

## Tests

- API unit: `slug-rules.spec.ts`, `store-state-rules.spec.ts`.
- API integration (`store.int-spec.ts`): the store made at the first look, the flag, who reads and who saves, another account refused, the address's rules, taken and held addresses, each publish refusal by plan, the given website with its audit, the states, staff permissions. `storefront-access.int-spec.ts`: a draft is not found by its host; the database's own checks.
- Dashboard (`store.schema.test.ts`, `store.page.test.tsx`): the form's rules; loading, failed, set-up, taken and reserved addresses, a member's view, each refusal, Arabic.
- Admin (`account-websites.section.test.tsx`): loading, empty, failed, giving with a reason, a refusal.

## Code map

<!-- code-map
start: apps/api/src/modules/core/sites/domain/stores.ts
files:
  !apps/api/src/modules/core/sites/domain/site-proposals.ts
  !apps/api/src/modules/core/sites/domain/store-site-readers.ts
  apps/api/src/modules/core/sites/**
  !apps/api/src/modules/core/sites/domain/store-scope.ts
  !apps/api/src/modules/core/sites/domain/store-changes.ts
  !apps/api/src/modules/core/sites/domain/store-brief-link.ts
  !apps/api/src/modules/core/sites/domain/preview-rules*
  !apps/api/src/modules/core/sites/domain/own-domain*
  !apps/api/src/modules/core/sites/domain/store-addresses.ts
  !apps/api/src/modules/core/sites/jobs/check-domains.processor.ts
  !apps/api/src/modules/customer/site/features/own-domain/**
  !apps/api/src/modules/admin/sites/features/own-domains/**
  !apps/dashboard/src/modules/site/features/own-domain/**
  !apps/dashboard/src/modules/site/features/design/**
  !apps/dashboard/src/modules/site/shared/designs*
  !apps/dashboard/src/modules/site/design-messages.ts
  !apps/api/src/modules/core/sites/domain/template-grants.ts
  !apps/dashboard/src/modules/site/features/home/**
  !apps/dashboard/src/modules/site/own-domain-messages.ts
  !apps/dashboard/src/modules/site/shared/own-domain.service.ts
  !apps/admin/src/modules/sites/features/store-domain/**
  !apps/api/src/modules/core/sites/domain/sites-cache*
  !apps/api/src/modules/core/sites/domain/store-moderation.ts
  !apps/api/src/modules/core/sites/domain/store-reports.ts
  !apps/api/src/modules/core/sites/domain/moderation.dto.ts
  !apps/api/src/modules/core/sites/domain/list-cursor.ts
  !apps/api/src/modules/core/sites/domain/site.dto.ts
  !apps/api/src/modules/core/sites/domain/site-editor.dto.ts
  !apps/api/src/modules/core/sites/domain/site-fill*
  !apps/api/src/modules/core/sites/domain/drawn-picture*
  !apps/api/src/modules/core/sites/domain/store-picture*
  !apps/api/src/modules/core/sites/domain/public-picture-rules*
  !apps/api/src/modules/core/sites/jobs/sync-pictures.processor.ts
  !apps/api/src/modules/core/sites/jobs/fill-site.processor.ts
  !apps/api/src/modules/core/sites/sites.jobs.module.ts
  !apps/api/src/modules/customer/site/features/site-fill/**
  !apps/api/src/modules/customer/site/features/site-editor/**
  !apps/dashboard/src/modules/site/features/editor/**
  !apps/api/src/modules/core/sites/domain/site-rules.ts
  !apps/api/src/modules/core/sites/domain/site-templates*
  !apps/api/src/modules/customer/site/features/site-templates/**
  !apps/dashboard/src/modules/site/features/templates/**
  !apps/dashboard/src/modules/site/template-messages.ts
  !apps/dashboard/src/modules/site/shared/use-preview-frame.ts
  !apps/api/src/modules/core/sites/domain/site-content.ts
  !apps/api/src/modules/customer/site/features/store-pages/**
  !apps/api/src/modules/admin/sites/features/page-numbers/**
  !apps/api/src/modules/admin/sites/features/inbox-numbers/**
  !apps/dashboard/src/modules/site/features/page-editor/**
  !apps/dashboard/src/modules/site/features/pages/**
  !apps/dashboard/src/modules/site/shared/page-state.ts
  !apps/dashboard/src/modules/site/shared/pages-queries.ts
  !apps/dashboard/src/modules/site/shared/pages.service.ts
  !apps/dashboard/src/modules/site/pages-messages.ts
  !apps/api/src/modules/core/sites/domain/store-sites.ts
  !apps/api/src/modules/admin/sites/features/stores/**
  !apps/api/src/modules/admin/sites/features/store-reports/**
  !apps/admin/src/modules/sites/routes.tsx
  !apps/admin/src/modules/sites/shared/store-labels.ts
  !apps/admin/src/modules/sites/features/stores/**
  !apps/admin/src/modules/sites/features/store-reports/**
  !apps/admin/src/modules/sites/features/moderate-store/**
  !apps/api/src/modules/customer/site/features/preview/**
  !apps/api/src/modules/customer/site/features/publish/**
  !apps/dashboard/src/modules/site/features/preview/**
  !apps/dashboard/src/modules/site/features/publish/**
  apps/api/src/modules/customer/site/**
  apps/api/src/modules/admin/sites/**
  apps/api/test/integration/store.int-spec.ts
  apps/dashboard/src/modules/site/**
  apps/admin/src/modules/sites/**
  !apps/admin/src/modules/sites/features/shopper-request/**
  !apps/api/src/modules/core/sites/domain/store-contact-changes.ts
  !apps/api/src/modules/core/sites/domain/store-order-numbers.ts
uses:
  core/entitlements: the plan's one answer about a workspace's website, and staff giving one
  core/flags: `sites` closes the website area
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is, for the log
  core/team: the team is told the look of the store's template, for the pictures it makes (`StoreLooks`)
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/sites/domain/stores.ts`. Stores (docs/features/sites/store.md): every workspace has one. Here are its facts and its address, the state the plan puts it in, and the scope a storefront request acts for.

**`apps/admin/src/modules/sites/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the sites module. Other code imports only from here. |

**`apps/admin/src/modules/sites/features/`**

| File | What it is for |
| --- | --- |
| `account-websites/account-websites.section.tsx` | An account's workspaces with their websites and stores, on its admin page (sites/store.md): each store's address and state, and giving one workspace a website or taking it back. |
| `account-websites/give-website.dialog.tsx` | Gives one workspace a website beyond what its plan covers (`given`), or takes a given one back, with a reason for the audit record. UI only; see useGiveWebsite. |
| `account-websites/give-website.schema.ts` | Pure rules, the same as the API's `GiveWebsiteDto`: a reason of 3 to 500 characters. |
| `account-websites/use-give-website.ts` | Giving one workspace a website, or taking a given one back: it decides whether a store is public, so it waits for the API (not optimistic). |

**`apps/admin/src/modules/sites/shared/`**

| File | What it is for |
| --- | --- |
| `sites-queries.ts` | The sites module's reads with their cache keys. |
| `sites.service.ts` | API calls of the sites module. Hooks and queries call these, never `api` directly. |

**`apps/api/src/modules/admin/sites/`**

| File | What it is for |
| --- | --- |
| `sites.module.ts` | Staff routes for stores (docs/features/sites/store.md, abuse-controls.md, messages.md). |

**`apps/api/src/modules/admin/sites/features/`**

| File | What it is for |
| --- | --- |
| `account-websites/account-websites.controller.ts` | One account's workspaces with their websites and stores, on its admin page (docs/features/sites/store.md): staff see each store's state, and give one workspace a website beyond what its plan covers or take it back. |

**`apps/api/src/modules/core/sites/`**

| File | What it is for |
| --- | --- |
| `retention.ts` | Stores (docs/features/sites/README.md). |
| `sites.module.ts` | Public surface for other modules (they import only this file). |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `errors.ts` | The refusals of a store's own routes, each with its `errorCode` (docs/features/sites/store.md). |  |
| `site-film-placing.ts` | Puts a film the fill action asked for in its place as soon as it is made (docs/features/sites/ fill.md, "The film"): on a store that is a draft and still in that template it is approved by itself and saved. |  |
| `site-look.ts` | Tells the team what a workspace's store looks like (docs/features/sites/templates.md, The look): the look of the template the store is drawn with, in the template's own words. |  |
| `site-on-facts.ts` | What the store itself gives to be written on a picture or a video (docs/features/ai-media.md, What goes on): its address while it is public (the one `Stores` answers, from `StoreAddresses`; a draft's address leads nowhere, so it is none), and the number it takes orders on (its own, else the business's WhatsApp: `StoreOrderNumbers`). |  |
| `site-video-rules.ts` | The template's films, asked of the Videographer by the fill action (docs/features/sites/fill.md, "The film"). Pure: no database, no clock. |  |
| `site-videos.ts` | The films a template is drawn around (docs/features/sites/fill.md, "The film"): the fill action asks the Videographer for each, from the template's own plan and the photos of the store's product, through the one ask every video goes through. |  |
| `sites.dto.ts` | What the API says about a store: to the sites app, the two facts the request path needs; to the dashboard, its facts, its state and whether it may be published. |  |
| `sites.events.ts` | Log event names for stores (backend-logging skill). Ids, the slug and the store's own hostname only. |  |
| `slug-rules.ts` | A store's slug is the first label of its host, so it is a DNS label: lowercase letters, digits and single hyphens between them, 63 characters at most. |  |
| `store-product-photos.ts` | The product's own photos, for what the fill action has made from them (docs/features/sites/fill.md, "The film"). |  |
| `store-state-rules.ts` | A store's state and whether it may be published (docs/features/sites/store.md): computed from the store's own fields and what `Entitlements.website` answers about its workspace, in this one place. Nothing stores a state. |  |
| `stores.ts` | Stores (docs/features/sites/store.md): every workspace has one. Here are its facts and its address, the state the plan puts it in, and the scope a storefront request acts for. | `Store`, `StoreSlugHold` |

**`apps/api/src/modules/customer/site/`**

| File | What it is for |
| --- | --- |
| `site.module.ts` | Dashboard routes for a workspace's store (docs/features/sites/store.md). |

**`apps/api/src/modules/customer/site/features/`**

| File | What it is for |
| --- | --- |
| `store/store.controller.ts` | A workspace's store in the dashboard (docs/features/sites/store.md). Anyone who can open the workspace reads it; the account's owner and admins set it up and change its facts. |

**`apps/dashboard/src/modules/site/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the site module. Other code imports only from here. |
| `messages.ts` | Site module strings (`site.*`): a workspace's website. Arabic copy needs native review before launch. |
| `routes.tsx` | The dashboard's website page, at `/w/$workspaceId/website` (sites/store.md, Routes). |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `store/store-form.tsx` | The store's address and languages. `onClose` is given once the store is set up: the form then has Cancel, and closes after saving. |
| `store/store.page.tsx` | A workspace's website (sites/store.md): the store's address and languages, its state, and what stands between it and being public. |
| `store/store.schema.ts` | The store form's rules: its address and languages (every store is in Egypt). |
| `store/use-store.ts` | The website page's data and its one form. No markup. |

**`apps/dashboard/src/modules/site/shared/`**

| File | What it is for |
| --- | --- |
| `editor-bar.tsx` | The parts of the one bar both editors have (sites/editor.md, "The screen"; sites/custom-pages.md, "The editor"). UI only. |
| `site-queries.ts` | The site module's reads with their cache keys. |
| `site.service.ts` | API calls of the site module. Hooks and queries call these, never `api` directly. |
| `store-frame.tsx` | A page of the store's real preview, in a small frame (ai-and-chat.md, Reviewing in the chat): to look at and scroll, as on a phone. It may run its own scripts and nothing more: it cannot move this window. |
| `template.ts` | The store's template as the site's editors work with it, and the languages' names. |
| `use-fill-cost.ts` | What a run may take, before it is asked for. |
| `video-picker.tsx` | One of the videos the team made for the workspace, chosen for a place in the store (docs/features/videos.md, "On the store"): a template's video setting, or a custom page's video block. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | who the acting person is, for the log | `AuthenticatedUser`, `CurrentUser` |
| `core/entitlements` | the plan's one answer about a workspace's website, and staff giving one | `Entitlements`, `WorkspaceWebsite` |
| `core/flags` | `sites` closes the website area | `FeatureFlags` |
| `core/team` | the team is told the look of the store's template, for the pictures it makes (`StoreLooks`) | `MadeVideo`, `MadeVideos`, `PutOn`, `StoreLooks`, `Tasks`, `VideoAsk`, `VideoWork` |

**Tests**

- `apps/admin/src/modules/sites/features/account-websites/account-websites.section.test.tsx`
- `apps/api/src/modules/core/sites/domain/site-video-rules.spec.ts`
- `apps/api/src/modules/core/sites/domain/slug-rules.spec.ts`
- `apps/api/src/modules/core/sites/domain/store-state-rules.spec.ts`
- `apps/api/test/integration/store.int-spec.ts`
- `apps/dashboard/src/modules/site/features/store/store.page.test.tsx`
- `apps/dashboard/src/modules/site/features/store/store.schema.test.ts`
- `apps/dashboard/src/modules/site/shared/video-picker.test.ts`
- `apps/dashboard/src/modules/site/shared/video-picker.test.tsx`
<!-- /code-map -->
