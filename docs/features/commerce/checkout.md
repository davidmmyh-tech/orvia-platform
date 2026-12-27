# Cart and checkout

**Status:** built 2026-12-20 (plan 10, stage 15): the API (15a), the dashboard's shipping page (15b), and the store's cart, checkout and order pages (15c). Since then: the merchant's orders ([orders.md](orders.md)), a discount code in the cart ([discounts.md](discounts.md)), a signed-in shopper's cart ([shopper-accounts.md](shopper-accounts.md)), paying online on the store's own gateway ([online-payment.md](online-payment.md)), and a sample cart and checkout in a preview and the demo (2026-12-22).

Depends on [a store's catalog](catalog.md), [the catalog on a store's pages](storefront-catalog.md), [publishing](../sites/publishing.md) and [the request path](../sites/request-path.md).

## What it is

A shopper adds products to a cart on a store's page, then places an order with their name, phone and email, an address, and one of the store's ways to get it. They pay in cash when the order arrives, or online where the store connected its own gateway ([online-payment.md](online-payment.md)). Where the store has a number for it, the shopper can also send the order to the store on WhatsApp. No account is needed, Orvistra sees no card, and a cash order reserves nothing.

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

- A guest's, kept by a token in a cookie on the store's own host (HttpOnly, SameSite=Lax). The API keeps only the token's hash; another store's token opens nothing. A cart nobody touches goes after 30 days. A signed-in shopper's cart is found by their account, never by a token, and the guest's joins it at sign-in ([shopper-accounts.md](shopper-accounts.md)).
- A cart may hold one discount code (`storefront_applyCode`, `storefront_removeCode`); what it takes off is worked out by the API with every read ([discounts.md](discounts.md)).
- A line is a variant with the shopper's answers to the product's questions. The same variant with the same answers adds to its line. Up to 99 of a line and 50 lines.
- **Nothing is reserved.** A variant that is out of stock, or a product that is not shown, cannot be added. A line that later cannot be bought (its product unpublished or archived, its variant archived, no price, no stock) is shown as no longer available and left out of the total; placing goes on without it. A line asking for more than is left counts what is left.
- Every price is worked out by the API each time the cart is read. The page never adds anything up.

**Shipping** (owner, 2026-12-20).

- A store's ways are its own, in its order: a delivery (a price, an optional amount above which it is free, an optional delivery time, and the governorates it reaches, or everywhere) or a pick-up (a price, often 0, and an address). Up to 20.
- The shopper sees every way that reaches their governorate, with its price for this cart, and picks one. The cheapest is chosen at first. A pick-up reaches everyone.
- **A store with no way takes no orders**: its cart says so and the dashboard warns.
- The owner and admins change the ways; every member sees them. Each save sends the whole list and is audited with counts.

**Addresses.** In Egypt the shopper picks a governorate and an area from a list in our code, or "Other" and types the area. The list (27 governorates, 389 areas, in Arabic and English) is copied from the `egydata` package, MIT, into `packages/templates/src/kit/places-eg.ts`; it names no source of its own. Every store is in Egypt (`STORE_COUNTRY`), so this is the one form in use; the kit still reads a typed city for a country with no list. An order keeps the names as they were.

**Phones.** A store takes an Egyptian mobile number written any usual way (Arabic digits too), kept as `+20…` (`phoneOf`; its branch for another country, an international number, is not in use). No phone library, and no code is sent.

**Placing an order** (owner, 2026-12-20).

- Cash on delivery is always offered. An order paid in cash starts as `received` and unpaid, with nothing reserved. One paid online (`payment: "online"`, only with a working gateway and never with an order sent on chat) starts as `awaiting_payment` holding its stock, and its cart stays until it is paid ([online-payment.md](online-payment.md)).
- The page sends the total it showed. The API prices the cart again inside the same transaction, its discount included; another total places nothing and answers `order_total_changed`, and the page shows the new total. A code whose last use went to another order answers `discount_used_up`, and one this phone already used `discount_already_used`.
- **One order per press.** The checkout page draws a fresh key; the same key within a day answers the same order, also when sent twice at once.
- The order copies everything it shows (titles, options, answers, prices, the way, the address), so a later change to the catalog rewrites no order. Lines that could not be bought are left out.
- The cart is emptied, and its cookie forgotten.
- Limits: 10 orders an hour per shopper's address and store, and 5 a day per phone and per email in a store.
- The shopper's note to the store is kept with the order (up to 500 characters).

**The source.** The cart keeps where its shopper came from and the order is credited to it ([tracked links](tracked-links.md)).

**Ordering through chat** (decided 2026-12-20). A store may give a number for orders (`orderChatPhone`, not the social links); while it has none of its own, the number is the business's WhatsApp ([business-details.md](../business-details.md)), read each time and never copied (`StoreOrderNumbers`, the one answer; the settings show it as `orderChatDefault`). With either, the checkout offers "Order on WhatsApp": the order is placed like any other, marked `chat`, and the order page opens WhatsApp with a message in the page's language naming the reference, each line and the total. The order exists whether or not the message is sent.

