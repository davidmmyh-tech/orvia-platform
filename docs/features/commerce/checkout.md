# Cart and checkout

**Status:** built 2026-12-20 (plan 10, stage 15): the API (15a), the dashboard's shipping page (15b), and the store's cart, checkout and order pages (15c). The orders list in the dashboard comes with stage 16.

Depends on [a store's catalog](catalog.md), [the catalog on a store's pages](storefront-catalog.md), [publishing](../sites/publishing.md) and [the request path](../sites/request-path.md).

## What it is

A shopper adds products to a cart on a store's page, then places an order with their name, phone and email, an address, and one of the store's ways to get it. They pay in cash when the order arrives. Where the store has a number for it, the shopper can also send the order to the store on WhatsApp. No account, no card, nothing reserved.

## Flow

```mermaid
sequenceDiagram
    participant V as shopper
    participant S as sites app
    participant A as API
    V->>S: POST /api/cart (a product page's form)
    S->>A: POST /v1/storefront/cart/lines (the cart's token, if any)
    A-->>S: the cart, and its token the first time
    S-->>V: 303 to /cart, the cart's cookie set
    V->>S: /checkout, a governorate
    S->>A: GET /cart?zone=…&way=…
    A-->>S: the ways that reach it, priced, and the total
    V->>S: POST /api/orders (the key, the total seen)
    S->>A: POST /v1/storefront/orders
    Note over A: priced again: another total places nothing
    A-->>S: the reference and the order's secret
    S-->>V: the order page; the cart's cookie forgotten
    V-->>V: optional: the order sent to the store on WhatsApp
```

## Rules

**The cart** (owner, 2026-12-20).

- A guest's, kept by a token in a cookie on the store's own host (HttpOnly, SameSite=Lax). The API keeps only the token's hash; another store's token opens nothing. A cart nobody touches goes after 30 days.
- A line is a variant with the shopper's answers to the product's questions. The same variant with the same answers adds to its line. Up to 99 of a line and 50 lines.
- **Nothing is reserved.** A variant that is out of stock, or a product that is not shown, cannot be added. A line that later cannot be bought (its product unpublished or archived, its variant archived, no price, no stock) is shown as no longer available and left out of the total; placing goes on without it. A line asking for more than is left counts what is left.
- Every price is worked out by the API each time the cart is read. The page never adds anything up.

**Shipping** (owner, 2026-12-20).

- A store's ways are its own, in its order: a delivery (a price, an optional amount above which it is free, an optional delivery time, and the governorates it reaches, or everywhere) or a pick-up (a price, often 0, and an address). Up to 20.
- The shopper sees every way that reaches their governorate, with its price for this cart, and picks one. The cheapest is chosen at first. A pick-up reaches everyone.
- **A store with no way takes no orders**: its cart says so and the dashboard warns.
- The owner and admins change the ways; every member sees them. Each save sends the whole list and is audited with counts.

**Addresses.** In Egypt the shopper picks a governorate and an area from a list in our code, or "Other" and types the area. The list (27 governorates, 389 areas, in Arabic and English) is copied from the `egydata` package, MIT, into `packages/templates/src/kit/places-eg.ts`; it names no source of its own. Elsewhere a city is typed. An order keeps the names as they were.

**Phones.** A store in Egypt takes an Egyptian mobile number written any usual way (Arabic digits too), kept as `+20…`; any other store an international number. No phone library, and no code is sent.

**Placing an order** (owner, 2026-12-20).

- Cash on delivery is the one way to pay. An order starts as `received` and unpaid.
- The page sends the total it showed. The API prices the cart again inside the same transaction; another total places nothing and answers `order_total_changed`, and the page shows the new total.
- **One order per press.** The checkout page draws a fresh key; the same key within a day answers the same order, also when sent twice at once.
- The order copies everything it shows (titles, options, answers, prices, the way, the address), so a later change to the catalog rewrites no order. Lines that could not be bought are left out.
- The cart is emptied, and its cookie forgotten.
- Limits: 10 orders an hour per shopper's address and store, and 5 a day per phone and per email in a store.
- The shopper's note to the store is kept with the order (up to 500 characters).

**The source.** The cart keeps where its shopper came from and the order is credited to it ([tracked links](tracked-links.md)).

