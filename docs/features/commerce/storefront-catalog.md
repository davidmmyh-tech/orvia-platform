# The catalog on a store's pages

**Status:** in progress (plan 10, stage 13). Built 2026-12-19: the API a store's pages read (13a). Not built yet: the pages themselves in the template and the sites app, their addresses, structured data and sitemap entries (13b).

Depends on [a store's catalog](catalog.md), [a public store's pictures](../sites/pictures.md), [the request path](../sites/request-path.md) and [publishing](../sites/publishing.md).

## What it is

What a store's visitor sees of its catalog: its categories, lists of products (the whole store, one category, a search), and one product with its variants. The sites app asks the API for each as the request's own store; the API answers only what a shopper may know.

## Flow

```mermaid
sequenceDiagram
    participant V as visitor
    participant S as sites app
    participant A as API
    participant D as dashboard
    V->>S: a category, or a product's address
    S->>A: GET /v1/storefront/catalog/… (internal key, the store's id)
    A-->>S: shown products only: prices, whether each can be bought, pictures' public copies
    S-->>V: the page, kept under the store's tag
    V->>S: a search
    S->>A: GET /catalog/search (with the visitor's address)
    Note over A: never kept: limited per visitor and store
    D->>A: any change to the catalog
    A->>S: forget this store's pages
    A->>A: queue: bring the public picture copies in line
```

## Rules

**What is shown** (owner, 2026-12-19).

- A product is shown while it is published and not archived. Nothing else of the catalog is ever answered here, whatever the store's own state: the sites app decides who sees a store.
- **Never a cost, a SKU or a stock number.** A variant says what it sells at and whether it can be bought (a price and a counted number above zero); the number left stays in the dashboard.
- **An out-of-stock product stays**, marked: in lists, and on its own page with each variant marked.
- A sale price is shown with the price crossed out only when it is lower. A list shows a product's lowest price and says "from" when its variants differ.
- A picture that is no longer a file of the workspace is left out, and the next one is the cover.
- A formatted section written in neither language is left out; each document is read again by `readRichText` when it is answered.

**A product's address** is its slug and a key: `/products/{slug}-{key}`. The key is the first 8 letters of the product's id and alone finds the product, so the address keeps working after a rename; the answer names the slug the product has now, and the sites app sends an address with another on to it. One address per product: a variant is a parameter, never an address of its own.

**Lists.**

- 24 a page. The default order is featured products first, then the newest; a list can be sorted newest, price up or price down, by what each product sells at now.
- Narrowed by a category, by a price range, and by the choices of specs marked as ones shoppers narrow by: one of the choices asked of each spec. Range filters exist for price only.
- **Search** matches titles in both languages and SKUs by trigram, with no stemming: the words anywhere in a title or a SKU, or a title with a word close to them. Under 2 letters finds nothing. What is typed is letters, never a pattern.
- A search is never kept, so each one reaches the database: **30 a minute per visitor and store** (owner, 2026-12-19). A list drawn for the cache, for no visitor, is not counted.

**Pictures.** A shown product's pictures, and the pictures in its formatted sections, are pictures the store's pages may ask for, and on a public store they get public copies like the site's own. The sites module learns of them through a registry (`StorePictureSources`) the catalog adds itself to; it never reads the catalog's tables.

**A public store follows its catalog.** After any change the dashboard makes to a catalog (a route that is not a read and did not fail), the sites app is told to forget that store's pages and the worker is asked to bring the picture copies in line. Not waited for: the change is saved either way, and the pages' own time limit shows it within minutes.

**Decided for the pages (13b), owner, 2026-12-19.**

- In: sorting, the way back on every product and category page (also in the structured data), sharing a product (WhatsApp first, copy the link), and others from the same category under a product.
- Until the cart (stage 15) a product's main button is a disabled "Add to cart".
- Pictures only: no 3D viewer on a store's page. A template may ask for one through its own settings later.

**One store never reads another's.** Every read takes the request's `StoreScope`; another store's key, category or search answers nothing.

## Routes

