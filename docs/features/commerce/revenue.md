# The revenue report

**Status:** built (plan 10, stage 21).

Depends on [tracked links](tracked-links.md), [running a store's orders](orders.md) and [the sales page](sales.md).

## What it is

What each campaign and channel sold: orders, money received, delivered and paid, visits, and how many orders were refused at delivery. For a channel whose posts carry links, the same by post.

## Flow

```mermaid
flowchart LR
    website[Order on the website] --> known{Which source is known?}
    chat[Order through WhatsApp] --> known
    known -- a tracked link --> link[Its campaign, channel and post]
    known -- a search engine --> search[Search]
    known -- none --> direct[Direct]
    typed[Order typed in] --> word[Typed: the campaign and channel the merchant said]
    link --> report[The report: every order in one line]
    search --> report
    direct --> report
    word --> report
    cost[A campaign's cost, typed] --> report
```

## Rules

**Who.** The owner and admins only.

**Which money.** The same orders, periods and sums as the [sales page](sales.md): both use `sales-sql.ts`, so they always agree. Received is the orders placed in the period, delivered and paid are by when they were delivered and paid. An order that was cancelled, declined, refused at delivery or returned is never a sale. An order edited after placing counts at its total now.

**Every order is in one line.** The campaigns' lines and those outside a campaign add up to the store's totals. An order with no known source, or from before sources were kept, is `direct`.

**Typed sales** (owner, 2026-12-20). An order the merchant types in may say the channel and campaign it came from. That is the merchant's word: it has a line of its own labelled as typed, and is never in what a campaign's links brought or in its return. To remove one, cancel the order.

**A campaign's cost** (owner, 2026-12-20). The owner or an admin types what a campaign cost, for all of it; leaving it empty takes it away, and each change is audited. Only then is a return shown: what the campaign's links brought since it started, whatever the period, for each pound of its cost. A campaign with a cost is listed also when nothing came of it.

**Posts.** A sale by a link that is not a post's (a bio, most Instagram and TikTok sales) says "post not known", never a guess.

**Visits** are an estimate, and the page says so. Orders per visit can pass 100%: an order counts for a visit up to 7 days before it. Typed sales have no visits.

**Refused at delivery** is a share of the period's orders that reached the shopper: delivered, returned later or refused.

**A deleted campaign** keeps its sales under its name. Its cost is deleted with it.

**On its own page** (owner, 2026-12-20). Reach and likes stay on Analytics.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/revenue` | owner and admins | signed out: `/sign-in`, and back after. Another workspace: `/`. `sites` off: the page says the store area is closed. No store address yet: a line saying so, with the way to the website page. A member: the menu does not show them the link, and the address answers `forbidden`, said as a failure |

The admin's store numbers (`/stores`) count the campaigns with a cost.

### API

| Method and path | Operation | Who | What |
| --- | --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/revenue?period=&first=&last=` | `sales_revenue` | owner, admin | the report for a period |
| `PUT /v1/workspaces/{workspaceId}/revenue/campaigns/{campaignId}/cost` | `sales_setCampaignCost` | owner, admin | what a campaign cost; `null` takes it away |

## Actions

All on the revenue page, for the owner and admins. Nothing is optimistic.

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Pick a period or a range | the select and the date pickers in the page's header, as on the sales page | `sales_revenue` | the first time, the page's loader; after that the last period's numbers stay until the new ones come | the totals, the sources, each campaign's lines and the lines outside a campaign. Nothing sold and no cost: a line saying so, with the way to the store's links. A failure with Try again |
| Say what a campaign cost | "Add its cost" or "Change its cost" beside a campaign that still exists, a dialog with one amount | `sales_setCampaignCost` | "Save" loads | the dialog closes and the report is read again, with the return. An amount that is not one is said under the field before anything is sent; `validation_failed` under the field, `not_found` (the campaign deleted since) or `forbidden` above the buttons |
| Take a cost away | the same dialog, the amount left empty | `sales_setCampaignCost` with `null` | the same | the campaign says it has no cost, and no return |
| Open a channel's posts | the button on a line whose channel has posts | none | none | that line's posts, and "post not known" |
| Open a campaign | a campaign's title | none: a link to `/w/$workspaceId/campaigns/$campaignId` | none | the campaign's page; a deleted campaign's title is no link |

```mermaid
flowchart TD
    P["/w/id/revenue"] -- a period or a range --> R[sales_revenue]
    R --> P
    P -- "Add or change its cost" --> D[Dialog: the amount]
    D -- sales_setCampaignCost --> P
    D -- Cancel --> P
    P -- "a campaign's title" --> C["/w/id/campaigns/campaignId"]
    P -- "nothing sold: the store's links" --> L["/w/id/channels"]
```

## Data

`campaign_costs`, `orders.typed_campaign_id`, `orders.typed_campaign_title`, `orders.typed_channel` (`apps/api/prisma/schema/orders.prisma`). The report itself is stored nowhere: it is worked out on each read.

## Tests

- API unit: `revenue-rules.spec.ts` (campaigns, channels and posts, the lines adding up, shares, the return).
- API integration: `revenue.int-spec.ts` (each channel against the sales page, a returned order, typed sales, posts, costs, who may read, the steps to an order).
- Dashboard: `revenue.page.test.tsx`; end to end in `orders.spec.ts`.

## Code map

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/revenue.ts
files:
  apps/api/src/modules/core/commerce/domain/revenue.ts
  apps/api/src/modules/core/commerce/domain/revenue.dto.ts
  apps/api/src/modules/core/commerce/domain/revenue-rules.ts
  apps/api/src/modules/core/commerce/domain/revenue-rules.spec.ts
  apps/api/src/modules/core/commerce/domain/sales-sql.ts
  apps/api/src/modules/customer/catalog/features/revenue/**
  apps/api/test/integration/revenue.int-spec.ts
  apps/dashboard/src/modules/catalog/features/revenue/**
  apps/dashboard/src/modules/catalog/revenue-messages.ts
uses:
  core/sites: whether the workspace's store area is open
  core/accounts: who is an owner or admin of the workspace
  core/auth: the person who types a cost
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/revenue.ts`. The revenue report (docs/features/commerce/revenue.md): a store's money per campaign and channel, worked out on each read from the orders and the counts per source.

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `revenue-rules.ts` | The revenue report's rules (docs/features/commerce/revenue.md): what the orders and visits of a period add up to, per campaign and channel. Each order is in exactly one line, so the lines add up to the store's total. |  |
| `revenue.dto.ts` | What the revenue report reads and takes (docs/features/commerce/revenue.md). The owner's and admins' alone. |  |
| `revenue.ts` | The revenue report (docs/features/commerce/revenue.md): a store's money per campaign and channel, worked out on each read from the orders and the counts per source. | `CampaignCost` |
| `sales-sql.ts` | The pieces of SQL a store's numbers are counted with, on orders named `o`: shared by the sales page (sales.md) and the revenue report (revenue.md), so both count the same orders the same way. |  |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `revenue/revenue.controller.ts` | A store's revenue per campaign and channel (docs/features/commerce/revenue.md): the owner's and admins' alone. |

**`apps/dashboard/src/modules/catalog/`**

| File | What it is for |
| --- | --- |
| `revenue-messages.ts` | Strings of the revenue report (`revenue.*`). Arabic copy needs native review before launch. |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `revenue/cost.dialog.tsx` | What a campaign cost, typed by the owner or an admin (commerce/revenue.md). UI only; see useCostForm. |
| `revenue/cost.schema.ts` | What a campaign cost. It mirrors the API's `SetCampaignCostDto` (more than nothing, up to MONEY_MAX); the API checks again. |
| `revenue/lines.table.tsx` | The report's lines: a row per channel, search, direct or typed sales; a channel's posts open under it. UI only. |
| `revenue/revenue.page.tsx` | What each campaign and channel sold (commerce/revenue.md), for the owner and admins. Every number is the API's, and typed sales are always said to be typed. |
| `revenue/use-revenue.ts` | The revenue report for the period picked, and which campaign's cost is being typed. No markup. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is an owner or admin of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | the person who types a cost | `AuthenticatedUser`, `CurrentUser` |
| `core/sites` | whether the workspace's store area is open | `Stores` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/revenue-rules.spec.ts`
- `apps/api/test/integration/revenue.int-spec.ts`
- `apps/dashboard/src/modules/catalog/features/revenue/revenue.page.test.tsx`
<!-- /code-map -->
