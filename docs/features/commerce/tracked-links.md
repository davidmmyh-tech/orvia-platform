# Tracked links

**Status:** built (plan 10, stage 20). [The revenue report](revenue.md) is built on it.

Depends on [visits](sales.md), [checkout](checkout.md) and [social publishing](../social-publishing.md).

## What it is

A store's links say which channel, campaign and post a visitor came from, so an order can say it too. The merchant copies one per channel; posts carry their own.

## Flow

```mermaid
sequenceDiagram
    participant W as worker
    participant V as visitor
    participant S as sites app
    participant A as API
    participant D as Postgres
    W->>D: a post is due: its link, made once
    W->>V: the post, with the link in its text
    V->>S: the store's page, ?via=code
    S-->>V: the page, and the touch cookie (7 days)
    S->>A: the visit, with the touch
    V->>S: add to cart, place the order
    S->>A: the same, with the touch
    A->>D: the cart keeps it; the order is credited to it
```

## Rules

**Links.**

- A link is the store's address with `via=` and a random code of ten characters. What it stands for (channel, campaign, post) is a row the API reads; the address tells a visitor nothing.
- There is one per store, channel, campaign and post, made the first time it is needed and the same ever after.
- A link exists only while the store is public. A code of another store, or a made-up one, stands for nothing.

**Posts** (owner, 2026-12-20). When a Facebook or LinkedIn post goes out and its workspace's store is public, the store's addresses in its text become tracked ones; with none in it, the link is added before the hashtags. Its length counts toward the channel's most, before and at sending. Instagram and TikTok texts are not touched, because a link in them cannot be opened: their link goes in the bio, and the order then says the post is not known. Posts already out are not changed.

**The source** (owner, 2026-12-20).

- An order is credited to the last source known within 7 days before it (`TOUCH_DAYS`).
- A newer tracked link, or a visit from a search engine, replaces the last one. Typing the address, or coming from a site we do not know, never erases it.
- With no source known the order is `direct`. An order typed in by the merchant has none, only what the merchant said of it.
- The browser's cookie is asked first, then the cart, which keeps the source it was last filled from: an app's own browser may lose cookies. A guest's cart hands it to their account's cart.
- A deleted campaign leaves its name on its links, so its orders still say it.

**The visitor** (owner, 2026-12-20: "source only, no id"). One cookie on the store's own host, `orvistra_touch`: the link's code or `search`, and when. Read by the server only, for 7 days. No id and nothing about the person, so visitors are not counted apart from visits. A preview and a robot get none. Whether it needs a notice is legal question 8.1, to be checked later (owner, 2026-12-20).

**Counts.** Per source: visits, product pages, adds to a cart and checkout pages, in the store's hour in Redis and rolled into the store's day with the visits. A source is `direct`, `search` or a link the store has, so a flood of made-up codes adds no keys. Orders are counted from the orders themselves, those through chat included. Days are kept 800 days.

**The page stays cacheable:** the proxy reads the code and removes it before the page is looked up.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/channels` (the "store links" card) | anyone in the workspace | signed out: `/sign-in`, and back after. Another workspace: `/`. `sites` off: the card is not shown. A store that is not public: the card says so, with the way to the website page |
| dashboard | `/w/$workspaceId/orders/$orderId` (where the order came from) | anyone in the workspace | as the order's page ([orders.md](orders.md)) |
| sites | any page of a public store with `?via=` | anyone | a code the store does not have: the page as usual, and no source kept |

A scheduled post in the calendar says whether the store's link goes out with it. The admin's stores page (`/stores`) counts the last 7 days' orders from tracked links.

### API

| Method and path | Operation | Who | What |
| --- | --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/store-links?campaignId=` | `sales_storeLinks` | member | the links to copy; `public: false` and none while the store is not public |

The sites app sends the touch in the `x-orvistra-touch` header with a visit, a cart add and an order.

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| See the links | the card on the channels page; anyone in the workspace | `sales_storeLinks` | a line saying the links are loading | one link per channel. A failure with Try again |
| Pick a campaign | the card's select, shown when the workspace has campaigns | `sales_storeLinks` with `campaignId` | the same | that campaign's links, the same each time. `not_found` for a campaign deleted since: the failure with Try again. A list of campaigns that could not be read is said, and the links for no campaign stay |
| Copy a link | "Copy" beside a channel's link | none: the browser's clipboard | none | a line under the links says it is copied, or to copy it by hand when the browser has no clipboard |
| Come by a link | a visitor opens a store's address with `via=` | none of the visitor's: the sites app sets the cookie and sends the source with its next calls | none | the page as usual; an order within 7 days says the source |

## Data

`tracked_links`, `store_source_days`, `orders.source_kind`, `orders.link_id`, `carts.touch` (`apps/api/prisma/schema/orders.prisma`); the hours in Redis under `visits:{storeId}:{hour}`, fields `src:{source}:{count}`.

