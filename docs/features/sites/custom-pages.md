# Custom pages

**Status:** built 2026-12-20 (plan 10, stage 22). Behind the `site_pages` flag. New Arabic texts need native review.

Depends on [templates](templates.md) and [the Web designer](fill.md).

## What it is

A campaign's landing page or an extra page of a store, made in a visual editor or written by the Web designer. It is the one place in a store where HTML and CSS come from outside a template.

## Flow

```mermaid
flowchart LR
    editor[The page editor] --> html[HTML and CSS]
    designer[The Web designer] --> html
    html --> cleaner{The cleaner}
    cleaner -- not listed --> removed[Left out, and said]
    cleaner -- too long, too deep --> refused[Refused whole]
    cleaner --> draft[The draft: a checked tree and its style sheet]
    draft --> preview[The store's preview]
    draft -- publish --> live[The live copy]
    live --> store[The store's page at /pages/slug]
```

## Rules

**No HTML is stored.** What is sent is read with a browser's own rules, and a tree is built from it holding only listed elements, attributes and blocks. An element that is not listed goes with its contents. A page cleaned again is the same page.

**Styles are listed too:** properties, functions and selectors. Every rule is put under the page's own element and every class and id is renamed, so a page can restyle neither the header nor the platform's footer. Nothing can be fixed to the window or load an address.

**The store's look** (owner, 2026-12-20). Colours and fonts are the store's own variables (`--s-…`), mixed or made transparent at most; any other colour or font is dropped.

**Both directions.** Left and right are written as start and end.

**Links** are `https`, `mailto`, `tel`, the store's own paths or a place in the page. **Pictures** are the workspace's files by id, never another host's.

**Live things are blocks:** a product, a buy button, products (of a category or the newest, up to 12), a discount, the WhatsApp button, a video. A page holds only their names, and anything typed inside one is dropped, so no price is ever written in a page.

**Bounds** are in `PAGE_BOUNDS` (`@orvistra/templates`). A page over one is refused, never cut.

**A draft and a live copy.** Saving writes the draft only; publishing copies it. A save names the revision it was made from: another person's save in between answers `page_changed` and overwrites nothing. The title, description, address, menu and search-engine choices apply at once. An address is fixed once its page was published.

**In the store.** A page is at `/pages/{slug}`, in each of the store's languages, inside the store's own header and footer. Text missing in a language falls back to the default one's, marked with its language and direction. The merchant may put a page in the store's menu and choose whether search engines list it; both hold for either kind.

**Drawn, never injected.** `page-view.tsx` writes each element itself and skips any it does not know, whatever is stored. The page sits in a box with `contain: layout paint` on the element, so no style of it covers the header or the footer. A block with nothing to show (a product taken off the store) is left out. A video's player loads when a person opens it.

**One look.** A page with no style of its own takes the template's (`customPage.css` of its definition). The store and the editor's canvas use that same sheet. It is the platform's rules (`pageCss`), which every template has, with the template's own after them, so a page keeps its layout when the store changes template. The live blocks inside a page are drawn by the template and the page's type is not for them.

**Who.** Any member reads pages; the owner and admins change them. With the flag off nobody changes a page and every page is gone from its store; nothing is deleted.

## The editor

In the dashboard at `/w/:id/website/pages` (the list) and `/pages/:pageId` (one page). It is built on GrapesJS, loaded only when a page is opened.