All under `/v1/storefront/catalog`, the sites app only (internal key, the store's id in a header).

| Method and path | Operation | What |
| --- | --- | --- |
| `GET` (none) | `storefront_catalog` | the currency, the categories that have a shown product, the specs a list is narrowed by |
| `GET /products` | `storefront_listProducts` | one page of the store or a category, narrowed and sorted |
| `GET /search` | `storefront_searchProducts` | the same, by words; limited per visitor |
| `GET /products/{key}` | `storefront_product` | one product whole, and others from its categories |
| `GET /addresses` | `storefront_catalogAddresses` | what the sitemap lists: products (the newest 5,000) and categories |

## Data

No table of its own. Indexes on the catalog's: trigram on a product's title in each language and on a variant's SKU, GIN on a product's spec values, and the products a store shows by when they were published.

## Later

- Related products chosen by the merchant, "tell me when it is back", a wishlist, recently viewed and shoppers' reviews: rows in [later-decisions.md](../../later-decisions.md).
- A change that no dashboard route makes (an order taking stock, stage 14) calls `StoreCatalog.changed` itself.

## Tests

- API unit: `store-catalog-rules.spec.ts` (the key, what is searched, the pairs a list is narrowed by, prices as shown, pages).
- API integration: `storefront-catalog.int-spec.ts` (only shown products and nothing private; a product whole; category, price, spec, sort and pages; search in both languages, by SKU, with a slip, and its limit; the key after a rename and the sitemap's addresses; another store's; public copies of product pictures and the notice of a change).

## Code map

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/store-catalog.ts
files:
  apps/api/src/modules/core/commerce/domain/store-catalog.ts
  apps/api/src/modules/core/commerce/domain/store-catalog-rules.ts
  apps/api/src/modules/core/commerce/domain/store-catalog-rules.spec.ts
  apps/api/src/modules/core/commerce/domain/store-catalog.dto.ts
  apps/api/src/modules/storefront/catalog/**
  apps/api/src/modules/customer/catalog/shared/catalog-changed.interceptor.ts
  apps/api/test/integration/storefront-catalog.int-spec.ts
uses:
  core/sites: the request's store, its pictures' public copies, the call that clears a store's kept pages
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/store-catalog.ts`. A store's catalog as its pages read it (docs/features/commerce/storefront-catalog.md): only products that are published and not archived, of the request's own store, and never a cost, a SKU or a stock number.

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for |
| --- | --- |
| `store-catalog-rules.ts` | A store's catalog as its visitors read it (docs/features/commerce/storefront-catalog.md): the key in a product's address, what a list may be asked for, and what a price and a stock number become on a page. |
| `store-catalog.dto.ts` | What the API answers the sites app for a store's catalog (docs/features/commerce/storefront-catalog.md). Never a cost, a SKU or a stock number. |
| `store-catalog.ts` | A store's catalog as its pages read it (docs/features/commerce/storefront-catalog.md): only products that are published and not archived, of the request's own store, and never a cost, a SKU or a stock number. |

**`apps/api/src/modules/customer/catalog/shared/`**

| File | What it is for |
| --- | --- |
| `catalog-changed.interceptor.ts` | After any change the dashboard makes to a workspace's catalog, a public store's pages follow (docs/features/commerce/storefront-catalog.md). |

**`apps/api/src/modules/storefront/catalog/`**

| File | What it is for |
| --- | --- |
| `catalog.module.ts` | A store's products as its pages read them (docs/features/commerce/storefront-catalog.md). |

**`apps/api/src/modules/storefront/catalog/features/`**

| File | What it is for |
| --- | --- |
| `store-catalog/store-catalog.controller.ts` | A store's products, for the stores app to draw its catalog pages (docs/features/commerce/storefront-catalog.md). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/sites` | the request's store, its pictures' public copies, the call that clears a store's kept pages | `PictureSource`, `SitesCache`, `StorePictureDto`, `StorePictureRequests`, `StorePictureSources`, `StoreScope`, `StoreSites`, `inStore` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/store-catalog-rules.spec.ts`
- `apps/api/test/integration/storefront-catalog.int-spec.ts`
<!-- /code-map -->
