# The catalog on a store's pages

**Status:** built 2026-12-19 (plan 10, stage 13): the API a store's pages read (13a), and the pages in the template and the sites app with their addresses, structured data and sitemap entries (13b). Buying comes with the cart (stage 15).

Depends on [a store's catalog](catalog.md), [templates](../sites/templates.md), [a public store's pictures](../sites/pictures.md), [the request path](../sites/request-path.md), [what a store tells a search engine](../sites/seo.md) and [publishing](../sites/publishing.md).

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
- A search's answer is never kept, so each one reaches the database (the words of one that found nothing may be counted for the merchant: [sales](sales.md)): **30 a minute per visitor and store** (owner, 2026-12-19). A list drawn for the cache, for no visitor, is not counted.

**Pictures.** A shown product's pictures, and the pictures in its formatted sections, are pictures the store's pages may ask for, and on a public store they get public copies like the site's own. The sites module learns of them through a registry (`StorePictureSources`) the catalog adds itself to; it never reads the catalog's tables.

**A public store follows its catalog.** After any change the dashboard makes to a catalog (a route that is not a read and did not fail), the sites app is told to forget that store's pages and the worker is asked to bring the picture copies in line. Not waited for: the change is saved either way, and the pages' own time limit shows it within minutes.

**The pages** (owner, 2026-12-19).

- In: sorting, the way back on every product and category page (also in the structured data), sharing a product (WhatsApp first, copy the link), and others from the same category under a product.
- Until the cart (stage 15) a product's main button is a disabled "Add to cart".
- Pictures only: no 3D viewer on a store's page. A template may ask for one through its own settings later.
- **The platform owns the addresses and prepares everything; a template only draws.** `/products`, `/categories/{slug}`, `/products/{slug}-{key}` and `/search`, each also under the store's other language. A template is handed a `CatalogView`: every text already in the page's language, every price already written, every link already an address. It works nothing out, so a second template cannot show a different price or a different stock state.
- **Links and forms first, the browser on top** (owner, 2026-12-22; it replaced "no script"). Sorting, narrowing, another page of a list and another variant are links; the search and the price range are plain forms; with no script every one of them works. Every page is drawn by the server first, products and all, for a search engine and for the first visit. Then the platform's own scripts take over, never a template's:
  - **Lists in the browser.** On a list (the whole store, a category, a search), a sort, a filter, another page or the price form changes the address in place, and TanStack Query asks the store's own host for that list (`GET /api/products`, `LIST_API`), keeps each answer per list in the browser (30 seconds before it asks again) and has the template draw it there. The server's answer is the query's first one, so nothing is asked again on load; the list shown stays until the next is in; Back and Forward show a list already asked at once. The call reads the list as the page does (`readList`) from the same kept answers, so the two never differ. A new page of a list starts at its top; a sort or a filter keeps the reader where they are.
  - **Pages in place.** Any other link or search form to a page of the same store opens without a full reload (`SoftNavigation`), a filter-like change keeping the reader where they are. Left to the browser: another site, a new tab, a download, another language (its document has its own language and direction), a picture, a call and any form that sends something.
  - **While a page is on its way** (owner, 2026-12-22): a thin bar at the top of the page, the same in every template and in the store's own colour (`--s-link`: its main colour where it reads on the background, else its text), with a soft glow (`NavigationProgress`). It shows for a page opened in place and for a list asked in the browser, only after 150 ms so a fast or kept page never flickers, runs on slower and slower without ending by itself, then fills and fades once the page has come. The page stays as it was and usable meanwhile, and a newer click replaces the move. A page that has not come after 12 seconds (a slow server, a lost answer) is loaded the browser's own way, so no shopper is left waiting on a bar.
- **A variant is a parameter** (`?variant=`), never an address: the page shows that variant's price, state and picture, and its one address stays the product's. With none named, the first variant that can be bought is shown. A choice that no variant has with the other choices leads to a variant that has it.
- **A price is written once**, by `formatMoney`: the store's currency in the page's language and the store's country (Arabic digits in Arabic). A price range in an address is as the store writes prices (`49.50`), never minor units.
- **These pages are drawn for each visit, from kept answers.** They read the address's parameters, and an address somebody makes up must never be kept as a page. What the API answered is kept under the store's tag like the store's other pages, so a change shows when the store's pages are cleared; kept only for a plain list (no price range, no spec, within its first 20 pages) and a product. A narrowed list, a far page and every search are asked each time in the visitor's name, so the API's limits count them.
- A product, a category or a key that is not there shows the store's own "not found" page with a real 404. A product asked for under an old name is sent on, permanently, to the address with its name as it is now.
- A formatted section is drawn by the platform's `RichTextView` inside the template's page: structure only, in the store's theme, the same in every template. A section with no text in the page's language shows the default language's.
- The store's menu leads to its products only once it shows one, and its home page shows the first eight (a template's own section, which the merchant can title or turn off).
- A preview shows all of it as the catalog is now, every link inside the preview; what is shared from it is the public address.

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

### Pages

On a store's own host, and under `/{token}` in its preview; each also under the store's other language's code.

| Path | What |
| --- | --- |
| `/products` | every product the store shows |
| `/categories/{slug}` | one category |
| `/products/{slug}-{key}` | one product; `?variant=` chooses a variant |
| `/search?q=` | what a search found |

A list takes `sort` (`newest`, `price_asc`, `price_desc`), `priceMin`, `priceMax`, `spec` (`{specId}:{choiceId}`, repeated) and `page`.

