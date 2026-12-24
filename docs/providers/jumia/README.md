# Jumia

A marketplace a store's products can be sold on (plan 16, not built). Egypt only: every call names
Egypt, whatever else the seller's account holds. Adapter (planned):
`apps/api/src/infra/providers/marketplaces/adapters/jumia.adapter.ts`.

Docs: https://vendorcenter.jumia.com/api-docs/ (a page that draws an OpenAPI document in the
browser). Its full document is copied in [`reference/`](reference/openapi.yaml): `openapi.yaml` and
every file it refers to, read 2026-12-23 from `https://vendorcenter.jumia.com/api-docs/openapi.yaml`.
Left out: the code samples in five languages (`code-samples/`, which the paths still name) and
`text-files/error-messages.html` (the product creation errors, served only as a page). Jumia calls
the two halves GPM (products) and GOP (orders).

## What it offers (from the document, 2026-12-23)

- **Hosts:** `https://vendor-api.jumia.com` (live), `https://vendor-api-staging.jumia.com` (staging,
  with its own Vendor Center at `https://vendorcenter-staging.jumia.com`). One host for every
  country.
- **Who we are to Jumia: nobody.** There is no integrator programme and no approval in the document.
  The seller makes an *application* in their own Vendor Center (Settings, Applications) and its
  credentials are what we hold.
- **Two kinds of application, chosen for good.** *Self Authorization*: a Client Id and a Refresh
  Token made on demand in Vendor Center; `POST /token` with `grant_type=refresh_token` answers an
  access token **and a new refresh token that replaces the one sent**. *Web Application*: a login
  page and a code, and **never a refresh token**, so it stops when the access token ends. Only Self
  Authorization can run without the person.
- **Token lifetimes are not fixed:** read `expires_in` and `refresh_expires_in` from each answer.
- **A shop and its countries:** `GET /shops` answers each shop with its `businessClients`
  (`code` such as `jumia-eg`, `countryCode`, `status` ACTIVE or INACTIVE). A *mastershop* groups one
  seller's shops across countries.
- **Products are written by feeds**, each asynchronous and up to 1,000 records:
  `POST /feeds/products/create`, `/update`, `/price`, `/stock`, `/status`; `GET /feeds/{id}` answers
  the feed's state and each item's own failure. A product is known by `sellerSku` and, once made, by
  its `id` (the product SID), which the stock and price feeds require.
- **A product to create:** name and description in English with `translations` per language,
  `sellerSku`, `parentSku` and `variation` (one varying attribute per attribute set), `brand` and
  `category` by code (`GET /catalog/brands`, `/catalog/categories`), `attributes` by name from the
  category's set (`GET /catalog/attribute-sets/{id}`), `images` by public URL (one primary),
  `price` (currency, value, a `salePrice` with start and end), `stock`, `gtinBarcode`, and
  `businessClients` for a price per country in that country's currency.
- **Jumia checks a new product** (`qcStatus`: NOT_READY_TO_QC, PENDING, APPROVED, REJECTED with a
  reason), read from `GET /catalog/products`.
- **Stock is read** at `GET /catalog/stock` (pages by `nextToken`).
- **Orders are polled; there is no webhook.** `GET /orders` (filters: `country`, `shopId`, `status`,
  created or updated between two times; with none it answers today's), `GET /orders/items`,
  `POST /orders/cancel`, `/orders/pack` and `/v2/orders/pack`, `/orders/ready-to-ship`,
  `/orders/print-labels`, `GET /orders/shipment-providers`. An item is PENDING, READY_TO_SHIP,
  SHIPPED, DELIVERED, FAILED, RETURNED or CANCELED.
- **Limits:** 200 requests a minute and 4 a second, counted per mastershop.
- **Also there, not used:** consignment orders and stock (Jumia's own warehouses), stock and price
  recommendations, the payout statement.

## How we would use it (plan 16)

- The seller pastes a Self Authorization application's Client Id and Refresh Token. Both are sealed
  like a gateway's keys; the refresh token is rewritten after every token call, under a lock, since
  the old one stops working.
- Connecting is refused unless the account has a shop whose Egypt business client (`countryCode: EG`)
  is ACTIVE. Prices are sent only for that business client, in EGP; orders are asked with
  `country=EG`.
- Orders are read by a worker job on a clock, by `updatedAfter`.

## Before it can be built

- A Jumia Egypt vendor who will help, since no way to get a staging account is published: that
  Settings > Applications is there and for which role, the seller contract shown in their account
  (its terms are on no public page), and whether a limited user's token is held to its roles.
- Read `text-files/error-messages.html` in a browser and record the creation errors here.