**Ordering through chat** (decided 2026-12-20). A store may give a number for orders (`orderChatPhone`, not the social links). The checkout then offers "Order on WhatsApp": the order is placed like any other, marked `chat`, and the order page opens WhatsApp with a message in the page's language naming the reference, each line and the total. The order exists whether or not the message is sent.

**The order page** opens with the order's secret in its address, and only with it: the reference alone opens nothing. It shows the lines, the totals, the way and the state, never the shopper's phone or email. The secret is kept on the order beside its hash, so the order's emails can carry the link (decided 2026-12-20, [orders.md](orders.md)).

**References** are 8 letters and digits from an alphabet with no look-alikes (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), unique per store.

**The pages.** Adding to the cart is a plain form on the template's product page (the page has no script), posted to the store's host and sent on to the cart. The cart page's changes are plain forms too. The checkout is the platform's form, like the report form, in the store's language and look. None of these pages is kept, and none is listed for search engines. A preview offers no cart.

**The cart page** (owner, 2026-12-22). The platform owns the cart: its rules, prices, words and forms. It hands the store's template the cart ready to draw (`CartPageView`, built by `cartPageView`): every word in the page's language, every amount written, every address made, every sentence whole. A template may draw the page in its own look with the kit's forms (`cart-parts.tsx`), which send the same fields in every template; one that draws none gets the kit's plain `CartPage`. In the demo and a preview the forms are drawn and switched off.