- **The panels are ours.** The library's own panels, styles, icons and telemetry are off, and it asks no other host for anything.
- **Few choices.** A person adds a ready section or a live block, writes on the page itself, and picks from short lists (size, position, space, one of the store's colours). Nobody types CSS, a colour or a font.
- **The canvas is the store's look:** the template's sheet with the store's colours and fonts, right to left for Arabic, at the width of a computer or a phone.
- **Saving:** 1.2 seconds after the last change, one save at a time. What the cleaner left out is said. If another person saved in between, this editor stops and offers to open their version.
- **Each language has its own page.** An empty one can start from the other's.

## The Web designer

```mermaid
sequenceDiagram
    actor P as Owner or admin
    participant D as Page editor
    participant A as API
    participant W as Worker
    P->>D: asks, with a note
    D->>A: pages_ask
    A->>W: pages.write-page
    W->>W: the template's instructions, the brief, the page as it is
    W->>W: the Designer makes the pictures the answer asks for
    W->>A: the answer, cleaned, its pictures in place, as the draft of every language
    D->>A: pages_run, every 2 seconds while it goes
    P->>D: reads it, publishes it, or puts the old page back
```

- **It keeps the template's identity.** Each template carries its own instructions for custom pages (`customPage.instructions`), given at every run with the brief. What it writes goes through the same cleaner as a person's page.
- **It names only what the store has:** products, categories and discounts are offered to it under short names, never ids. A name it was not given places nothing.
- **It writes a draft, never a public page.** The old draft is kept with the run and can be put back until the page is saved again.
- **One run at a time for a page** (`page_run_going`). The page is not edited while it is written. A run with no answer after `PAGE_RUN_STUCK_MINUTES` counts as failed.
- **Credits:** the run's real cost, said when it ends. An answer that held no page is charged, as the model did answer.
- **Its pictures are the Designer's** (owner, 2026-12-20). The Web designer says where each goes, its shape and what it should show; the Designer makes it; it is on the page when the page is saved. Up to `PAGE_PICTURES_MAX` for a page, one picture serving every language, never of a particular product (a product's own photo comes with its block).
- **Pictures are a choice in the dialog:** on for a page with none, off for a page that has some. Those on the page stay either way. A campaign's page always asks for them.
- **A picture that cannot be made never costs the page.** Its place goes, with no gap left, and the end says how many of how many were made and why. Where pictures cannot be made at all, the Web designer is not told of them. None is made for an answer that held no page.
- **A page's pictures are kept.** What the team makes is deleted after some days unless saved ([files](../files-and-storage.md)); one put on a page is saved then, and counts in the account's storage. With no room it is left out (`storage_full`).
- **A campaign's landing page** is a task of the Team lead's plan ([plan and tasks](../plan-and-tasks.md)). It makes the campaign's page as a draft; asking for changes writes that same page again. Such a task is offered only when the workspace has a store and `site_pages` is on. A task that fails leaves no empty page.

## For staff

The admin's Stores page counts pages kept and public, and the last 30 days' runs that wrote a page or none (`GET /v1/admin/store-pages/numbers`). Runs are deleted after 90 days.

## API

| Route | What it does |
| --- | --- |
| `GET, POST /v1/workspaces/:w/store/pages` | The store's pages; a new one |
| `GET, PATCH, DELETE …/pages/:id` | One page with its draft; its settings; removal |
| `PUT …/pages/:id/draft` | Saves a draft and says what was left out |
| `POST …/pages/:id/publish`, `…/unpublish` | Shows it, takes it off |
| `GET, POST …/pages/:id/run` | The Web designer's last run; asks for one |
| `POST …/pages/:id/run/undo` | Puts back the draft the last run replaced |
| `GET /v1/storefront/pages` | The public pages, for the menu and the sitemap |
| `GET /v1/storefront/pages/:slug` | One page with what its blocks show now; `?show=draft` for the preview |

## Tests

- API unit: `page-cleaner.spec.ts` (attacks on the HTML and the CSS, the blocks, the bounds, a page cleaned twice), `page-run-rules.spec.ts` (what the Web designer is told, reading its answer and its pictures), `page-rules.spec.ts` (pictures put in place, or taken out).
- API integration: `store-pages.int-spec.ts` (drafts, revisions, publishing, roles, one store from another, the flag, the blocks' data), `store-page-runs.int-spec.ts` (a run, its credits, its pictures made, refused and with no room, putting back, failures, a campaign's task).
- Dashboard: `pages.page.test.tsx`, `page-editor.test.tsx`, `element-rules.test.ts`; e2e `custom-pages.spec.ts` with the real canvas, in Arabic and in the dark too.
- Templates: `custom.test.tsx`. Sites: `custom-page-view.test.ts`, `store-routes.test.ts`, `seo.test.ts`; e2e `custom-pages.spec.ts`.

## Code map

