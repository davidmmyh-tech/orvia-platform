# A store's site for search engines

**Status:** built 2026-12-19 (plan 10, stage 7). The first showing to merchants is the owner's to run ([first-showing.md](first-showing.md)); nothing is written there yet.

Parts of [Websites and stores](README.md). Depends on [templates.md](templates.md) and [publishing.md](publishing.md).

## What it is

Everything a published store tells a search engine and whoever one of its links is shared with: each page's title, description, one address and the same page in the store's other language; a sitemap and a robots.txt on the store's own host; who the store is, as data, on its home page. The platform builds all of it from the store's data. A template draws none of it and can change none of it. Publishing also makes the store's address the brief's "where to send people".

## Flow

```mermaid
sequenceDiagram
  participant C as Crawler or visitor
  participant S as Sites app
  participant A as API
  C->>S: GET <slug>.<stores domain>/robots.txt
  S-->>C: every page allowed, the calls and the report form not, and the sitemap's address
  C->>S: GET /sitemap.xml
  S->>A: the store's site (kept under the store's tag, like its pages)
  S-->>C: every page once per language, each naming the page in both, with the store's last change
  C->>S: GET /about
  S-->>C: the page: one h1, title, description, canonical, hreflang, Open Graph, "index, follow"
  C->>S: GET /
  S-->>C: the same, with Organization and WebSite data
```

## Rules

**What a page says of itself.**

- **Title and description:** what the merchant wrote for the page, in the page's language or the store's default one; otherwise the page's name and the store's, and what the store sells from the brief, cut at a word to 160 characters. The home page's fallback title is the store's name alone.
- The merchant writes them for the home, about and contact pages, in the editor's "Search results and shared links" group: 60 characters for a title, 160 for a description, each language its own. A policy page's are its name and the store's.
- They are stored with the store (`site.seo`), not with a template's settings, so they stay when a store changes its template. A template marks which of its settings are a page's title or description (`Field.seo`); the platform finds them by that mark. This is a mark on a text setting and not a field kind of its own: the editor, the saving rules and the fill action treat them as the texts they are.
- The Web designer writes them from the brief when it drafts the site, like any text the brief gives.
- **One address:** each page names its canonical address on the store's public host, so the same page reached with a tracking tag is one page. A page that is at no address (the store's "not found") names none.
- **Languages:** a store with two languages names the page in each (`hreflang`) and the default language's as `x-default`. A store with one names no other.
- **Shared links** (Open Graph): the title, the description, the page's address, the store's name, the language with the store's country (`ar_EG`), and the logo as the picture when the store has one.
- One `h1` on every page, the template's "not found" included (a template's test).

**What is listed.**

- A public store's pages say "index, follow". The store's "not found" page, the report form and the preview say "noindex"; so does every notice page the proxy answers (unavailable, no store).
- **Stores are listed only where the sites app is told to** (`STORES_INDEXABLE=true`). Off by default: every page then says "noindex" and robots.txt refuses every crawler. Staging runs with it off, so test stores never reach a search result. It is turned on only on the server that serves real stores.
- **robots.txt**, per host: every page allowed; `/api/` and the report form not; the sitemap's address.
- **The sitemap**, per host: every page the platform lists, once per language, each with the same page in the store's other language and the day the store or its settings last changed (`StoreSiteDto.updatedAt`); a custom page that is listed too, with its own day ([custom-pages.md](custom-pages.md)). Only the pages the store's template has (`uses`). Built from the site as it is kept for the store's pages, so the save that clears them clears it. A host that is no store's, and the preview host, have neither file.
- **Structured data**, on the home page only: `Organization` (name, address, logo when there is one, what it sells, the social pages it lists, its phone and email, and its address as a `PostalAddress` only while the business shows it: [business-details.md](../business-details.md)) and `WebSite`. From the store's data only: no rating, no review, no price. Written so no text in it can end its `<script>`.

**The catalog's pages** ([storefront-catalog.md](../commerce/storefront-catalog.md)).

- A product's title is its name and the store's; its description is the product's own, or what the store sells. A shared link shows the product's first picture in place of the logo.
- **One address per product and per list.** A variant, a sort, a price range and a spec are ways of looking at a page: such an address says "noindex" and names the product, or the list it narrows, as its canonical. A list's further pages are listed, each at its own address. A search's results are never listed.
- **Structured data:** a product page carries `Product` (name, description, pictures, the store as its brand, and one `Offer`, or an `AggregateOffer` over its variants, with the price, the currency and whether it can be bought) and a `BreadcrumbList`; a category page the `BreadcrumbList`. When the address names a variant, the offer is that variant's: what is said is what the page shows. No rating, no review.
- The sitemap also lists the products page (once the store shows a product), each category and each product, with the day each last changed. robots.txt closes `/search`, `/cart`, `/checkout`, `/account` and `/orders`, in either language. A placed order's page is at `/order`, which the `/orders` line does not match: it is kept out of search by the layout's `noindex` only.

**The brief's link** ("where to send people", `business.sendTo`).