**The cart's count.** The cart's link may carry how many items the cart holds (`CatalogView.cartCount`, drawn by the kit's `CartCount`). A store's pages are kept for everyone, so the count is one shopper's and never drawn by the server: the browser asks the store's host (`GET /api/cart/count`) when the page shows and when the shopper comes back to it. With no cart cookie and no account the answer is 0 and the API is not asked; one that cannot be read is 0 too, as the mark is only a hint. With no script the link has no mark. In the demo, whose cart is the same for everyone, the count is drawn by the server.

**Kept, for now.** Orders and their lines are kept until the lawyer answers how long they may be ([legal question 7.3](../../legal-questions.md)); carts go after 30 days and placing keys after a day.

## Routes

`/v1/workspaces/{workspaceId}/catalog/shipping`, the dashboard:

| Method and path | Operation | Who | What |
| --- | --- | --- | --- |
| `GET` | `catalog_getShipping` | member | the ways, the country, the currency, the chat number |
| `PUT` | `catalog_saveShipping` | owner, admin | the whole list of ways, in order |
| `PUT /order-chat` | `catalog_saveOrderChat` | owner, admin | the number for orders through chat, or none |

`/v1/storefront`, the sites app only (internal key, the store's id; the cart's token in `x-orvistra-cart`):

| Method and path | Operation | What |
| --- | --- | --- |
| `GET /cart` | `storefront_cart` | the cart priced now, for `zone` and `way` |
| `POST /cart/lines` | `storefront_addToCart` | add a variant; makes the cart on the first |
| `PATCH /cart/lines/{lineId}` | `storefront_changeCartLine` | how many, 0 removes |
| `POST /orders` | `storefront_placeOrder` | place the cart |
| `GET /orders/{reference}?token=` | `storefront_order` | the order, to whoever holds its secret |

`GET /v1/admin/catalog/checkout/numbers` (`catalog_checkoutNumbers`, staff admins): stores with a way, carts in use, orders in the last 7 days and those through chat.

### Pages

| Where | Path | What |
| --- | --- | --- |
| dashboard | `/w/{workspaceId}/products/shipping` | the store's ways and its chat number |
| a store | `/cart` | the cart |
| a store | `/checkout` | the checkout |
| a store | `/order?ref=&token=` | a placed order |
| a store | `POST /api/cart`, `GET /api/cart`, `GET /api/cart/count`, `POST /api/orders` | the pages' own calls, sent on to the API |

Each store page is also under the store's other language's code.

## Data

`shipping_ways`, `carts`, `cart_lines`, `orders`, `order_lines`, `order_placings` (`apps/api/prisma/schema/orders.prisma`), and `stores.order_chat_phone`. An order line keeps its variant (which can then never be deleted, only archived).

## Later

- A minimum order amount, a switch that pauses orders, a fee for cash on delivery, a terms tick at checkout and a code sent to the phone: rows in [later-decisions.md](../../later-decisions.md).
- The merchant's list of orders, their states and taking stock when an order is approved: [orders.md](orders.md).

## Tests

- API unit: `checkout-rules.spec.ts` (references, a line's state now, the ways that reach a zone and their price, answers).
- API integration: `checkout.int-spec.ts` (a guest's cash order; one order for the same key twice; a changed total; answers on the line; lines that cannot be bought; ways by governorate, free over, pick-up; the shopper's details and chat; limits per phone and email; another store's cart; a store that is not public; the merchant's shipping, its checks and audit; staff numbers).
- Templates: `kit/checkout.test.ts` (phones, addresses, the shopper), `essential/view/view.test.tsx` (the add-to-cart form), `horizon/view/view.test.tsx` (a cart drawn by its template, the platform's where none is handed, the count on the cart's link).
- Dashboard: `shipping.schema.test.ts`, `shipping.page.test.tsx` (every state, adding and removing ways, the chat number, a member, Arabic).
- Sites unit: `cart-rules.test.ts` (the cookie, the posted forms, where a form may send, the chat message), `catalog-view.test.ts` (the form only on a public page), `cart-page-view.test.ts` (the cart as a template is handed it).

## Code map

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/orders.ts
files:
  apps/api/src/modules/core/commerce/domain/orders.ts
  apps/api/src/modules/core/commerce/domain/carts.ts
  apps/api/src/modules/core/commerce/domain/shipping.ts
  apps/api/src/modules/core/commerce/domain/order-limits.ts
  apps/api/src/modules/core/commerce/domain/secrets.ts
  apps/api/src/modules/core/commerce/domain/checkout-rules.ts
  apps/api/src/modules/core/commerce/domain/checkout-rules.spec.ts
  apps/api/src/modules/core/commerce/domain/checkout.dto.ts
  apps/api/src/modules/customer/catalog/features/shipping/**
  apps/api/src/modules/storefront/checkout/**
  apps/api/test/integration/checkout.int-spec.ts
  apps/api/test/integration/commerce-fixtures.ts
  packages/templates/src/kit/checkout.ts
  packages/templates/src/kit/checkout.test.ts
  packages/templates/src/kit/places-eg.ts
  apps/dashboard/src/modules/catalog/features/shipping/**
  apps/sites/lib/cart-rules.ts
  apps/sites/lib/cart-rules.test.ts
  apps/sites/lib/cart.ts
  apps/sites/app/[store]/api/cart/**
  apps/sites/app/[store]/api/orders/**
  apps/sites/app/[store]/[lang]/cart/**
  apps/sites/app/[store]/[lang]/checkout/**
  apps/sites/app/[store]/[lang]/order/**
  apps/sites/components/checkout-form.tsx
  apps/sites/lib/cart-page-view.ts
  apps/sites/lib/cart-page-view.test.ts
  apps/sites/components/checkout-view.tsx
  apps/sites/e2e/checkout.spec.ts
  apps/dashboard/e2e/shipping.spec.ts
uses:
  core/sites: whether the request's store is public now, and its pictures for a cart's lines
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/orders.ts`. Placing an order in a store (docs/features/commerce/checkout.md).

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `carts.ts` | A shopper's cart in one store (docs/features/commerce/checkout.md), kept on the server and found by the token in their cookie. | `Cart`, `CartLine` |
| `checkout-rules.ts` | The rules of a store's cart and checkout (docs/features/commerce/checkout.md): what a cart line still counts for, which shipping ways fit an address and at what price, what a total is, and how an order is named. |  |
| `checkout.dto.ts` | What the API takes and answers for shipping, a store's cart and placing an order (docs/features/commerce/checkout.md). |  |
| `order-limits.ts` | How many orders one phone and one email have placed in one store today (docs/features/commerce/checkout.md). A fake order costs the merchant a look and never stock, so this only keeps the look small. |  |
| `orders.ts` | Placing an order in a store (docs/features/commerce/checkout.md). | `Cart`, `Order`, `OrderEvent`, `OrderPayment`, `OrderPlacing` |
| `secrets.ts` | The secrets a shopper holds: the token in their cart's cookie, the one in an order's link (docs/features/commerce/checkout.md) and the one in their chat's cookie (sites/messages.md). |  |
| `shipping.ts` | How a store's orders reach shoppers, and the number shoppers chat with about an order (docs/features/commerce/checkout.md). | `ShippingWay`, `Store` |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `shipping/shipping.controller.ts` | How a store's orders reach shoppers, and its number for orders through chat (docs/features/commerce/checkout.md). Anyone in the workspace reads them; the owner and admins change them. |

**`apps/api/src/modules/storefront/checkout/`**

| File | What it is for |
| --- | --- |
| `checkout.module.ts` | A shopper's cart and placing an order, for a store's pages (docs/features/commerce/checkout.md). |

**`apps/api/src/modules/storefront/checkout/features/`**

| File | What it is for |
| --- | --- |
| `cart/cart.controller.ts` | A shopper's cart, for the stores app (docs/features/commerce/checkout.md). |
| `orders/orders.controller.ts` | Placing an order and reading it back, for the stores app (docs/features/commerce/checkout.md). |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `shipping/shipping.page.tsx` | How the store's orders reach shoppers (commerce/checkout.md): its ways, then its number for orders through chat. Anyone in the workspace sees them; the account's owner and admins change them. |
| `shipping/shipping.schema.ts` | The shipping page's forms: one way, and the number for orders through chat. |
| `shipping/use-shipping.ts` | The shipping page's data and forms. No markup. |

**`apps/sites/app/[store]/[lang]/cart/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | The shopper's cart (docs/features/commerce/checkout.md): the platform's page, in the store's language and look. Every line priced now; one that can no longer be bought is shown and left out. |

**`apps/sites/app/[store]/[lang]/checkout/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | The checkout (docs/features/commerce/checkout.md): the shopper's details, where the order goes and how, then the total the API works out. A cart that cannot be ordered goes back to the cart, which says why. |

**`apps/sites/app/[store]/[lang]/order/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | A placed order, to whoever holds its link (docs/features/commerce/checkout.md): what was ordered, the total and the order's state. |

**`apps/sites/app/[store]/api/cart/`**

| File | What it is for |
| --- | --- |
| `route.ts` | The shopper's cart priced for an address and a way (`zone`, `way`), for the checkout form (docs/features/commerce/checkout.md). |

**`apps/sites/app/[store]/api/cart/count/`**

| File | What it is for |
| --- | --- |
| `route.ts` | How many items the shopper's cart holds, for the mark on the cart's link in the store's header (`CartCount`, docs/features/commerce/checkout.md, "The cart page"). |

**`apps/sites/app/[store]/api/orders/`**

| File | What it is for |
| --- | --- |
| `route.ts` | The checkout form's order, sent on to the API with the shopper's cart (docs/features/commerce/checkout.md). |

**`apps/sites/components/`**

| File | What it is for |
| --- | --- |
| `checkout-form.tsx` | The checkout form (docs/features/commerce/checkout.md). It talks only to its own host (`/api/cart`, `/api/orders`). |
| `checkout-view.tsx` | The checkout as the platform draws it (docs/features/commerce/checkout.md), for a store and for the demo (docs/features/sites/demo.md). |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `cart-page-view.ts` | The shopper's cart as the store's template is handed it (docs/features/commerce/checkout.md, "The cart page"): every word in the page's language, every amount written, every address made. |
| `cart-rules.ts` | A shopper's cart and order as the store's host handles them (docs/features/commerce/checkout.md): the cookie that holds the cart, the forms a page posts with no script, where the shopper is sent after, and the message an order sends through chat. |
| `cart.ts` | A shopper's cart, a placed order and their account, read for the platform's pages (docs/features/commerce/checkout.md, shopper-accounts.md). Never kept: each is one shopper's. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `checkout.ts` | What a shopper gives at checkout (docs/features/commerce/checkout.md): their name, phone and email, an address in the form the store's country uses, and a note. |
| `places-eg.ts` | Egypt's governorates and their areas, in English and Arabic (docs/features/commerce/checkout.md): the zones a store in Egypt ships to and the places a shopper picks. A shopper whose area is not listed types it. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/sites` | whether the request's store is public now, and its pictures for a cart's lines | `StorePictureDto`, `StoreScope`, `StoreSites`, `Stores` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/checkout-rules.spec.ts`
- `apps/api/test/integration/checkout.int-spec.ts`
- `apps/api/test/integration/commerce-fixtures.ts`
- `apps/dashboard/e2e/shipping.spec.ts`
- `apps/dashboard/src/modules/catalog/features/shipping/shipping.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/shipping/shipping.schema.test.ts`
- `apps/sites/e2e/checkout.spec.ts`
- `apps/sites/lib/cart-page-view.test.ts`
- `apps/sites/lib/cart-rules.test.ts`
- `packages/templates/src/kit/checkout.test.ts`
<!-- /code-map -->
