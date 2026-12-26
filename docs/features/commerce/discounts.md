# Discounts

**Status:** built (plan 10, stage 17).

Depends on [cart and checkout](checkout.md), [running a store's orders](orders.md) and [the catalog on a store's pages](storefront-catalog.md).

## What it is

A store's discounts: a code a shopper types at the cart, or one that applies by itself; a percentage or an amount; on the whole order or on some products. The merchant sets when it starts and how long it runs, and may cap its uses.

## Flow

```mermaid
sequenceDiagram
    participant V as shopper
    participant S as sites app
    participant A as API
    participant W as worker
    V->>S: POST /api/cart (a code typed on the cart page)
    S->>A: PUT /v1/storefront/cart/code
    Note over A: refused unless a running discount has it with uses left
    A-->>S: the cart: the discount that applies, the code's state
    V->>S: POST /api/orders
    S->>A: POST /v1/storefront/orders
    Note over A: priced again; one use taken in the same transaction
    A-->>S: the order, with its copy of the discount
    W->>A: every minute: discounts that started or ended
    A->>S: the store's pages drawn again
```

## Rules

**Which applies** (owner, 2026-12-20). Of the discounts that fit a cart (running, uses left, the minimum met, a product of theirs in it), the one that saves the shopper the most applies; never two. A code never adds to a discount that applies by itself. On equal savings the code applies. The API works it out each time the cart is read and again when the order is placed; the page adds nothing up.

**What it takes off.** A percentage is rounded down to a whole minor unit. On products, it comes off each piece of the products it names, an amount at most the piece's price. On the order, an amount is at most the subtotal. Free shipping over an amount is measured after the discount.

**Codes.** 3 to 32 letters, digits, `-` and `_`, kept upper case and typed in any case; unique in a store. A code may ask for a smallest order, and may be once per shopper, known by the phone the order is placed with. A shopper sees why their code does not apply: another discount saves more, the order is under its minimum, none of its products is in the cart, or it is used up or over. A code is never shown on a store's pages.

**Uses** (owner, 2026-12-20). A use is counted when the order is placed, in the order's transaction: the count moves only while uses are left, so when two shoppers place with the last one at once, one order gets it and the other is refused with `discount_used_up`. An order declined or cancelled before it ships gives its use back, and so does an online order that ends unpaid ([online-payment.md](online-payment.md)). A code once per shopper that this phone already used places nothing (`discount_already_used`).