## Data

No table of its own. Indexes on the catalog's: trigram on a product's title in each language and on a variant's SKU, GIN on a product's spec values, and the products a store shows by when they were published.

## Later

- Related products chosen by the merchant, "tell me when it is back", a wishlist, recently viewed and shoppers' reviews: rows in [later-decisions.md](../../later-decisions.md).
- A product's own title and description for a search engine (today: its name and its description), and "use this picture" from the Product designer's work to a product: rows in [later-decisions.md](../../later-decisions.md).
- The site's editor cannot send its preview to a catalog page (it knows the store's fixed pages only); the preview reaches them by its own links.
- A change that no dashboard route makes (an order taking stock, stage 14) calls `StoreCatalog.changed` itself.

## Tests

- API unit: `store-catalog-rules.spec.ts` (the key, what is searched, the pairs a list is narrowed by, prices as shown, pages).
- Templates: `kit/catalog.test.ts` (the addresses, a price as written), `essential/view/view.test.tsx` (each catalog page's markup, a formatted section, the home page's products).
- Sites unit: `catalog-view.test.ts` (a list's address read and written, what is kept, cards, links, the chosen variant, what is shared), `request-path.test.ts` (where the pages are placed), `seo.test.ts` (the sitemap, robots, a product's structured data).
- Sites e2e: `catalog.spec.ts`, in English and Arabic (a product's variants, price, stock state and structured data; a new price after the store's pages are cleared; a category sorted and narrowed; a search with a slip and in Arabic; not found; the sitemap; the preview).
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
  !apps/api/src/modules/storefront/catalog/features/visits/**
  !apps/api/src/modules/storefront/catalog/features/missed-searches/**
  apps/api/src/modules/customer/catalog/shared/catalog-changed.interceptor.ts
  apps/api/test/integration/storefront-catalog.int-spec.ts
  packages/templates/src/kit/catalog.ts
  packages/templates/src/kit/catalog.test.ts
  packages/templates/src/kit/rich-text-view.tsx
  packages/templates/src/essential/view/catalog.tsx
  apps/sites/lib/catalog-view.ts
  apps/sites/lib/catalog-view.test.ts
  apps/sites/lib/catalog-page.ts
  apps/sites/app/[store]/[lang]/-/catalog/**
  apps/sites/app/preview/[token]/[lang]/-/catalog/**
  apps/sites/components/copy-links.tsx
  apps/sites/e2e/catalog.spec.ts
uses:
  core/sites: the request's store, its pictures' public copies, and what a catalog change owes its pages (through the outbox)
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
| `catalog.module.ts` | A store's products as its pages read them (docs/features/commerce/storefront-catalog.md), and the visits its pages count (commerce/sales.md). |

**`apps/api/src/modules/storefront/catalog/features/`**

| File | What it is for |
| --- | --- |
| `store-catalog/store-catalog.controller.ts` | A store's products, for the stores app to draw its catalog pages (docs/features/commerce/storefront-catalog.md). |

**`apps/sites/app/[store]/[lang]/-/catalog/[...path]/`**

| File | What it is for |
| --- | --- |
| `not-found.tsx` | A product or a category that is not there: the store's own "not found" page, with a real 404. |
| `page.tsx` | The catalog's pages on a store's own address: its products, a category, one product, a search; and its custom pages (docs/features/sites/custom-pages.md). |

**`apps/sites/app/preview/[token]/[lang]/-/catalog/[...path]/`**

| File | What it is for |
| --- | --- |
| `not-found.tsx` | A product or a category that is not there, in a preview: the store's own "not found" page. The token and the language are read from where the proxy placed the request (`/preview/<token>/<lang>/…`). |
| `page.tsx` | The catalog's pages in a store's preview (docs/features/sites/preview.md): the same markup a visitor gets, as the catalog is now; and its custom pages, as their drafts are. |

**`apps/sites/components/`**

| File | What it is for |
| --- | --- |
| `copy-links.tsx` | The one script a store's page has for sharing: a button a template marks with `data-copy` copies that address. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `catalog-page.ts` | The catalog's pages as one visit asks for them (docs/features/commerce/storefront-catalog.md): reads the API's answers and hands back what the page draws and says of itself. Server only. |
| `catalog-view.ts` | From the API's catalog answers to what a template is handed (docs/features/commerce/storefront-catalog.md): every text in the page's language, every price written, every link an address. |

**`packages/templates/src/essential/view/`**

| File | What it is for |
| --- | --- |
| `catalog.tsx` | One product in a list: the whole card is its link. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `catalog.ts` | The catalog page at a path inside a store, or null. |
| `rich-text-view.tsx` | A formatted document drawn with the store's look (docs/features/commerce/catalog.md, "Formatted sections"): the platform's, used inside a template's page, so every template draws a merchant's formatting the same way and none can let anything else through. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/sites` | the request's store, its pictures' public copies, and what a catalog change owes its pages (through the outbox) | `PictureSource`, `StoreChanges`, `StorePictureDto`, `StorePictureSources`, `StoreScope`, `StoreSites`, `inStore` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/store-catalog-rules.spec.ts`
- `apps/api/test/integration/storefront-catalog.int-spec.ts`
- `apps/sites/e2e/catalog.spec.ts`
- `apps/sites/lib/catalog-view.test.ts`
- `packages/templates/src/kit/catalog.test.ts`
<!-- /code-map -->