- **Publishing a store sets it to the store's address, whatever was there** (owner, 2026-12-19). The publish dialog says so before the person confirms.
- After that the link follows the store only while it is still the store's address: a changed address is followed; unpublishing, or staff taking the address back, clears it. A link the person typed since is theirs and is never touched.
- A suspended or unavailable store leaves the link as it is: both are expected to end.
- A brief with no business section yet has nowhere to keep the link: nothing is written, and the store is published all the same. Writing the brief never fails a publish; a failure is logged (`store.brief_link_failed`).

**Telling a search engine.** The dashboard's publishing card, on a public store, says how to add the store to Search Console, with the sitemap's address. Orvistra submits nothing itself.

## Routes

### Pages

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| sites | `<slug>.<STORES_DOMAIN>/sitemap.xml` (the store's sitemap) | anyone | 404 on a host that is no public store's, the preview's included |
| sites | `<slug>.<STORES_DOMAIN>/robots.txt` (the store's robots.txt) | anyone | the same |
| dashboard | `/w/{workspaceId}/website` (the publishing card's note, on a public store) | anyone who can open the workspace | home, for a workspace the user cannot open; a notice with `sites` off ([store.md](store.md)) |
| dashboard | `/w/{workspaceId}/website/editor` ("Search results and shared links") | anyone who can open the workspace; the settings: owner and admins | as the editor ([editor.md](editor.md)) |

### API

No new endpoint. `GET /v1/storefront/store/site` answers `updatedAt`; `store_publish`, `store_unpublish`, `store_save` and the admin's address take-back write the brief's link; so does a store's own domain going live, being lost or being let go ([own-domains.md](own-domains.md)), since the store's address is then another.

## Settings

| App | Setting | What |
| --- | --- | --- |
| sites | `STORES_INDEXABLE` | `true`: stores served here may be listed. Unset or `false`: none is |

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Write a page's title or description | the editor, "Search results and shared links" | `store_saveSite`, like any setting | none: saved in the background | in the page's tags within seconds on a public store; too long is said under the field |
| Publish | the publishing card | `store_publish` | the dialog's button is loading | the store is public, and the brief's link is its address |

## Later

- A share picture of the merchant's choosing, apart from the logo.
- Entries in [later-decisions.md](../../later-decisions.md): submitting a sitemap for the merchant; a share picture of the merchant's choosing; the brief's link while a store is suspended or unavailable.

## Tests

- `@orvistra/templates`: `kit/seo.test.ts` (found by the mark, language fallback, both settings per page, a long fact cut at a word); `essential/view/view.test.tsx` (one `h1` on every page).
- Sites: `seo.test.ts` (sitemap for one and two languages, robots.txt on and off, structured data from data only, safe inside a script), `site.test.ts` (canonical, `hreflang` with `x-default`, Open Graph, listed or not, what the merchant wrote and the fallbacks), `settings-rules.test.ts` (`STORES_INDEXABLE`), `store-routes.test.ts`; e2e `seo.spec.ts` (every page of a published store in both languages, a one-language store, "not found" and the report form not listed, the home page's data, the sitemap and robots.txt, none on a host that is no store's or the preview).
- API integration: `store.int-spec.ts` (the brief's link set on publish over a typed one, followed, cleared, a link typed since left alone, a brief with no business section), `store-abuse.int-spec.ts` (cleared when an address is taken back), `store-site.int-spec.ts` (the settings saved with the store, the bound, `updatedAt` moves with a save).
- Dashboard: `publish.card.test.tsx` (the note with the sitemap's address on a public store only, Arabic, what the dialogs say of the brief's link).

## Code map

<!-- code-map
start: apps/sites/lib/seo.ts
files:
  apps/sites/lib/seo.ts
  apps/sites/lib/seo.test.ts
  apps/sites/app/[store]/sitemap.xml/**
  apps/sites/app/[store]/robots.txt/**
  apps/sites/e2e/seo.spec.ts
  apps/api/src/modules/core/sites/domain/store-brief-link.ts
  packages/templates/src/kit/seo.ts
  packages/templates/src/kit/seo.test.ts
uses:
  core/brief: the brief's "where to send people", set to the store's address
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/sites/lib/seo.ts`. What a store's host tells a search engine beside its pages (docs/features/sites/seo.md): the sitemap, robots.txt and the home page's structured data.

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `store-brief-link.ts` | The brief's "where to send people" and the store (docs/features/sites/seo.md). Publishing a store makes its address that link, whatever was there (owner, 2026-12-19). |

**`apps/sites/app/[store]/robots.txt/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A store's robots.txt (docs/features/sites/seo.md). The same for every store but its sitemap's address. |

**`apps/sites/app/[store]/sitemap.xml/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A store's sitemap (docs/features/sites/seo.md): every page, category and product once per language. Built from the site as it is kept for the store's pages, so a save that clears them clears this too. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `seo.ts` | What a store's host tells a search engine beside its pages (docs/features/sites/seo.md): the sitemap, robots.txt and the home page's structured data. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `seo.ts` | The page's own title and description, in the page's language or the store's default one. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/brief` | the brief's "where to send people", set to the store's address | `Briefs` |

**Tests**

- `apps/sites/e2e/seo.spec.ts`
- `apps/sites/lib/seo.test.ts`
- `packages/templates/src/kit/seo.test.ts`
<!-- /code-map -->
