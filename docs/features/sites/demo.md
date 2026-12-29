# The demo stores

**Status:** built 2026-12-22. Each template shown live with its own sample store, before anyone has a store, and opened from the landing.
**Apps:** sites, landing, and the dashboard's templates page through the API's `demoUrl` (and `@orvistra/templates`)
**Flag:** none. It holds no data of anyone's and sells nothing.

## What it is

Every template brings a sample store of its own (`demo` on its definition, `packages/templates/src/<key>/demo.ts`): a business that suits it, its words in English and Arabic, its categories, a filter, its products (some with an option), what is in its cart and how it delivers. The sites app draws it at `demo.<stores domain>/<template>` with the same code that draws a real store, so what a visitor sees is the template as a store has it. Everything the template uses can be looked at and every link followed (the home page, the list, search, filters, a product, the cart, the checkout, the policies; Showcase's sample, which sells one product, has no list, category or search, as a store in it has none); nothing acts: nothing is added, priced again, ordered or sent.

The landing's "Templates" section is a deck of cards, one per template, with the template's own name and summary and a thumbnail taken from its sample store. The visitor flicks the card on top away, or says what they sell (the templates' own `productTypes`) and the template made for it is dealt; one made for by two templates deals the other when pressed again. Opening a card shows the sample store live in a dialog over the page, in the page's language, on a computer's screen or a phone's, with the other templates as tabs; a link opens it in a new tab instead.

## Flow

```mermaid
flowchart LR
  L[Landing: a template's card] -->|Look inside: a frame in a dialog, or a new tab| D["demo.&lt;stores domain&gt;/&lt;template&gt;[/ar]"]
  D --> P[proxy: decide]
  P -->|GET| R["/demo/&lt;template&gt;/&lt;lang&gt;/… rewritten"]
  P -->|POST add to cart| C[303 to the sample cart]
  P -->|anything else sent| F[403]
  R --> S[page-data: the template's sample, as the API's answers]
  S --> T[the template draws it]
```

## Rules

- **The sample is the template's.** A template is not complete without one (`every-template.test.tsx`: it fits the template's settings, every word is in both languages, its products are in its categories and filters, its cart has something that can be bought). The sites app holds no sample data: `lib/demo/demo-store.ts` only turns a template's sample into the shapes the API answers with (ids and product keys made from places in it, the same every time), and `lib/demo/demo-reads.ts` narrows, sorts and pages it the way a store's list does.
- **It can be reached, by nobody.** Each sample carries whole contact details in the real shape (`demoContact`): numbers that are no one's, an email on a domain kept for examples, a shown address with no map link, and hours, so the contact page and the footer can be looked at ([business-details.md](../business-details.md)).
- **The API is never asked.** The demo store's id is `demo:<template>`; every reader in `page-data.ts` answers it from the sample, and the proxy asks no lookup for the demo host.
- **Nothing acts.** The cart is filled from the start. The buy button's form posts to the demo's own `api/cart`, which leads to the filled cart (303) and keeps nothing; any other request that is not a read is refused (403), and a read of `api/cart` is a 404. The cart's forms are switched off and the checkout's form can be filled but not sent; the checkout prices nothing again. There is no account and no "Report this store".
- **It says it is a sample in its own words.** Each sample's announcement line, at the top of its pages, says that nothing is sold. The platform adds no bar of its own: templates are changed where the sample was opened from.
- **Not for search engines, and may be framed.** Every demo answer carries `x-robots-tag: noindex, nofollow` and `frame-ancestors *` (`DEMO_HEADERS`), so the landing may show one in a frame.
- **The host.** `demo` is a reserved slug (`RESERVED_SLUGS`), so no store takes it. The demo's root opens the default template (`DEMO_HOME`); a template's default language (English) is at its root and Arabic under `/ar`. An unknown template or a sample product that is not there gets a 404, the second drawn as the template's own "not found".
- **Pictures.** The sample's photos and its logo are files kept with the package (`packages/templates/demo-pictures/<template>/<name>/`), in the sizes a store's public copies have (`DEMO_PICTURE_FILES`), named once in the sample and pointed at by the id `demoPictureId` makes from the name. The sites app serves them on the demo host at a store's own picture addresses (`/<template>/media/<id>/<version>/<file>`, kept for a year, the version `DEMO_PICTURE_VERSION`), so the templates draw them with no change. Every photo is from Wikimedia Commons, CC0 or public domain; each one's source is in `demo-pictures/SOURCES.md`. The logos are drawn for the samples (`logo/logo.svg`), with the tab icons and share picture made from them.
- **Pages of a list.** A sample list shows 6 products a page (`DEMO_PAGE_SIZE`), fewer than a store's 24, so a sample of a few products still shows its pages; a sample of more than 24 (Bazaar's) is paged as a store is. Its lists are drawn in the browser as a store's are ([storefront-catalog.md](../commerce/storefront-catalog.md)), asked of the demo's own list call (`/<template>/api/products`).
- **Thumbnails** are taken from the sample stores, the top of each home page in each language, by `pnpm --filter @orvistra/sites thumbnails` with the sites app running, and kept in `packages/templates/thumbnails/<key>.<lang>.jpg`. Take them again when a template's look or its sample changes. The landing reads them through `@orvistra/templates/thumbnails/*`; a public template with no thumbnails is left out of the landing's cards until they are added (`apps/landing/lib/templates.ts`), and is a type error in the dashboard's `thumbnails.ts`. A template made for one merchant (`private`) has no sample store: the demo host answers 404 for it (`isDemoTemplate`), and it has no card.
- **The dashboard's link.** Each template's entry in the store's templates (`SiteTemplateDto.demo`) is its sample store's address, made by the API from the stores' domain (`demoUrl`); the templates page's View dialog opens on it, with a switch to the store itself in that template ([templates.md](templates.md)).
- **The landing's link** is `STORE_DEMO_URL` (locally the sites app's demo host). Without it in production, the cards open nothing and show no link.