<!-- code-map
start: apps/api/src/modules/core/pages/domain/store-pages.ts
files:
  !apps/api/src/modules/core/pages/domain/page-proposals.ts
  !apps/api/src/modules/core/pages/domain/page-run-feedback.ts
  apps/api/src/modules/core/pages/**
  apps/api/src/modules/customer/site/features/store-pages/**
  apps/api/src/modules/storefront/pages/**
  apps/api/src/modules/admin/sites/features/page-numbers/**
  apps/api/test/integration/store-pages.int-spec.ts
  apps/api/test/integration/store-page-runs.int-spec.ts
  apps/admin/src/modules/sites/features/stores/page-numbers.tsx
  apps/dashboard/src/modules/site/features/page-editor/**
  apps/dashboard/src/modules/site/features/pages/**
  apps/dashboard/src/modules/site/shared/page-state.ts
  apps/dashboard/src/modules/site/shared/pages-queries.ts
  apps/dashboard/src/modules/site/shared/pages.service.ts
  apps/dashboard/src/modules/site/pages-messages.ts
  apps/dashboard/e2e/custom-pages.spec.ts
  packages/templates/src/kit/page-tree.ts
  packages/templates/src/kit/page-view.tsx
  packages/templates/src/kit/page-blocks.tsx
  packages/templates/src/kit/page-sections.ts
  packages/templates/src/kit/custom-page-css.ts
  packages/templates/src/essential/custom-page.ts
  packages/templates/src/showcase/custom-page.ts
  packages/templates/src/essential/custom-sections.ts
  packages/templates/src/essential/view/custom.tsx
  packages/templates/src/essential/view/custom.test.tsx
  apps/sites/lib/custom-page.ts
  apps/sites/lib/custom-page-view.ts
  apps/sites/lib/custom-page-view.test.ts
  apps/sites/e2e/custom-pages.spec.ts
uses:
  core/sites: the store a request acts for, its pictures, the Designer's part, and clearing its kept pages
  core/commerce: the products, lists and discounts a page shows, and how an address is written
  core/files: a picture on a page is kept
  core/flags: `site_pages` closes custom pages
  core/team: the Web designer's instructions, and the landing page a campaign's task makes
  core/brief: what the Web designer writes a page from
  core/ai: the model's answer and its credits, and the campaign a landing page is for
  providers/ai: the turns sent to the model
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is, for the audit record
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/pages/domain/store-pages.ts`. A store's custom pages as its owner works on them (docs/features/sites/custom-pages.md).

**`apps/admin/src/modules/sites/features/`**

| File | What it is for |
| --- | --- |
| `stores/page-numbers.tsx` | Custom pages across every store (sites/custom-pages.md): how many are kept and public, and the Web designer's runs of the last 30 days. Counts only; no page is read here. |

**`apps/api/src/modules/admin/sites/features/`**

| File | What it is for |
| --- | --- |
| `page-numbers/page-numbers.controller.ts` | Custom pages across every store, for staff (docs/features/sites/custom-pages.md). Counts only: no page is read here. |

**`apps/api/src/modules/core/pages/`**

| File | What it is for |
| --- | --- |
| `pages.jobs.module.ts` | The custom pages' job processor: the Web designer's runs. Only the worker imports this. |
| `pages.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | A store's custom pages (docs/features/sites/custom-pages.md). |

**`apps/api/src/modules/core/pages/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `errors.ts` | The refusals of a store's custom pages, each with its `errorCode` (docs/features/sites/custom-pages.md). |  |
| `page-cleaner.ts` | A custom page made safe (docs/features/sites/custom-pages.md): the HTML of the page editor or of the Web designer is read as a browser would read it, and a tree is built from it that holds only what is listed here. |  |
| `page-css.ts` | A custom page's style sheet made safe (docs/features/sites/custom-pages.md). |  |
| `page-rules.ts` | What a store's custom pages may be (docs/features/sites/custom-pages.md). Pure: no database, no clock. |  |
| `page-run-rules.ts` | The rules of the Web designer's pages (docs/features/sites/custom-pages.md): what is asked, and how an answer is read. Pure: no database, no clock. |  |
| `page-run.dto.ts` | A run of the Web designer on a custom page (docs/features/sites/custom-pages.md). |  |
| `page-runs.ts` | The Web designer's pages (docs/features/sites/custom-pages.md): a person asks for a page, or asks again with a note, and the worker writes it in every language of the store. | `StorePageRun` |
| `pages.events.ts` | Log event names for a store's custom pages (backend-logging skill). Ids and counts only, never what a page says. |  |
| `public-pages.dto.ts` | A store's custom pages as the stores app draws them (docs/features/sites/custom-pages.md). |  |
| `public-pages.ts` | A store's custom pages as its visitors read them (docs/features/sites/custom-pages.md): the page as it was published, with what its live blocks show read now. |  |
| `store-pages.dto.ts` | What the dashboard sends and reads for a store's custom pages (docs/features/sites/custom-pages.md). |  |
| `store-pages.ts` | A store's custom pages as its owner works on them (docs/features/sites/custom-pages.md). | `StorePage` |

**`apps/api/src/modules/core/pages/jobs/`**

| File | What it is for |
| --- | --- |
| `write-page.processor.ts` | Runs the Web designer's pages (docs/features/sites/custom-pages.md): one job, one run. Never retried: a run records its own failure, and the person asks again. |

**`apps/api/src/modules/customer/site/features/`**

| File | What it is for |
| --- | --- |
| `store-pages/store-pages.controller.ts` | A store's custom pages in the dashboard (docs/features/sites/custom-pages.md): anyone who can open the workspace reads them; the account's owner and admins write and publish them. |

**`apps/api/src/modules/storefront/pages/`**

| File | What it is for |
| --- | --- |
| `pages.module.ts` | A store's custom pages, for the stores app (docs/features/sites/custom-pages.md). |

**`apps/api/src/modules/storefront/pages/features/`**

| File | What it is for |
| --- | --- |
| `public-pages/public-pages.controller.ts` | A store's custom pages, for the stores app to draw (docs/features/sites/custom-pages.md). |

**`apps/dashboard/src/modules/site/`**

| File | What it is for |
| --- | --- |
| `pages-messages.ts` | Strings of a store's custom pages and their editor (`pages.*`). Arabic copy needs native review before launch. |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `page-editor/add-panel.tsx` | What can be added to the page: the template's ready sections, then the store's live things. Pressing one adds it after what was last chosen; it can also be dragged to its place. |
| `page-editor/ask-designer.dialog.tsx` | Asks the Web designer to write the page, or to write it again (sites/custom-pages.md): what it does, that it uses credits, whether the Designer makes pictures for it, and room for a note. UI only. |
| `page-editor/ask-designer.schema.ts` | Asking the Web designer for a page (sites/custom-pages.md). Pure. |
| `page-editor/block-fields.tsx` | What each live block of a page shows, chosen from the store's own products, categories and discounts. UI only. |
| `page-editor/canvas-area.tsx` | One language's page on its canvas, and the panel beside it: what can be added, or the choices of what is pressed. UI only. |
| `page-editor/canvas-css.ts` | A page's style sheet between the API's form and the canvas's (sites/custom-pages.md). Pure. |
| `page-editor/canvas-look.ts` | What the canvas's own document needs to look like the store (sites/custom-pages.md): the store's look, its template's sheet and its fonts. |
| `page-editor/canvas.ts` | The page editor's canvas (sites/custom-pages.md): the one file that knows GrapesJS. |
| `page-editor/element-fields.tsx` | A button's words, and where a button or a link leads: a page of the store, another custom page, or an address. |
| `page-editor/element-panel.tsx` | The chosen element's few choices, and what can be done with it. Each applies at once and can be undone. |
| `page-editor/element-rules.ts` | What the page editor lets a person change on each kind of element (sites/custom-pages.md): a few choices, every one of them in the store's own look. Pure. |
| `page-editor/page-editor.page.tsx` | The editor of a custom page (sites/custom-pages.md): the page itself in the middle, and one panel beside it that shows what can be added, or the few choices of what is pressed. |
| `page-editor/page-settings.dialog.tsx` | A page's settings, which apply at once. UI only; see usePageSettings. |
| `page-editor/page-settings.schema.ts` | A page's settings form. Mirrors the API's `PAGE_LIMITS` and its address rule (`core/pages/domain/page-rules.ts`); the API checks again, and alone knows which addresses are taken. |
| `page-editor/use-canvas.ts` | The canvas in a box of the page, its state as React reads it. The library is loaded here, with the store's fonts. |
| `page-editor/use-choices.ts` | What a page's live blocks can show: the store's products, categories and discounts. No markup. |
| `page-editor/use-page-editor.ts` | The page editor's data and saving (sites/custom-pages.md). No markup and no canvas. |
| `page-editor/use-page-run.ts` | The Web designer's runs on a page (sites/custom-pages.md): asking for one, watching it, telling how it ended, and putting the old page back. No markup. |
| `page-editor/use-page-settings.ts` | A page's title, description, address and where it is listed. No markup. |
| `pages/new-page.dialog.tsx` | Starts a page: what it is for and its title. The editor opens with it. |
| `pages/new-page.schema.ts` | The new page form. Mirrors the API's `CreateStorePageDto`: a campaign's page names its campaign. |
| `pages/pages.page.tsx` | A store's custom pages (sites/custom-pages.md): each with its state and address, and the way to add one. UI only. |
| `pages/use-pages.ts` | The list of a store's custom pages, adding one and deleting one. No markup. |

**`apps/dashboard/src/modules/site/shared/`**

| File | What it is for |
| --- | --- |
| `page-state.ts` | A page's state in one tone: public, public with edits visitors do not see yet, or a draft. |
| `pages-queries.ts` | A store's custom pages: the reads with their cache keys (sites/custom-pages.md). |
| `pages.service.ts` | The title, description, address, menu and listing: they apply at once. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `custom-page-view.ts` | From the API's custom page to what a template is handed (docs/features/sites/custom-pages.md): the text of the language asked for, and what each live block shows now. Pure. |
| `custom-page.ts` | A store's custom page as one visit asks for it (docs/features/sites/custom-pages.md). Server only. |

**`packages/templates/src/essential/`**

| File | What it is for |
| --- | --- |
| `custom-page.ts` | How a custom page looks in Essential before it has a style of its own: the platform's sheet as it is. The store's page and the page editor's canvas use this same one. |
| `custom-sections.ts` | Essential's ready sections for custom pages and its instructions for whoever writes one (docs/features/sites/custom-pages.md). |

**`packages/templates/src/essential/view/`**

| File | What it is for |
| --- | --- |
| `custom.tsx` | A custom page in Essential's look: its live blocks are the store's own cards and buttons. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `custom-page-css.ts` | How a custom page looks before it has a style of its own (docs/features/sites/custom-pages.md): type, spacing and buttons in the store's colours and fonts. |
| `page-blocks.tsx` | A custom page (docs/features/sites/custom-pages.md) in a template's look: its style sheet, its own cards and the store's buttons. Every template draws one with this. |
| `page-sections.ts` | The ready sections of a custom page (docs/features/sites/custom-pages.md), made of the `cp-` classes and of live blocks, with words that say what to write there; both languages have the same shape. |
| `page-tree.ts` | A store's custom page as it is stored (docs/features/sites/custom-pages.md): a checked tree and its own style sheet, never HTML. |
| `page-view.tsx` | Draws a custom page's tree (docs/features/sites/custom-pages.md) element by element, inside a box nothing in it can leave. |

**`packages/templates/src/showcase/`**

| File | What it is for |
| --- | --- |
| `custom-page.ts` | How a custom page looks in Showcase (docs/features/sites/custom-pages.md): the platform's sheet, airy, with hairlines and generous space, as its other pages are. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/ai` | the model's answer and its credits, and the campaign a landing page is for | `AiRunner`, `Campaigns`, `MadeBy`, `madeBy` |
| `core/auth` | who the acting person is, for the audit record | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | what the Web designer writes a page from | `Briefs`, `briefIncomplete` |
| `core/commerce` | the products, lists and discounts a page shows, and how an address is written | `Catalogs`, `Discounts`, `StoreCatalog`, `StoreProductCardDto`, `freeSlug`, `isCatalogSlug`, `slugFrom`, `textOf`, `tidyText` |
| `core/files` | a picture on a page is kept | `Files` |
| `core/flags` | `site_pages` closes custom pages | `FeatureFlags` |
| `core/sites` | the store a request acts for, its pictures, the Designer's part, and clearing its kept pages | `DrawnPictures`, `PICTURE_ERRORS`, `PictureError`, `PictureSource`, `StoreChanges`, `StorePictureDto`, `StorePictureSources`, `StoreScope`, `StoreSites`, `Stores`, `inStore`, `pictureErrorOf`, `templateOf` |
| `core/team` | the Web designer's instructions, and the landing page a campaign's task makes | `LandingPageAsk`, `LandingPageMade`, `LandingPageMaker`, `LandingPages`, `ROLES`, `RoleId` |
| `providers/ai` | the turns sent to the model | `TextTurn` |

**Tests**

- `apps/api/src/modules/core/pages/domain/page-cleaner.spec.ts`
- `apps/api/src/modules/core/pages/domain/page-rules.spec.ts`
- `apps/api/src/modules/core/pages/domain/page-run-rules.spec.ts`
- `apps/api/test/integration/store-page-runs.int-spec.ts`
- `apps/api/test/integration/store-pages.int-spec.ts`
- `apps/dashboard/e2e/custom-pages.spec.ts`
- `apps/dashboard/src/modules/site/features/page-editor/element-rules.test.ts`
- `apps/dashboard/src/modules/site/features/page-editor/page-editor.test.tsx`
- `apps/dashboard/src/modules/site/features/pages/pages.page.test.tsx`
- `apps/sites/e2e/custom-pages.spec.ts`
- `apps/sites/lib/custom-page-view.test.ts`
- `packages/templates/src/essential/view/custom.test.tsx`
<!-- /code-map -->
