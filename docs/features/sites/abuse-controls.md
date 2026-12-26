# Abuse controls

**Status:** built 2026-12-19 (plan 10, stage 4b). The footer and the report page take the store's colours and corners; they stay the platform's own, drawn by no template.
**Apps:** api, sites, admin, dashboard
**Flag:** none of its own. `storefront` ([publishing.md](publishing.md)) is the switch for all stores at once; suspension is the switch for one.

## What it is

Stores are public with no review, so staff need to see them and to stop one. Every store's page carries a way for a visitor to report it; staff read the reports, suspend a store that breaks the rules, and take back an address that imitates a name that is someone else's.

## Flow

```mermaid
sequenceDiagram
  participant V as Visitor
  participant S as sites
  participant A as API
  participant T as Staff (admin)
  participant O as Owner
  V->>S: "Report this store" (footer of every page)
  S->>A: POST /v1/storefront/store/reports (for the host's store)
  T->>A: reads open reports, the stores list
  T->>A: suspend, with a reason
  A->>A: suspended_at, audit
  A->>S: /api/revalidate
  A-->>O: email: suspended (never why)
  V->>S: the store's address
  S-->>V: 404 "no store at this address"
  T->>A: closes the report
```

## Rules

**Suspension** (owner, 2026-12-19).

- A suspended store is **gone for visitors**: its address answers "no store at this address" (404), not "unavailable", and its preview link stops working, or the store would go on being shown through it.
- What the store was is kept (published or a draft, its address, everything in it). Lifting the suspension puts it back exactly as it was.
- The owner and admins cannot publish, and are not offered the preview, while it is suspended; the dashboard says the store is suspended.
- Suspending what is suspended, or lifting what is not, changes nothing: no audit event and no email.

**Taking an address back** (owner, 2026-12-19). For an address that imitates someone else's name.

- The address is **blocked for everyone, with no time limit**, and leads nowhere: no redirect, and no hold for the account that had it.
- The store becomes a **draft on a generated address** (`store-` and ten random characters). Its owner chooses another address and publishes again.
- A blocked address reads as "reserved" to anyone who tries it, the same answer as a reserved word: it does not say that it was taken from someone.
- There is no way to unblock an address in the admin. It is a row in `blocked_slugs`.

**Every staff change** has a reason of 3 to 500 characters, kept in the audit trail (`store.suspended`, `store.restored`, `store.address_taken_back`, the store as the target). The owner is emailed that it happened, in their language, **never why**: the reason stays with staff. The sites app is told at once, as for a publish.

**Reports** (owner, 2026-12-19).

- Sent from the store's own pages, about the store the host leads to: the store is never named in what the visitor sends.
- One of five reasons (scam or fraud; illegal or dangerous products; counterfeit or copies a brand; offensive or harmful content; something else), a note of up to `REPORT_NOTE_MAX` characters and an optional email.
- **The store never sees its reports**, and nothing in the dashboard says that one exists.
- One visitor can send 5 reports about one store in an hour; another visitor, and another store, have their own count.
- Staff close a report when they are done with it (`store_report.closed`). A report does nothing by itself: no number of reports suspends a store.
- **The reporter's email is deleted 90 days after the report is closed** (retention rule `sites.report_contact`). The report itself is kept. An open report keeps the email.
- What a visitor wrote is content: logs hold ids and the reason only.

**The footer no store can remove.**

