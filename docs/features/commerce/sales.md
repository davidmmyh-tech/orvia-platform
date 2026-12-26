# The sales page and a store's visits

**Status:** built (plan 10, stage 16).

Depends on [running a store's orders](orders.md) and [the request path](../sites/request-path.md) (where a visit is seen).

## What it is

A store's numbers for a period the merchant picks, each beside the same period just before it: money, orders, how orders end, how long each step takes, products, stock, shoppers, what waits, and visits.

## Flow

```mermaid
sequenceDiagram
    participant V as visitor
    participant S as sites app
    participant A as API
    participant R as Redis
    participant W as worker
    participant D as Postgres
    V->>S: a store's page
    S-->>V: the page
    S->>A: POST /v1/storefront/visits (the kind of page, whether from outside)
    A->>R: the store's hour, counted
    W->>R: every 10 minutes: the finished hours
    W->>D: into the store's day
    Note over A: the sales page reads the days, and the hours not rolled up yet
```

## Rules

**Who** (owner, 2026-12-20). Everyone in the workspace sees the page; a member gets every number but money (each is null), the owner and admins all of it.

**Periods.** Today, the last 7 days, the last 30, this month, or a range of up to 366 days that stops at today. The period before has as many days. Days are the store's: Cairo's time zone, since every store is in Egypt (`storeTimeZone(STORE_COUNTRY)`, from the one list in `@orvistra/templates` which the store's order page reads too; decided 2026-12-20, one country since plan 14).

**What counts.** An order that ended badly (cancelled, declined, refused, returned) is never a sale, nor is one still waiting for its online payment (`NOT_SOLD`). Received money is the orders placed in the period; delivered and paid are by when they were delivered and paid. What the merchant keeps is the lines' totals less their cost, for the lines that have a cost, less what discounts took off those orders; the lines with none are counted and left out. Everything is counted on each read, from the period's rows.

**Visits** (owner, 2026-12-20: "visits now, links in 20").

- A visit is a page of a public store reached from outside the store (the page it came from is on another host, or not said). Every page a person sees is a view.
- Nothing about the person is sent or kept: no address, no id. The one cookie says the source they came by, never who ([tracked links](tracked-links.md)). The count is an estimate.
- Robots, link previews, prefetches, a store's calls and pictures, a preview, and a page that does not exist are not counted.
- The sites app reports after the page is sent; a lost count is not tried again. The report carries the shopper's address only for the rate limit.
- Counts sit in the Redis that never evicts, per store and UTC hour; the worker rolls each finished hour into the store's day every 10 minutes (the `store-visits` queue). An hour the worker never took expires after 3 days. Days are kept 800 days.
- The page shows visits, views, the share of visits that ordered, and the kinds of page visits started on. What each source's visitors did is counted beside them ([tracked links](tracked-links.md)) and shown per campaign and channel in [the revenue report](revenue.md).
- The way to an order: product pages seen, adds to a cart, checkouts opened, orders. These are how many times, not how many people. Beside them, the carts left now: with something in them and untouched for 24 hours (a cart is kept 30 days).

**Searches that found nothing** (owner, 2026-12-20). The page lists the words shoppers searched for in the store and did not find, so the merchant knows what is asked for.

- Only words searched at least `MISSED_SEARCH_MIN` (3) times in the period, the 10 most searched.
- Only a person's search of the whole store, in a public store: never a robot's, a preview's or a narrowed list's.
- Nothing about who searched is kept. The same visitor's same words count once an hour; a hash that expires after that hour does it, in the cache Redis.
- **What may be about a person is never kept** (`countedWords`): more than 4 digits in any writing, an email, an address, more than 4 words or 40 letters.
- At most 300 different words a day for a store. Words are kept 90 days, so an older period shows none.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/sales` | anyone in the workspace; money: owner and admins | signed out: `/sign-in`, and back after. Another workspace: `/`. `sites` off: the page says the store area is closed. No store address yet: a line saying so, with the way to the website page. A member sees every number but money, and a note that money is the owner's and admins' |

### API

| Method and path | Operation | Who | What |
| --- | --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/sales?period=&first=&last=` | `sales_get` | member (money: owner, admin) | the period's numbers |
| `POST /v1/storefront/visits` | `storefront_countVisit` | the sites app | count a page seen |
| `POST /v1/storefront/missed-searches` | `storefront_countMissedSearch` | the sites app | count a search that found nothing |

## Actions

The page only reads. Nothing is optimistic.

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Pick a period | the select in the page's header: today, 7 days, 30 days (the first shown), this month, a range | `sales_get` | the first time, the page's loader; after that the last period's numbers stay until the new ones come | each number beside the period before, and the days they are of. A failure with Try again |
| Pick a range | two date pickers shown with "a range"; each bounds the other | `sales_get` with `first` and `last`, only once both days make sense | the same | the same. A range that makes no sense is said under the header and nothing is asked, so `validation_failed` (`last`, `invalid_range`) is not met |

A visitor does nothing to be counted: the sites app reports the page after it is sent (`storefront_countVisit`, `storefront_countMissedSearch`), and a failure there is never shown.

## Data

`store_visit_days` and `store_missed_searches` (`apps/api/prisma/schema/orders.prisma`), and the hours in Redis under `visits:{storeId}:{hour}`.

## Tests

- API unit: `sales-rules.spec.ts` (the store's days, the periods, shares), `missed-search-rules.spec.ts` (which words are kept).
- API integration: `orders.int-spec.ts` (the period's numbers beside the period before, ends, products, visits rolled up and not yet, a member's view).
- Sites: `visit-rules.test.ts` (the kinds of page, a visit against a move inside the store, what is not counted).

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/sales.ts
files:
  apps/api/src/modules/core/commerce/domain/sales.ts
  apps/api/src/modules/core/commerce/domain/sales.dto.ts
  apps/api/src/modules/core/commerce/domain/sales-rules.ts
  apps/api/src/modules/core/commerce/domain/sales-rules.spec.ts
  apps/api/src/modules/core/commerce/domain/store-visits.ts
  apps/api/src/modules/core/commerce/domain/missed-search*
  apps/api/src/modules/core/commerce/jobs/roll-up-visits.processor.ts
  apps/api/src/modules/customer/catalog/features/sales/**
  apps/api/src/modules/storefront/catalog/features/visits/**
  apps/api/src/modules/storefront/catalog/features/missed-searches/**
  packages/templates/src/kit/visits.ts
  apps/sites/lib/visit-rules.ts
  apps/sites/lib/visit-rules.test.ts
  apps/sites/lib/visits.ts
  packages/templates/src/kit/time-zone.ts
  apps/dashboard/src/modules/catalog/features/sales/**
  apps/dashboard/src/modules/catalog/shared/numbers.tsx
  apps/dashboard/src/modules/catalog/shared/period-view.ts
  apps/dashboard/src/modules/catalog/shared/period-view.test.ts
  apps/dashboard/src/modules/catalog/shared/use-period.ts
uses:
  core/sites: the request's store, and whether the workspace's store area is open
  core/accounts: who is a member of the workspace, and with which role
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/sales.ts`. A store's sales page (docs/features/commerce/sales.md): every number worked out here, from the orders and the visits, in the store's time zone and currency, for the period a person picks and the one before it.

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `missed-search-rules.ts` | Which searched words are counted when a store's search finds nothing (docs/features/commerce/sales.md, Searches that found nothing). Pure. |  |
| `missed-searches.ts` | What a store's shoppers searched for and did not find (docs/features/commerce/sales.md): the words and how many times a day, never who. Words that may name a person are not counted at all. |  |
| `sales-rules.ts` | The sales page's rules (docs/features/commerce/sales.md): the store's days, the period a person picks and the one before it, and the kinds of page a visit can start on. Pure: no database, no clock of its own. |  |
| `sales.dto.ts` | What the sales page reads (docs/features/commerce/sales.md). Money is null for a member: only the owner and admins see it. |  |
| `sales.ts` | A store's sales page (docs/features/commerce/sales.md): every number worked out here, from the orders and the visits, in the store's time zone and currency, for the period a person picks and the one before it. |  |
| `store-visits.ts` | A store's visits (docs/features/commerce/sales.md), with nothing about a person: no address, no id. | `StoreVisitDay` |

**`apps/api/src/modules/core/commerce/jobs/`**

| File | What it is for |
| --- | --- |
| `roll-up-visits.processor.ts` | Every few minutes: the stores' finished hours of visits go into their days (docs/features/commerce/sales.md). One round at a time. |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `sales/sales.controller.ts` | A store's sales page and its shoppers (docs/features/commerce/sales.md). Everyone in the workspace reads the sales page; money is in it only for the owner and admins. |

**`apps/api/src/modules/storefront/catalog/features/`**

| File | What it is for |
| --- | --- |
| `missed-searches/missed-searches.controller.ts` | Counting a search that found nothing, for the stores app (docs/features/commerce/sales.md). |
| `visits/visits.controller.ts` | Counting a store's visits, for the stores app (docs/features/commerce/sales.md). |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `sales/sales.page.tsx` | A store's numbers for a period, each beside the period before (commerce/sales.md). Every number is the API's; a member's money numbers are null and their cards are left out. |
| `sales/use-sales.ts` | The sales page's data for the period picked. No markup. |

**`apps/dashboard/src/modules/catalog/shared/`**

| File | What it is for |
| --- | --- |
| `numbers.tsx` | What the pages of a store's numbers share: the period picked, sections, and a number beside the one before. UI only. |
| `period-view.ts` | How a number moved against the period before, for the sales and revenue pages. Pure. |
| `use-period.ts` | The period a numbers page shows (sales, revenue). A range is asked for only once both its days make sense. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `visit-rules.ts` | Whether the page came from the same host: one move inside the store, not a visit. |
| `visits.ts` | Tells the API a person saw a public store's page (docs/features/commerce/sales.md). Called after the page is on its way: a count that fails is lost, never the page. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `time-zone.ts` | The time zone a store's days and times are told in: its country's (commerce/sales.md). UTC where the country has none listed. |
| `visits.ts` | The kinds of page a store's visit can start on (docs/features/commerce/sales.md): what the sites app reports and the API counts. Bounded, so the counters are. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/sites` | the request's store, and whether the workspace's store area is open | `StoreScope`, `Stores` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/missed-search-rules.spec.ts`
- `apps/api/src/modules/core/commerce/domain/sales-rules.spec.ts`
- `apps/dashboard/src/modules/catalog/features/sales/sales.page.test.tsx`
- `apps/dashboard/src/modules/catalog/shared/period-view.test.ts`
- `apps/sites/lib/visit-rules.test.ts`
<!-- /code-map -->