**The order page** opens with the order's secret in its address, and only with it: the reference alone opens nothing. It shows the lines, the totals, the way and the state, never the shopper's phone or email. The secret is kept on the order beside its hash, so the order's emails can carry the link (decided 2026-12-20, [orders.md](orders.md)).

**References** are 8 letters and digits from an alphabet with no look-alikes (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), unique per store.

**The pages.** Adding to the cart is a plain form on the template's product page (it works with no script), posted to the store's host and sent on to the cart; Bazaar adds without leaving the page ([storefront catalog](storefront-catalog.md)). The cart page's changes are plain forms too. The checkout is the platform's form, like the report form, in the store's language and look. None of these pages is kept, and none is listed for search engines. A preview and the demo show a sample cart and checkout whose forms are switched off (decided 2026-12-22); a product page in a preview has no buying form.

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
| `PUT /cart/code`, `DELETE /cart/code` | `storefront_applyCode`, `storefront_removeCode` | a discount code in the cart, or out of it ([discounts.md](discounts.md)) |
| `POST /orders` | `storefront_placeOrder` | place the cart |
| `GET /orders/{reference}?token=` | `storefront_order` | the order, to whoever holds its secret |
| `POST /orders/{reference}/payment-check?token=` | `storefront_checkOrderPayment` | asks the gateway about an online order's payment ([online-payment.md](online-payment.md)) |

`GET /v1/admin/catalog/checkout/numbers` (`catalog_checkoutNumbers`, staff admins): stores with a way, carts in use, orders in the last 7 days and those through chat.

### Pages