## Routes

### Pages

All on `demo.<stores domain>` (locally `demo.localhost:3001`), open to anyone.

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| sites | `/` | anyone | redirect to the default template (`DEMO_HOME`) |
| sites | `/<template>[/ar]` and its pages (`app/demo/[template]/[lang]/[[...path]]`) | anyone | 404 for an unknown or private template (the platform's notice); the template's own "not found" for a page it has not; `/<template>/en` redirects to `/<template>` |
| sites | `/<template>[/ar]/products`, `/categories/…`, `/search`, `/products/<slug>-<key>` (`app/demo/[template]/[lang]/-/catalog/[...path]`) | anyone | the template's "not found" (404) for a sample product or category that is not there, and for a list, category or search in a template that has none |
| sites | `/<template>[/ar]/cart`, `/checkout` | anyone | the filled cart and the checkout that sends nothing |
| sites | `GET /<template>/api/products` | the sample list's own page, in the browser | a sample list, read from code |
| sites | `GET /<template>/media/<id>/<version>/<file>` | anyone | 404 for a picture the sample has not |
| sites | `POST /<template>[/ar]/api/cart` | a product's form | 303 to the cart; a `GET` is 404 |
| sites | any other request that is not a `GET` or `HEAD` | nobody | 403 |
| landing | `/`, `/ar` (the "Templates" section) | anyone | a card with no link where `STORE_DEMO_URL` is not set in production |

### API

None of its own: the demo asks the API nothing. The dashboard's link comes with `store_siteTemplates` ([templates.md](templates.md)).

## Actions

| Action | Where, who | Calls | While waiting | Result |
| --- | --- | --- | --- | --- |
| Look at another template | landing, the deck: flick the card, the arrows, or a kind of product; anyone | none | - | that template's card on top, its name and summary beside it |
| Open a template's sample store | landing, "Look inside" or the card on top; anyone | none (a frame on `STORE_DEMO_URL/<template>[/ar]`) | the loader; after 12 seconds a line that it is slow, and "Try again" (a frame on another address never says that it failed) | the sample store in a dialog; "Open in a new tab" is a link to the same address |
| View a template's sample store | dashboard, templates page, "View"; anyone in the workspace | none (a frame on `SiteTemplateDto.demo`) | the frame loads | the sample store in the dialog, with a switch to "Your store" ([templates.md](templates.md)) |
| Add a sample product to the cart | demo, a product's buy form; anyone | `POST /<template>[/ar]/api/cart` on the demo host | waits | the filled cart is shown; nothing was added. In Bazaar nothing is sent: a line says that in a real store it is now in the cart |
| Change the cart, place the order | demo, cart and checkout; anyone | none: the cart's forms are switched off and the checkout's form is not sent | - | nothing |
| Change template or language | the landing's dialog (its tabs) for a template, the store's own header for the language; anyone | none (links) | the browser's own | the other template's sample store, or the same page in the other language |

## Tests

- `@orvistra/templates`: `every-template.test.tsx` (each template's sample store fits it, in both languages).
- Sites unit: `lib/demo/demo.test.ts` (the demo host's addresses, nothing acting, every template's sample as the API would answer: lists, search, filters, sorting, a product by its key, the cart's sums).

## Code map

<!-- code-map
start: apps/sites/lib/demo-rules.ts
files:
  apps/sites/lib/demo-rules.ts
  apps/sites/lib/demo/**
  apps/sites/app/demo/**
  apps/sites/scripts/template-thumbnails.mjs
  packages/templates/src/kit/demo.ts
  packages/templates/src/*/demo.ts
  apps/landing/lib/templates.ts
  apps/landing/components/home/store.tsx
  apps/landing/components/home/template-*
  apps/landing/lib/use-deck.ts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/sites/lib/demo-rules.ts`. The demo stores (docs/features/sites/demo.md): one sample store drawn in each template, at `demo.<stores domain>/<template>/…`, so anyone can look at a template before having a store. Pure: no settings, no lookups.

**`apps/landing/components/home/`**

| File | What it is for |
| --- | --- |
| `store.tsx` | The store's templates, each shown by its own sample store, then what every store has. |
| `template-dialog.tsx` | A template's sample store, live in a dialog over the page (docs/features/sites/demo.md): every page of it can be opened, on a computer's screen or a phone's, and the other templates are one press away. |
| `template-showcase.tsx` | The store's templates as a deck to play with (docs/features/sites/demo.md): flick the card on top away, or say what you sell and the template made for it is dealt. |

**`apps/landing/lib/`**

| File | What it is for |
| --- | --- |
| `templates.ts` | The store's templates as the landing's home page shows them (docs/features/sites/demo.md): each one's own name and summary, its thumbnail and the address of its sample store. |
| `use-deck.ts` | A deck of `count` cards of which one is on top: it can be pulled off by hand, or another card asked for. The card on top leaves to a side first, then goes to the back while the asked one takes its place. |

**`apps/sites/app/demo/[template]/[lang]/`**

| File | What it is for |
| --- | --- |
| `layout.tsx` | Around every page of the sample store in one template (docs/features/sites/demo.md): the same document, look and platform footer as a store's. That it is a sample is said by the store's own announcement line. |

**`apps/sites/app/demo/[template]/[lang]/-/catalog/[...path]/`**

| File | What it is for |
| --- | --- |
| `not-found.tsx` | A sample product or category that is not there: the template's own "not found" page, with a real 404. |
| `page.tsx` | The sample store's catalog pages (docs/features/sites/demo.md): its products, categories, search and each product, as a store's are drawn. |

**`apps/sites/app/demo/[template]/[lang]/[[...path]]/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | Every page of the sample store its template draws (docs/features/sites/demo.md), under the template's own address. Read from code: it is the same for every visit. |

**`apps/sites/app/demo/[template]/[lang]/cart/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | The sample cart (docs/features/sites/demo.md): already filled, drawn as a store's cart is, with its forms switched off. |

**`apps/sites/app/demo/[template]/[lang]/checkout/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | The sample checkout (docs/features/sites/demo.md): the form can be filled and looked at; nothing is priced again and nothing is placed. |

**`apps/sites/app/demo/[template]/api/product/`**

| File | What it is for |
| --- | --- |
| `route.ts` | One sample product's choices, for a card's dialog in the browser (docs/features/sites/demo.md). |

**`apps/sites/app/demo/[template]/api/products/`**

| File | What it is for |
| --- | --- |
| `route.ts` | One of the sample store's lists, for its page in the browser (docs/features/sites/demo.md). |

**`apps/sites/app/demo/[template]/media/[...path]/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A sample store's picture (docs/features/sites/demo.md): the files kept with its template. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `demo-rules.ts` | The demo stores (docs/features/sites/demo.md): one sample store drawn in each template, at `demo.<stores domain>/<template>/…`, so anyone can look at a template before having a store. Pure: no settings, no lookups. |

**`apps/sites/lib/demo/`**

| File | What it is for |
| --- | --- |
| `demo-pictures.ts` | A sample store's picture (docs/features/sites/demo.md), from the files kept with its template (`packages/templates/demo-pictures/<template>/<name>/`). |
| `demo-reads.ts` | The demo's answers (docs/features/sites/demo.md): a template's own sample store, read the way a store's pages read the API, so a demo page is drawn by the same code. Pure: no request, no clock. |
| `demo-store.ts` | A template's sample store (`demo` on the template, docs/features/sites/demo.md) in the shapes the API answers with, so a demo page is drawn by the same code as a real store's. |

**`apps/sites/scripts/`**

| File | What it is for |
| --- | --- |
| `template-thumbnails.mjs` | Takes each template's thumbnail (docs/features/sites/demo.md): the top of its demo store's home page, in each language, saved with the template (`packages/templates/thumbnails/<key>.<lang>.jpg`). |

**`packages/templates/src/bazaar/`**

| File | What it is for |
| --- | --- |
| `demo.ts` | Bazaar's sample store (docs/features/sites/demo.md): everything for the house in eight sections, enough on the shelves to look like the kind of store the template is for. |

**`packages/templates/src/essential/`**

| File | What it is for |
| --- | --- |
| `demo.ts` | Essential's sample store (docs/features/sites/demo.md): a home goods shop with a story to tell, which is what Essential's full home page is for. Made up: no such business. |

**`packages/templates/src/horizon/`**

| File | What it is for |
| --- | --- |
| `demo.ts` | Horizon's sample store (docs/features/sites/demo.md): a small perfumery whose four scents are the hours of a night in the Western Desert, a collection with a story to scroll through, which is what Horizon's pages are for. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `demo.ts` | A sample store's contact (docs/features/business-details.md): made-up values in the real shape, its address shown, so a template's contact page and footer can be looked at whole. |

**`packages/templates/src/premiere/`**

| File | What it is for |
| --- | --- |
| `demo.ts` | Premiere's sample store (docs/features/sites/demo.md): a workshop that makes one brass lantern, whose film comes apart, closes and lights as the page scrolls. Made up: no such business and no such lantern. |

**`packages/templates/src/showcase/`**

| File | What it is for |
| --- | --- |
| `demo.ts` | Showcase's sample store (docs/features/sites/demo.md): a pottery that makes one thing, the clay water jug (a qolla), in three finishes, which is what Showcase's one-product pages are for. Made up: no such business. |

**Tests**

- `apps/sites/lib/demo/demo.test.ts`
<!-- /code-map -->