**Time.** A discount starts now or on a day, at that day's midnight in the store's time zone (its country's, as on the sales page), and runs for a number of whole days or with no end. It can be ended by hand. A start that has passed is kept when the discount is changed.

**On the store's pages.** A discount that applies by itself to products with no minimum shows on their pages as the new price with the old one crossed out. The worker checks every minute for discounts that started or ended and has the store's pages drawn again, so a price that is over leaves the kept pages within a minute with no save. Changing or ending one does the same at once.

**On the order.** The order keeps a copy of the discount it used and the amount. Editing the order prices that copy again on its new lines, whatever happened to the discount since (its minimum, uses and time are not asked again). The sales page's "kept" takes discounts off.

**Who.** Everyone in the workspace manages discounts (owner, 2026-12-20). Each change is audited. A store keeps up to 200, ended ones included; none is deleted. An ended discount is not changed (`discount_ended`).

**Not in v1.** An order typed in by the merchant takes no discount ([later decisions](../../later-decisions.md)).

## Routes

| Method and path | Operation | Who | What |
| --- | --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/discounts` | `discounts_list` | member | the store's discounts and their states |
| `POST /v1/workspaces/{workspaceId}/discounts` | `discounts_create` | member | add one |
| `PUT /v1/workspaces/{workspaceId}/discounts/{discountId}` | `discounts_update` | member | change one that has not ended |
| `POST /v1/workspaces/{workspaceId}/discounts/{discountId}/end` | `discounts_end` | member | end one now |
| `PUT /v1/storefront/cart/code` | `storefront_applyCode` | the sites app | put a code in the cart |
| `DELETE /v1/storefront/cart/code` | `storefront_removeCode` | the sites app | take it out |

The dashboard's page is `/w/{workspaceId}/discounts`, open to anyone in the workspace and shown while `sites` is on (off: the page says the area is closed; another workspace sends home). On a store, the cart page has the code's form (it works with no script), and the cart, checkout and order pages show the discount as a line of its own.

## Actions

All on the dashboard's discounts page; anyone in the workspace. Nothing is optimistic: each waits for the API, and the list is read again after.

| Action | Where | Endpoint | Result, and what can be refused |
| --- | --- | --- | --- |
| Add a discount | "Add a discount" (also on the empty list), a dialog; switched off once the store has 200 | `discounts_create` | the list with the new one; `validation_failed` under its field (`code`, `name`, `value`, `productIds`, `startsOn`, `days`, `oncePerShopper`), `discount_code_taken` under the code |
| Change one | "Edit" on a row that has not ended, the same dialog | `discounts_update` | the row as saved; the same refusals, and `discount_ended` |
| End one now | "End now" on a row that has not ended; one press, no confirmation | `discounts_end` | the row as ended; a failure is said above the table |
| Type a code | the cart page's form on a store | `storefront_applyCode` | the cart with the code's state (`applied`, `beaten`, `minimum`, `no_products`, `used_up`, `unavailable`); `discount_code_unknown`, `discount_used_up` |
| Take the code out | the cart page's form | `storefront_removeCode` | the cart without it |

## Data

`discounts`, `discount_products` and `discount_uses` (`apps/api/prisma/schema/orders.prisma`); the cart's `discount_code`; the order's `discount` and `discount_copy`.

## Tests

- API unit: `discount-rules.spec.ts` (what each takes off, the best one, the window in the store's days).
- API integration: `discounts.int-spec.ts` (the best one and free shipping after it, a code's states, the last use to one order, a use given back, once per phone, the page's price and the sweep, checks and audit).
- Sites: `cart-rules.test.ts`; e2e `checkout.spec.ts` (a code on the cart page with no script, kept on the order).
- Dashboard: `discount.schema.test.ts`, `discounts.page.test.tsx`; e2e `discounts.spec.ts` (English and Arabic).

## Code map

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/discounts.ts
files:
  apps/api/src/modules/core/commerce/domain/discount*
  apps/api/src/modules/core/commerce/jobs/sweep-discounts.processor.ts
  apps/api/src/modules/customer/catalog/features/discounts/**
  apps/api/test/integration/discounts.int-spec.ts
  apps/dashboard/src/modules/catalog/features/discounts/**
  apps/dashboard/src/modules/catalog/discounts-messages.ts
  apps/dashboard/src/modules/catalog/shared/discounts.service.ts
  apps/dashboard/e2e/discounts.spec.ts
uses:
  core/sites: whether the workspace's store area is open
  core/accounts: who is a member of the workspace
  core/auth: who the acting person is
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/discounts.ts`. A store's discounts (docs/features/commerce/discounts.md): the merchant's list and changes (anyone in the workspace, owner 2026-12-20), what a cart is priced with, the use an order takes (counted when it is placed, so two shoppers cannot both take the last one) and gives back, and the sweep that tells the store's pages when one starts or ends.

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `discount-rules.ts` | A store's discounts (docs/features/commerce/discounts.md): what one takes off a cart, which of those that fit saves the shopper the most, where one stands in time, and when it starts and ends on the store's clock. |  |
| `discounts.dto.ts` | What the API takes and answers for a store's discounts (docs/features/commerce/discounts.md). |  |
| `discounts.ts` | A store's discounts (docs/features/commerce/discounts.md): the merchant's list and changes (anyone in the workspace, owner 2026-12-20), what a cart is priced with, the use an order takes (counted when it is placed, so two shoppers cannot both take the last one) and gives back, and the sweep that tells the store's pages when one starts or ends. | `Discount`, `DiscountProduct`, `DiscountUse` |

**`apps/api/src/modules/core/commerce/jobs/`**

| File | What it is for |
| --- | --- |
| `sweep-discounts.processor.ts` | Every minute: the store pages of each discount that started or ended are drawn again. One round at a time. |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `discounts/discounts.controller.ts` | A store's discounts in the dashboard (docs/features/commerce/discounts.md). Anyone in the workspace manages them (owner, 2026-12-20). |

**`apps/dashboard/src/modules/catalog/`**

| File | What it is for |
| --- | --- |
| `discounts-messages.ts` | Strings of a store's discounts (`discounts.*`). Arabic copy needs native review before launch. |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `discounts/discount.dialog.tsx` | A discount added or changed (commerce/discounts.md). UI only; see useDiscountForm. |
| `discounts/discount.schema.ts` | A discount's form. It mirrors the API's bounds in `core/commerce/domain/discount-rules.ts` (DISCOUNT_BOUNDS, `isCode`); the API checks again. |
| `discounts/discounts.page.tsx` | A store's discounts (commerce/discounts.md): anyone in the workspace manages them. UI only; see useDiscounts. |
| `discounts/use-discounts.ts` | The discounts page's data and forms. No markup. |

**`apps/dashboard/src/modules/catalog/shared/`**

| File | What it is for |
| --- | --- |
| `discounts.service.ts` | A store's discounts (commerce/discounts.md): the API calls. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/sites` | whether the workspace's store area is open | `Stores` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/discount-rules.spec.ts`
- `apps/api/test/integration/discounts.int-spec.ts`
- `apps/dashboard/e2e/discounts.spec.ts`
- `apps/dashboard/src/modules/catalog/features/discounts/discount.schema.test.ts`
- `apps/dashboard/src/modules/catalog/features/discounts/discounts.page.test.tsx`
<!-- /code-map -->
