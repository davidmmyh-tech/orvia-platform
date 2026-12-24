# noon

A marketplace a store's products can be sold on (plan 16, not built). Egypt only: prices and offers
are written for `country_code: "eg"` and nothing else. Adapter (planned):
`apps/api/src/infra/providers/marketplaces/adapters/noon.adapter.ts`.

Docs: https://noon-docs.noonpartners.dev/ (read 2026-12-23). noon publishes no OpenAPI document; its
site map of every guide and reference page is copied in [`llms.txt`](llms.txt), and each page is
also served as Markdown at its address with `.md` added. The reference pages give a method, a path
and a usage plan; the fields are in the guides.

## What it offers (from its docs, 2026-12-23)

- **Hosts:** `https://noon-api-gateway.noon.partners` (live), and a static sandbox at
  `https://noon-sandbox-api-gateway.noon.partners` that answers fixed examples, keeps nothing, sends
  no event and checks no business rule. Signing in is always on the live host.
- **A seller's own access:** a service account made in the Access app
  (`https://access.noon.partners/en/api-access`), one per seller, up to 5 keys, a JSON file with
  `key_id`, `private_key`, `project_code`.
- **A third party's access is OAuth, and noon approves it.** We must be a registered *noon Partner
  Integrator*, with our own service account holding the OAuth Admin and User Admin roles, and an
  OAuth client of purpose "Integration Access". A new client, and any change to it, waits for noon's
  review (up to 2 weeks); changing a live client switches it off until approved again. Callback
  addresses are https on our own domain (no localhost, no tunnel, up to 10). The secret is shown
  once and has no overlap when replaced.
- **The flow:** the seller is sent to `https://oauth.noon.partners/?client_id=…&state=…&redirect_uri=…&code_challenge=…&code_challenge_method=S256`;
  the code (10 minutes, once) goes to `POST /identity/oauth/v1/token/create`, whose access token
  (1 hour, once) goes to `POST /identity/oauth/v1/token/exchange`, which answers a `key_id` and a
  `private_key` (shown once) for a service account in our project that may act in the seller's.
  There is no refresh token: that key is the lasting credential.
- **Each call:** a JWT signed RS256 with the key (`sub` the key id, `iat`, `jti`) is exchanged at
  `POST /identity/public/v1/api/login` for a session; a `User-Agent` header and the `X-Project`
  header are required. The session's length is not documented.
- **Products can be created:** `POST /content/v1/product/upsert` with `skus` (`partner_sku`, `size`),
  `brand`, `category` (a code from ListCategories), `images` by URL, and `attributes` by code
  (`product_title` and `long_description` in `LANGUAGE_EN` and `LANGUAGE_AR`; a category's
  attributes come from ListCategoryAttributes). `partner_sku` is the key, unique for good. The call
  answers at once, and a problem can sit inside a 200. noon then checks it: a product is live only
  with its content complete, an image accepted and visible, and its QC approved, all read from
  `POST /content/v1/product/content/get` (what is missing, what is wrong, why it was rejected).
  There is a monthly quota of new products.
- **Sold in a country when priced and switched on there:** `POST /pricing/v1/pricing/upsert` with
  `partner_sku`, `country_code` (`ae`, `sa`, `eg`), `price`, `msrp`, `is_active`, the price in that
  market's own currency; `GET /v1/product/:partner_sku` (Offer) says whether it is live.
- **Stock:** `POST /stock/v1/stock-update` with `warehouse_code`, `partner_sku`, `qty` (the whole
  number left, 0 is out of stock) and `processing_time`; read with `POST /v1/stock-list`. Stock
  belongs to a warehouse the seller set up in Seller Lab.
- **Barcodes:** `POST /v1/barcode/map` (Catalog) ties a `partner_sku` to a barcode. Whether one is
  required is not documented.
- **Orders exist only for FBPI** (a seller with their own warehouse, integrated by API): the event
  `FBPI::ORDER_SYNC` carries an order number, `GET /fbpi/v1/fbpi-order/{fbpi_order_nr}/get` the
  order, then out-of-stock (`POST /fbpi/v1/fbpi-order/update`) or a shipment
  (`POST /fbpi/v1/shipment/create`, noon's waybills from `/fbpi/v1/shipment/noon-logistics-awbs/get`).
  An order not acknowledged and not shipped in time is "Killed" and cannot be recovered; the manifest
  is done by hand in Seller Lab. **No order API is documented for any other seller.**
- **Events:** to an https address of ours (up to 5 per project), from `34.76.219.109`,
  `35.233.95.217`, `104.155.39.2`, with up to 3 header values of our choosing and **no signature**;
  delivered at least once (deduplicate on `metadata.message_id`), retried up to 50 times. The types
  are `FBPI::ORDER_SYNC`, `FBPO::PO_SYNC` and `RETURNS::REFERENCE_UPDATE`.
- **Limits:** 1,500 calls per 60 seconds per project on every page read, sandbox calls included;
  `X-Ratelimit-Remaining` and `X-Ratelimit-Retry-After` say where we stand.
- **Errors:** `{ error: { status_id, code, message, fields, doc_url } }`.

## Not answered by the docs (ask noon)

- How a company becomes a Partner Integrator, and whether one in Egypt may.
- Whether stock can be written for a seller who is not on FBPI, and which APIs serve Egypt besides
  pricing (Egypt is named only there).
- The most items in one stock, price or product call, and how long a session lasts.
- Whether the 1,500 a minute is ours in total or per seller's project.

## How we would use it (plan 16)

- **Listings and prices only:** UpsertProduct, GetContent, the pricing upsert with `country_code: "eg"`
  and its on switch, and the offer read. No stock and no orders: stock is documented only for an
  FBPI warehouse, and an ordinary seller has no order API.
  Stock, and orders as a report, join only if plan 16's stage 0 tests pass.
- **Only by OAuth, the route noon approves** (decided 2026-12-23, for the sellers' safety): the
  seller agrees on noon's own page, and what comes back is sealed like a gateway's keys. A seller's
  own key is never asked for, taken or stored: noon's docs say sellers should never share
  credentials, noon may suspend an account at its discretion, and that account would be the
  seller's. Writing is still switched on by the seller.

## Before it can be built

- **noon's answer to a support case:** how a tool becomes a Partner Integrator, whether an
  individual in Egypt may or a registered company is required, any contract or fee, and how long
  the review takes. Without it, noon is not offered to any real seller.
- Then: our own service account with the OAuth Admin and User Admin roles, an OAuth client of
  purpose "Integration Access" approved by noon, and a callback address on our own domain.
- A noon seller in Egypt who will help, running the checks themselves with their own key (it never
  reaches Orvistra): that a service account can be made on an Egypt account, one read of their
  listings and prices, and the stock and orders tests of plan 16's stage 0.
- The adapter and the OAuth flow can be built against the simulator and noon's sandbox while noon
  answers.