| Where | Path | Who can open it | What |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/products/shipping` | anyone in the workspace; adding, changing, moving and removing are the owner's and admins' (`canManage`), and a member is told so under the cards | the store's ways and its chat number |
| a store | `/cart` | anyone on a public store; the cart shown is the one of the browser's cookie, or of the signed-in shopper | the cart |
| a store | `/checkout` | the same, with a cart that can be ordered | the checkout |
| a store | `/order?ref=&token=` | whoever holds the order's link | a placed order |
| a store | `POST /api/cart`, `GET /api/cart`, `GET /api/cart/count`, `POST /api/orders` | the store's own pages only: a changing call from another origin is refused (403) | the pages' own calls, sent on to the API |

Each store page is also under the store's other language's code.

Otherwise:

- The dashboard's page: signed out goes to `/sign-in` and back after; a workspace the person cannot open goes home (`/`); `sites` off shows that the area is closed in the page's place; a store with no address yet says to choose one, with the way to the website page; a read that failed says so with Try again.
- A store that is not public shows none of these pages: the platform's "no store" (404) or "unavailable" (503) page ([publishing](../sites/publishing.md)).
- `/cart` with nothing in it says so, with the way to the products. A cart that could not be read says so, with Try again.
- `/checkout` with a cart that cannot be ordered (empty, nothing in it can be bought, the store has no way) or that could not be read: sent to `/cart`, which says why.
- `/order` with a reference and secret that open nothing: the page says the order cannot be found. An order that could not be read says so.
- A preview and the demo have `/cart` and `/checkout` with a sample cart and their forms switched off, and no order page.

## Actions

Nothing is optimistic, in the dashboard or on a store: each waits for the API, and every price and total shown is the API's.

**The shipping page** (`/w/{workspaceId}/products/shipping`), the owner and admins; a member sees no buttons. The pressed button shows it is working and the card's others are off meanwhile. A refusal is one line in the open dialog, or the card's last line for a move or a removal.

| Action | Where | Endpoint | Result, and what can be refused |
| --- | --- | --- | --- |
| Add a way | "Add a delivery" or "Add a pick-up" (off at 20), a dialog: name and price, then a delivery's time and governorates, or a pick-up's address | `catalog_saveShipping` (the whole list) | the list as saved; the form checks its fields first; `zones.unknown`, `zones.not_taken`, `pickupAddress.required`, `forbidden` |
| Change a way | "Edit" on its row, the same dialog | `catalog_saveShipping` | the same |
| Move or remove a way | the arrows and "Remove" on its row; one press, no confirmation | `catalog_saveShipping` | the new list; with none left the page warns that the store takes no orders |
| Set the chat number | "Edit" on the chat card, a form in the card; empty goes back to the business's WhatsApp, and takes "Order on WhatsApp" away only when there is none | `catalog_saveOrderChat` | the number as kept; `phone.invalid` under the input |

**On a store.** The cart's forms and the product page's are plain forms to the store's own host (`POST /api/cart`): they work with no script, the browser loads while they are sent, and the shopper lands on the cart page (303) with what went wrong said at its top (`?problem=`). The checkout form needs script.

| Action | Where | Endpoint | While waiting | Result, and what can go wrong |
| --- | --- | --- | --- | --- |
| Add to the cart | the product page's form: how many, and the product's questions | `storefront_addToCart` | the browser's load | the cart page, the cart's cookie set the first time; `product_unavailable`, `not_enough_stock`, `store_not_open`, `rate_limited`, or that it did not work |
| Change how many | a line's number and "Update" on `/cart` | `storefront_changeCartLine` | the same | the cart priced again; the same refusals |
| Remove a line | "Remove" on a line; one press | `storefront_changeCartLine` (quantity 0) | the same | the cart without it |
| Type a discount code, or take it out | the code's form on `/cart` | `storefront_applyCode`, `storefront_removeCode` | the same | [discounts.md](discounts.md), Actions |
| Go to the checkout | "Go to checkout" on `/cart`; not shown while the cart is blocked (`no_way`, `nothing_available`), which is said in its place | `storefront_cart`, read by the page | the browser's load | `/checkout`, drawn with a fresh placing key |
| Choose a governorate, a way or a saved address | the checkout form | `storefront_cart` with `zone` and `way`, through `GET /api/cart` | what was chosen shows at once; the ways and totals follow when the API has priced it | the ways that reach the governorate, each priced, and the total; a pricing that fails changes nothing and says nothing |
| Choose cash or paying online | the checkout form, only where the cart offers online payment | none | none | "Order on WhatsApp" is hidden while online is chosen |
| Place the order | "Place order" | `storefront_placeOrder`, through `POST /api/orders` | both buttons are off and the pressed one marked busy | the order page, the cart's cookie forgotten; paying online, the gateway's own page ([online-payment.md](online-payment.md)). A wrong field is said under it, before sending and for `validation_failed`. Above the buttons, with what was typed kept: `order_total_changed`, `shipping_way_unavailable`, `discount_used_up` (the cart is priced again first), `discount_already_used`, `store_payment_unavailable` (back to cash), too many orders (429), or that it did not work. `checkout_blocked` and `store_not_open` send the shopper to `/cart` |
| Order on WhatsApp | "Order on WhatsApp", where the store or its business has a number | `storefront_placeOrder` with `channel: "chat"` | the same | the same; the order page then offers "Send on WhatsApp" |
| Save this address | a box under the address, for a signed-in shopper typing a new one | the account's own call after the order is placed ([shopper-accounts.md](shopper-accounts.md)) | none | saved or not, the order stands; a failure is not said |
| Open the order | the link after placing, or in the order's emails | `storefront_order`; `storefront_checkOrderPayment` first while it waits for its payment | the browser's load | the order with its state and steps |
| Send the order on WhatsApp | "Send on WhatsApp" on the order page | none (a link, in a new tab) | none | WhatsApp opens with the message written |
| Pay now | the box on the order page, while an online order waits for its payment | none (the gateway's link) | none | the gateway's page, then back to the order page |

```mermaid
flowchart TD
  P[a product page] -->|"Add to cart: POST /api/cart"| C["/cart"]
  C -->|Update, Remove, a code| C
  C -->|Go to checkout| K["/checkout"]
  K -->|blocked or unread cart| C
  K -->|"governorate, way: GET /api/cart"| K
  K -->|"Place order, or Order on WhatsApp: POST /api/orders"| R{placed?}
  R -->|a field, the total, the way, the code| K
  R -->|checkout_blocked, store_not_open| C
  R -->|cash| O["/order?ref=&token="]
  R -->|online| G[the gateway's page]
  G --> O
  O -->|Send on WhatsApp| W[WhatsApp]
```

## Data

`shipping_ways`, `carts`, `cart_lines`, `orders`, `order_lines`, `order_placings` (`apps/api/prisma/schema/orders.prisma`), and `stores.order_chat_phone`. An order line keeps its variant (which can then never be deleted, only archived).

## Later

- A minimum order amount, a switch that pauses orders, a fee for cash on delivery, a terms tick at checkout and a code sent to the phone: rows in [later-decisions.md](../../later-decisions.md).
- Built since, each in its own doc: the merchant's list of orders, their states and taking stock when an order is approved ([orders.md](orders.md)); paying online ([online-payment.md](online-payment.md)).

## Tests

- API unit: `checkout-rules.spec.ts` (references, a line's state now, the ways that reach a zone and their price, answers).
- API integration: `checkout.int-spec.ts` (a guest's cash order; one order for the same key twice; a changed total; answers on the line; lines that cannot be bought; ways by governorate, free over, pick-up; the shopper's details and chat; limits per phone and email; another store's cart; a store that is not public; the merchant's shipping, its checks and audit; staff numbers).
- Templates: `kit/checkout.test.ts` (phones, addresses, the shopper), `essential/view/view.test.tsx` (the add-to-cart form), `horizon/view/view.test.tsx` (a cart drawn by its template, the platform's where none is handed, the count on the cart's link).
- Dashboard: `shipping.schema.test.ts`, `shipping.page.test.tsx` (every state, adding and removing ways, the chat number, a member, Arabic).
- Sites e2e: `checkout.spec.ts`.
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
| `core/sites` | whether the request's store is public now, and its pictures for a cart's lines | `StoreChanges`, `StoreOrderNumbers`, `StorePictureDto`, `StoreScope`, `StoreSites`, `Stores` |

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