- "Report this store" and "Powered by Orvistra" are on every page of every store, drawn by the store's layout outside what a template draws. A template or a merchant setting never reaches them.
- In the language of the page they are on, with its direction (the store's default language at the root of its address, the other under its code). The store's languages reach the sites app in the answer that says which store a request is for.
- The same footer carries the way to the shopper's account in the store ([shopper-accounts.md](../commerce/shopper-accounts.md)), the platform's too. In a preview and in a template's sample store the footer is there with no links: nothing is sent from either.

**The list staff read.**

- Every store that has an address, the last changed first, so a store just published or set up is at the top: this is how staff see new stores with no review step.
- A store's state there is the same computed state as everywhere ([store.md](store.md)). The numbers count from what stores keep: a published store that is unavailable because of its plan counts as published.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| sites | `https://<slug>.<stores domain>/report` | anyone | the store's own answer (404, 503) when it is not public |
| admin | `/stores` (`filter`, `q`) | staff admins | editors are sent to the CMS |
| admin | `/store-reports` (`status`) | staff admins | the same |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `POST /v1/storefront/store/reports` | `storefront_reportStore` | the sites app (internal key), for one store |
| `GET /v1/admin/stores` | `stores_list` | staff admins |
| `GET /v1/admin/stores/numbers` | `stores_numbers` | staff admins |
| `PUT /v1/admin/stores/{storeId}/suspension` | `stores_suspend` | staff admins |
| `POST /v1/admin/stores/{storeId}/address/take-back` | `stores_takeBackAddress` | staff admins |
| `GET /v1/admin/store-reports` | `storeReports_list` | staff admins |
| `POST /v1/admin/store-reports/{reportId}/close` | `storeReports_close` | staff admins |
| sites: `POST https://<slug>.<stores domain>/api/reports` | — | a visitor's browser, on the store's own host |

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Report this store | a store's `/report` | sites `/api/reports` → `storefront_reportStore` | the button is busy | a thank-you in place of the form; a missing reason or a wrong email under its field before anything is sent; "try again later" on the limit; a failure keeps what was typed |
| Suspend, Lift suspension | admin, Stores (and Suspend from a report) | `stores_suspend` | the dialog's button loads; it cannot close | the dialog says it is done and that the owner was emailed; the lists are read again when it closes; a refusal stays in the dialog with the reason typed |
| Take address back | admin, Stores | `stores_takeBackAddress` | the same | the dialog shows the store's new address |
| Close a report | admin, Store reports | `storeReports_close` | the row's button loads; no other report can be closed meanwhile | the report leaves the open list; a failure is said above the table |

None is optimistic: each decides what the public or staff see.

## Later

- Staff cannot unblock an address or write to a reporter from the admin.
- The emails tell the owner to reply to the message; a support address is a launch fact ([legal-questions.md](../../legal-questions.md)).
- A reported store is not looked at by anything automatic. If reports grow past what staff read, sort or group them by store before adding rules that act alone.

## Tests

- API integration (`store-abuse.int-spec.ts`): suspension takes the address and the preview away, the email without the reason, the audit events, lifting it; reports for the request's store only, the per-visitor limit, closing, the email cleared after 90 days; taking an address back and nobody being able to take it; the list, its filters and the numbers; who may call each.
- Sites unit: `report-rules.test.ts`. Sites e2e (`abuse.spec.ts`): the footer in English and Arabic, a report sent and stored for that store, the form in Arabic, a suspended store's address and preview.
- Admin: `stores.page.test.tsx`, `store-reports.page.test.tsx`, `moderate-store.dialog.test.tsx` (loading, failed, empty, the next page, each action running, done and refused), `moderate-store.schema.test.ts`; e2e `stores.spec.ts` (a report read, the store suspended from it, the report closed, the suspension lifted).
- Dashboard: `store.page.test.tsx` (the suspended notice, no preview card).

## Code map

<!-- code-map
start: apps/api/src/modules/core/sites/domain/store-moderation.ts
files:
  apps/api/src/modules/core/sites/domain/store-moderation.ts
  apps/api/src/modules/core/sites/domain/store-reports.ts
  apps/api/src/modules/core/sites/domain/moderation.dto.ts
  apps/api/src/modules/core/sites/domain/list-cursor.ts
  apps/api/src/modules/admin/sites/features/stores/**
  apps/api/src/modules/admin/sites/features/store-reports/**
  apps/api/src/modules/storefront/store/features/report-store/**
  apps/api/test/integration/store-abuse.int-spec.ts
  apps/sites/app/[store]/[lang]/layout.tsx
  apps/sites/app/[store]/[lang]/report/**
  apps/sites/app/[store]/api/reports/**
  apps/sites/components/store-footer.tsx
  apps/sites/components/report-form.tsx
  apps/sites/lib/report-rules.ts
  apps/sites/lib/report-rules.test.ts
  apps/sites/lib/storefront-text.ts
  apps/sites/e2e/abuse.spec.ts
  apps/admin/e2e/stores.spec.ts
  apps/admin/src/modules/sites/routes.tsx
  apps/admin/src/modules/sites/shared/store-labels.ts
  apps/admin/src/modules/sites/features/stores/**
  !apps/admin/src/modules/sites/features/stores/domain-numbers.tsx
  !apps/admin/src/modules/sites/features/stores/inbox-numbers.tsx
  !apps/admin/src/modules/sites/features/stores/page-numbers.tsx
  !apps/admin/src/modules/sites/features/stores/payment-numbers.tsx
  apps/admin/src/modules/sites/features/store-reports/**
  apps/admin/src/modules/sites/features/moderate-store/**
uses:
  core/entitlements: whether a store's workspace has its website, for the state in the list
  core/flags: the storefront switch, for the same state
  core/notifications: the emails that tell the owner
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/sites/domain/store-moderation.ts`. What staff see and do across stores (docs/features/sites/abuse-controls.md): the list with each store's state, the numbers, suspending a store and taking an address back.

**`apps/admin/src/modules/sites/`**

| File | What it is for |
| --- | --- |
| `routes.tsx` | The admin's stores pages: every store, visitors' reports (sites/abuse-controls.md) and shoppers' requests about their data (commerce/shopper-accounts.md). Admins only. |

**`apps/admin/src/modules/sites/features/`**

| File | What it is for |
| --- | --- |
| `moderate-store/moderate-store.dialog.tsx` | Suspends a store, lifts its suspension, or takes its address back, with a reason for the audit record (sites/abuse-controls.md). UI only; see useModerateStore. |
| `moderate-store/moderate-store.schema.ts` | Pure rules, the same as the API's `SuspendStoreDto` and `TakeBackAddressDto`: a reason of 3 to 500 characters. |
| `moderate-store/use-moderate-store.ts` | One of staff's three changes to a store. Each decides what the public sees, so it waits for the API (not optimistic). |
| `store-reports/store-reports.page.tsx` | What visitors reported about stores (sites/abuse-controls.md): open reports the oldest first. Staff read each, act on the store if it needs it, and close the report. |
| `store-reports/use-close-report.ts` | Closing a report: staff are done with it. It waits for the API, then the lists and the numbers are read again, so the report leaves the open list. |
| `stores/catalog-numbers.tsx` | The catalog across every store (commerce/catalog.md): counts only, no product is read here. The numbers keep their room while they are read (a dash stands in for each), and a failure has its own way to try again. |
| `stores/checkout-numbers.tsx` | Carts and orders across every store (commerce/checkout.md): counts only, no order is read here. The numbers keep their room while they are read (a dash stands in for each), and a failure has its own way to try again. |
| `stores/draft-numbers.tsx` | The Store manager across every store (commerce/store-manager.md): how many runs made a draft and how many did not in the last 30 days, and what is running or waiting for a person now. Counts only; no draft is read here. |
| `stores/stores.page.tsx` | Every store that has an address, the last changed first, with the numbers above (sites/abuse-controls.md): a store just published is at the top, where staff look. Staff admins only (the route and the API check). |

**`apps/admin/src/modules/sites/shared/`**

| File | What it is for |
| --- | --- |
| `store-labels.ts` | A store's state and a report's reason, as staff read them. A new value fails the type check until it has text. |

**`apps/api/src/modules/admin/sites/features/`**

| File | What it is for |
| --- | --- |
| `store-reports/store-reports.controller.ts` | Visitors' reports about stores, for staff to read and close (docs/features/sites/abuse-controls.md). Staff admins. |
| `stores/stores.controller.ts` | Every store, for staff (docs/features/sites/abuse-controls.md): the list with each store's state, the numbers, suspending one and taking an address back. Staff admins. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `list-cursor.ts` | A list's place, by a time and an id (newest first): what `nextCursor` holds. Pure. |  |
| `moderation.dto.ts` | What staff see and send about stores (docs/features/sites/abuse-controls.md), and what a visitor sends to report one. |  |
| `store-moderation.ts` | What staff see and do across stores (docs/features/sites/abuse-controls.md): the list with each store's state, the numbers, suspending a store and taking an address back. | `BlockedSlug`, `Store`, `StoreSlugHold` |
| `store-reports.ts` | Visitors' reports about a store (docs/features/sites/abuse-controls.md): written from the store's own pages, read and closed by staff. The store never sees them. | `StoreReport` |

**`apps/api/src/modules/storefront/store/features/`**

| File | What it is for |
| --- | --- |
| `report-store/report-store.controller.ts` | A visitor reports the store they are looking at (docs/features/sites/abuse-controls.md). |

**`apps/sites/app/[store]/[lang]/`**

| File | What it is for |
| --- | --- |
| `layout.tsx` | Around every page of a store: the document in the page's language and the store's look, and the platform's own footer and, when the store has it on, its chat bubble, which no template draws and none can remove (docs/features/sites/abuse-controls.md). |

**`apps/sites/app/[store]/[lang]/report/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | Where a visitor reports the store (docs/features/sites/abuse-controls.md), reached from the footer of every page. In the store's language and colours; the platform's own page, drawn by no template. |

**`apps/sites/app/[store]/api/reports/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A visitor's report about this store, sent on to the API (docs/features/sites/abuse-controls.md). |

**`apps/sites/components/`**

| File | What it is for |
| --- | --- |
| `report-form.tsx` | The report form (docs/features/sites/abuse-controls.md). It talks only to its own host (`/api/reports`); the sites app sends the report on. |
| `store-footer.tsx` | The foot of every page of a store (docs/features/sites/abuse-controls.md): the way to report the store, and whose platform it runs on. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `report-rules.ts` | What a visitor's report holds (docs/features/sites/abuse-controls.md), checked before it is sent so the person sees what is wrong at once. It mirrors the API's `CreateStoreReportDto`, which still decides. |
| `storefront-text.ts` | The platform's own text on a store's pages, in the store's language (`storefront.*` in `@orvistra/i18n`). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/entitlements` | whether a store's workspace has its website, for the state in the list | `Entitlements` |
| `core/flags` | the storefront switch, for the same state | `FeatureFlags` |
| `core/notifications` | the emails that tell the owner | `EmailTemplate`, `Notifications` |

**Tests**

- `apps/admin/e2e/stores.spec.ts`
- `apps/admin/src/modules/sites/features/moderate-store/moderate-store.dialog.test.tsx`
- `apps/admin/src/modules/sites/features/moderate-store/moderate-store.schema.test.ts`
- `apps/admin/src/modules/sites/features/store-reports/store-reports.page.test.tsx`
- `apps/admin/src/modules/sites/features/stores/stores.page.test.tsx`
- `apps/api/test/integration/store-abuse.int-spec.ts`
- `apps/sites/e2e/abuse.spec.ts`
- `apps/sites/lib/report-rules.test.ts`
<!-- /code-map -->
