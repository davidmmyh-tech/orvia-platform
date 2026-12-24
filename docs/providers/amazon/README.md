# Amazon

A marketplace a store's products can be sold on (plan 16, not built): amazon.eg only. Every call
names the one marketplace id `ARBP9OOSHTCHU` and nothing else. Adapter (planned):
`apps/api/src/infra/providers/marketplaces/adapters/amazon.adapter.ts`.

Docs: the Selling Partner API (SP-API), https://developer-docs.amazon/sp-api (the older
`developer-docs.amazon.com` forwards there), read 2026-12-23. Amazon publishes each API as an
OpenAPI document at https://github.com/amzn/selling-partner-api-models; the ones this needs are
copied in `plans/providers/amazon/` (large, and git ignores that folder): Listings Items
2021-08-01, Product Type Definitions 2020-09-01, Orders v0 and 2026-01-01, Notifications v1,
Tokens 2021-03-01.

## What it offers (from its docs, 2026-12-23)

- **Egypt:** marketplace id `ARBP9OOSHTCHU`, in the Europe region: `https://sellingpartnerapi-eu.amazon.com`
  (sandbox `https://sandbox.sellingpartnerapi-eu.amazon.com`), Seller Central at
  `https://sellercentral.amazon.eg`.
- **We must be a public developer, and Amazon reviews it.** Registered by the primary user of a
  Seller Central or Solution Provider account, with a public website that describes the service,
  the Acceptable Use and Data Protection policies accepted and security questions answered; a
  question from Amazon unanswered for 5 days closes the case. A public app is listed in the Selling
  Partner Appstore to leave "Draft"; a draft can still be authorised by a seller with `version=beta`.
- **Roles:** Product Listing, and Inventory and Order Tracking, are ordinary. A buyer's name and
  address need a restricted role (Direct to Consumer Shipping), which adds a review of how we keep
  personal data, and each such call needs a Restricted Data Token from the Tokens API.
- **A seller connects by consent:** `https://sellercentral.amazon.eg/apps/authorize/consent?application_id=…&state=…`,
  back to our address with `spapi_oauth_code` (5 minutes), exchanged at
  `POST https://api.amazon.com/auth/o2/token` for a refresh token; access tokens last an hour. The
  seller must authorise again every year.
- **A listing is one SKU at a time:** `putListingsItem` (create or replace; what is left out may be
  dropped), `patchListingsItem` (whole attributes only), `getListingsItem`, `deleteListingsItem`,
  `searchListingsItems`. The body follows the JSON Schema of its product type for this marketplace
  (Product Type Definitions API). An offer on a product Amazon already has needs far less than a new
  product. `mode=VALIDATION_PREVIEW` checks without writing. The answer says whether it was accepted
  and why not; what Amazon finds later is read from the listing or told by a notification.
- **Price and stock are attributes of the listing:** `purchasable_offer` and
  `fulfillment_availability` (the quantity of a seller-fulfilled offer), written by a patch.
- **Pictures** are public addresses Amazon fetches (`main_product_image_locator`,
  `other_product_image_locator_1` to `_8`).
- **Orders:** v0 is deprecated; the current API is 2026-01-01 (`searchOrders`, `getOrder`,
  `cancelOrder`). A seller-fulfilled shipment is confirmed with `confirmShipment`.
- **Notifications go to AWS only** (an SQS queue or EventBridge in an AWS account of ours), never to
  a plain address: `ORDER_CHANGE`, `LISTINGS_ITEM_STATUS_CHANGE`, `LISTINGS_ITEM_ISSUES_CHANGE`,
  `LISTINGS_ITEM_SUBMISSION_STATUS_CHANGED`, `LISTINGS_ITEM_MFN_QUANTITY_CHANGE`. Amazon advises a
  backup by polling either way.
- **Limits** (a second, per seller and app): listings calls 5; `getOrder` 0.5; `searchOrders` 0.0056
  (one every 3 minutes, bursts of 20).

## Not confirmed (check before registering)

- **Fees.** The docs' fee page did not open. Amazon announced in 2025 a yearly fee for third-party
  developers (1,400 USD, from 2026-01-31) and a monthly one by the number of read calls (from
  2026-04-30): figures from the announcement as remembered, not read today.
- Whether a company in Egypt may register as a public developer, and whether an app can be listed
  for the Egypt marketplace.
- Whether a new product needs a GTIN (a barcode) or an exemption, per category.
- The call that proves a seller's account sells in Egypt.

## Before it can be built

- The developer registration approved, with the app's id and its Login with Amazon client id and
  secret.
- A professional seller account on amazon.eg to test with.
- An AWS account, only if notifications are used; polling needs none.