Social publishing asks for a post's link through `PostLinks`, which `TrackedLinks` adds itself to at start: commerce builds on the team, which builds on social, so social cannot import it.

## Tests

- API unit: `tracked-link-rules.spec.ts` (a link's code), `post-link-rules.spec.ts` (the store's address in a post's text).
- API integration: `tracked-links.int-spec.ts` (one link per channel and the same each time; members, another workspace's campaign, a store that is not public; an order credited to its link, a deleted campaign's name kept; the cart's source for 7 days; a search engine; counts per source; posts on Facebook and LinkedIn with their own link and its length counted).
- Templates: `touch.test.ts`. Sites: `touch-rules.test.ts`; e2e `tracked-links.spec.ts`.
- Dashboard: `store-links.card.test.tsx`, `order-source.card.test.tsx`.

## Code map

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/tracked-links.ts
files:
  apps/api/src/modules/core/commerce/domain/tracked-links.ts
  apps/api/src/modules/core/commerce/domain/tracked-links.dto.ts
  apps/api/src/modules/core/commerce/domain/tracked-link-rules.ts
  apps/api/src/modules/core/commerce/domain/tracked-link-rules.spec.ts
  apps/api/src/modules/core/social/domain/post-links.ts
  apps/api/src/modules/core/social/domain/post-link-rules.ts
  apps/api/src/modules/core/social/domain/post-link-rules.spec.ts
  apps/api/src/modules/customer/catalog/features/links/**
  apps/api/test/integration/tracked-links.int-spec.ts
  packages/templates/src/kit/touch.ts
  packages/templates/src/kit/touch.test.ts
  apps/sites/lib/touch-rules.ts
  apps/sites/lib/touch-rules.test.ts
  apps/sites/e2e/tracked-links.spec.ts
  apps/dashboard/src/modules/channels/features/channels/store-links.card.tsx
  apps/dashboard/src/modules/channels/features/channels/store-links.card.test.tsx
  apps/dashboard/src/modules/channels/features/channels/use-store-links.ts
  apps/dashboard/src/modules/catalog/features/order/order-source.card.tsx
  apps/dashboard/src/modules/catalog/features/order/order-source.card.test.tsx
uses:
  core/sites: the workspace's store, its address and whether it is public
  core/accounts: who is a member of the workspace
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/tracked-links.ts`. A store's tracked links (docs/features/commerce/tracked-links.md): one per channel, campaign and post, made when first needed and the same ever after.

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `tracked-link-rules.ts` | Tracked links' rules (docs/features/commerce/tracked-links.md): a link's code and what makes it one of a kind. Pure. |  |
| `tracked-links.dto.ts` | What the tracked links' routes take and answer (docs/features/commerce/tracked-links.md). |  |
| `tracked-links.ts` | A store's tracked links (docs/features/commerce/tracked-links.md): one per channel, campaign and post, made when first needed and the same ever after. | `TrackedLink` |

**`apps/api/src/modules/core/social/domain/`**

| File | What it is for |
| --- | --- |
| `post-link-rules.ts` | The store's link in a post's text (docs/features/commerce/tracked-links.md). Pure. |
| `post-links.ts` | Where posts get the link to their workspace's store. The store module adds itself at start: it builds on the team, which builds on this module, so this one cannot ask it by name. |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `links/links.controller.ts` | A store's links to copy, one per channel (docs/features/commerce/tracked-links.md). Everyone in the workspace. |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `order/order-source.card.tsx` | Where an order's shopper came from (commerce/tracked-links.md): the channel and campaign of the tracked link they came by, a search engine, or neither known; for an order typed in, what the merchant said. |

**`apps/dashboard/src/modules/channels/features/`**

| File | What it is for |
| --- | --- |
| `channels/store-links.card.tsx` | The store's links to copy (commerce/tracked-links.md): one per channel, for a campaign or for none, so an order says where it came from. Everyone in the workspace. |
| `channels/use-store-links.ts` | The store links' data: the campaign picked, its links, and what became of the last copy. No markup. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `touch-rules.ts` | Whether a page of a search engine's results sent the visitor: its host only, never another of its services. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `touch.ts` | Where a store's visitor came from (docs/features/commerce/tracked-links.md): what a tracked link carries, and the one cookie the store's host keeps for it. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/sites` | the workspace's store, its address and whether it is public | `Stores` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/tracked-link-rules.spec.ts`
- `apps/api/src/modules/core/social/domain/post-link-rules.spec.ts`
- `apps/api/test/integration/tracked-links.int-spec.ts`
- `apps/dashboard/src/modules/catalog/features/order/order-source.card.test.tsx`
- `apps/dashboard/src/modules/channels/features/channels/store-links.card.test.tsx`
- `apps/sites/e2e/tracked-links.spec.ts`
- `apps/sites/lib/touch-rules.test.ts`
- `packages/templates/src/kit/touch.test.ts`
<!-- /code-map -->
