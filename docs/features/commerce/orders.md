# Running a store's orders

**Status:** building (plan 10, stage 16). The API is built; the dashboard's orders pages and the store's order page come next in this stage.

Depends on [cart and checkout](checkout.md) (where an order is placed) and [a store's catalog](catalog.md) (the stock an order takes). Its numbers are on [the sales page](sales.md).

## What it is

The merchant's side of an order: the list of orders with what waits on them, one order with what it can do next, moving it from received to delivered, editing it before it ships, typing one in for a shopper who called, and the shopper told by email at each step.

## Flow

```mermaid
stateDiagram-v2
    [*] --> received: placed, or typed in
    received --> approved: takes the lines from stock
    received --> cancelled
    received --> declined
    approved --> shipped: the courier and its number
    approved --> cancelled: gives the stock back
    shipped --> delivered: a cash order is paid
    shipped --> refused_at_delivery: stock back if the merchant says
    delivered --> returned: stock back if the merchant says
```

## Rules

**Moves** (owner, 2026-12-18 and 2026-12-20).

- Only the arrows above, kept in one table (`order-rules.ts`). Another move answers `order_move_not_allowed` with the status the order is in.
- **Approving takes the stock.** Nothing is reserved while an order waits. Two approvals of the last piece wait for each other on the variant's row; the second answers `not_enough_stock`, naming the variant, and nothing changes.
- Cancelling an approved order gives its stock back. A refusal at delivery or a return asks the merchant whether the pieces go back to stock (`restock`), and keeps the answer.
- Every stock change is a movement (`order_reserved`, `order_released`). When a variant runs out or comes back, the store's pages are told.
- Each move stamps its time (`approvedAt`, `shippedAt`, `deliveredAt`, `endedAt`). Shipping marks every line as fulfilled.
- Delivering a cash order marks it paid. Payment is also marked by hand: unpaid to paid, paid back to unpaid or to refunded, refunded back to paid.
- Only the merchant cancels; the shopper's page has no cancel (owner, 2026-12-20).

**Editing** (decided 2026-12-20). Until it ships, an order's quantities can change, a line can go (one stays) and a delivery's address can be fixed. Totals are worked out again from the order's own prices, not the catalog's today, and the delivery's price and free-over amount it was placed with. An approved order's stock follows the difference, checked like an approval.

**Typed orders** (owner, 2026-12-20). The merchant types an order in for a shopper who called or wrote: priced from the catalog now, `received`, and taking stock only when approved, like any other. Its email is optional; with none, the shopper gets no email.

**Emails** (owner, 2026-12-20).

- The shopper is emailed when the order is received, approved, shipped (with the courier and its number), delivered, changed, and when it ends (cancelled, declined, refused, returned), in the order's language.
- They come under the store's name, with the owner's email to reply to, through the email port (`sender`). Where `EMAIL_STORES_FROM` is set, that address sends them. The logo comes later.
- Each email carries the order's link. Its secret is now kept on the order (`trackingToken`) as well as its hash, so the emails can carry it (decided 2026-12-20; stage 15 kept the hash alone).
- A new order is emailed to the workspace's owner only, with a link to it in the dashboard.
- Each email is an outbox row written with its change, so a crash between the two sends it later.

**The shopper's page** shows the steps the order reached with their times, and the courier and its number once it ships. The link does not expire, and never shows a phone or an email.

**Who** (owner, 2026-12-20). Everyone in the workspace runs orders: moves them, edits them, types them in, notes them. A line's cost is shown to the owner and admins only. The shoppers list is theirs alone.

**Finding orders.** By reference, by phone (four digits or more, any way written), or by part of a name; by status. The newest first, thirty a page.

**What waits** is counted beside the list and in the menu: received and not approved (with since when the oldest has waited), approved and not shipped, shipped and not delivered. No reminder is sent (decided 2026-12-20).

**The shoppers list** is built from the orders: one per phone, with the name and email of their latest order, how many orders did not end badly and what those came to.

**History.** Each order keeps its events: placed, each move, each payment change, each edit, each courier change, with who and when. Every change by a person is also an audit event.

## Routes

`/v1/workspaces/{workspaceId}/orders`, the dashboard:

| Method and path | Operation | Who | What |
| --- | --- | --- | --- |
| `GET` | `orders_list` | member | the orders, with `status`, `q`, `cursor`, and the counts |
| `GET /counts` | `orders_counts` | member | what waits |
| `POST` | `orders_type` | member | type an order in |
| `GET /{orderId}` | `orders_get` | member | one order, its next moves and its history |
| `POST /{orderId}/move` | `orders_move` | member | to its next status |
| `PUT /{orderId}/payment` | `orders_setPayment` | member | mark what was paid |
| `PUT /{orderId}/courier` | `orders_setCourier` | member | the courier and its number |
| `PUT /{orderId}/note` | `orders_setNote` | member | the store's own note |
| `PUT /{orderId}` | `orders_edit` | member | quantities and the address |

`GET /v1/workspaces/{workspaceId}/shoppers` (`sales_shoppers`, owner and admins): the shoppers.

## Data

`orders` (stamps, courier, note, `restocked`, `createdById`, `trackingToken`), `order_events`, and the stock reasons `order_reserved`, `order_released` (`apps/api/prisma/schema/orders.prisma`, `commerce.prisma`). Order events go with their order.

## Later

Exporting orders, a reminder for orders left waiting, and the store's logo in its emails: rows in [later-decisions.md](../../later-decisions.md).

## Tests

- API unit: `order-rules.spec.ts` (the arrows and what each does, payment, editing, stock differences, shipping again).
- API integration: `orders.int-spec.ts` (received to delivered with stock, stamps, emails and history; a move refused; a return asking about stock; the last piece approved twice; payment by hand; edits and their totals; a typed order; finding and counting; a member's view and another workspace; the shoppers; the sales page and visits).

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/order-flow.ts
files:
  apps/api/src/modules/core/commerce/domain/order-flow.ts
  apps/api/src/modules/core/commerce/domain/order-edits.ts
  apps/api/src/modules/core/commerce/domain/order-emails.ts
  apps/api/src/modules/core/commerce/domain/order-stock.ts
  apps/api/src/modules/core/commerce/domain/order-rules.ts
  apps/api/src/modules/core/commerce/domain/order-rules.spec.ts
  apps/api/src/modules/core/commerce/domain/merchant-orders.ts
  apps/api/src/modules/core/commerce/domain/orders.dto.ts
  apps/api/src/modules/customer/catalog/features/orders/**
  apps/api/test/integration/orders.int-spec.ts
uses:
  core/notifications: the emails to the shopper and the owner
  core/outbox: an email written with its change and sent after it
  core/brief: the store's name in its emails
  core/sites: the store's address for the order's link, and the list's cursor
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/order-flow.ts`. How a store's order moves (docs/features/commerce/orders.md).

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `merchant-orders.ts` | A store's orders as the dashboard reads them (docs/features/commerce/orders.md): the list, the counts of what waits on the merchant, one order with what it can do next, and the shoppers the orders name. |  |
| `order-edits.ts` | Changing a store's order, and typing one in (docs/features/commerce/orders.md). | `Order`, `OrderEvent`, `OrderLine` |
| `order-emails.ts` | The emails about a store's order (docs/features/commerce/orders.md): to the shopper at every step they wait on, and to the store's owner when one arrives. |  |
| `order-flow.ts` | How a store's order moves (docs/features/commerce/orders.md). | `Order`, `OrderEvent` |
| `order-rules.ts` | What an edit does to stock, per variant: positive takes more, negative gives back. Only an order that holds stock moves it; one still `received` holds nothing. |  |
| `order-stock.ts` | Moving stock for an order (docs/features/commerce/orders.md), inside the order's transaction. `deltas` is per variant: positive takes from stock, negative gives back. | `ProductVariant`, `StockMovement` |
| `orders.dto.ts` | What the API takes and answers for running a store's orders in the dashboard (docs/features/commerce/orders.md). |  |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `orders/orders.controller.ts` | A store's orders in the dashboard (docs/features/commerce/orders.md). Anyone in the workspace runs them: approves, ships, edits, types one in. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | the store's name in its emails | `Briefs` |
| `core/notifications` | the emails to the shopper and the owner | `EmailMessage`, `Notifications`, `StoreOrderMail` |
| `core/outbox` | an email written with its change and sent after it | `Outbox`, `OutboxWriter` |
| `core/sites` | the store's address for the order's link, and the list's cursor | `Stores`, `decodeCursor`, `encodeCursor`, `storeUrl` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/order-rules.spec.ts`
- `apps/api/test/integration/orders.int-spec.ts`
<!-- /code-map -->
