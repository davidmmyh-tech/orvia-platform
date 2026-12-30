# Custom pages

**Apps:** api, dashboard, admin, sites (`@orvistra/templates`)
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

**A video block** shows one of two things (owner, 2026-12-25; [videos.md](../videos.md), "On the store"): another host's video, by that host's name and the video's id there (YouTube or Vimeo, as before; a page saved before reads as it did), or one of the workspace's own videos the team made, by its file's id (`{ block: "video", file }`, written `data-file` in the editor). Never both, and never an address. Saving refuses a file that is not a ready video of the workspace (`not_a_video` on `html`) and keeps the ones named (`Files.keepAmong`). The page's answer says what each of its own videos is (`videoFacts`: size, length, poster, copies), and the store plays it with the kit's `StoreVideo` and the player's controls: muted, inline, poster first, nothing read until it is near the screen ([pictures.md](pictures.md), "Videos", for how it is copied and served). A block whose video is gone is left out. The Web designer never adds one: rewriting a page, it may keep a video the page already had.

**Asking the Videographer for a video block** (owner, 2026-12-25; [videos.md](../videos.md), "On the store"). The block's panel has **Ask the Videographer** beside its list of videos: the same window as the site editor's ([editor.md](editor.md), "Asking the Videographer from the setting"), with the studio's ask, the work as it moves and the draft to review. Approving there sets the block to that video (`data-file`, and the address it had is taken off), which is an edit of the draft like any other: saved behind it, and visitors see it once the page is published, said in the window before approving. The window opens only for the block it was asked from, and the ask is the block's while the canvas stands (closing the window or choosing another element loses nothing: the panel says a video is being made, is ready, or was not made). It is not kept past the page being read again, since a canvas's element has no name that lasts: the video is then chosen from the list. With `ai_video` off the panel says so and offers no ask.

**Bounds** are in `PAGE_BOUNDS` (`@orvistra/templates`). A page over one is refused, never cut. A store keeps up to 50 pages and puts up to 5 of them in its menu (`PAGE_LIMITS`, `page-rules.ts`).

**A draft and a live copy.** Saving writes the draft only; publishing copies it. A save names the revision it was made from: another person's save in between answers `page_changed` and overwrites nothing. The title, description, address, menu and search-engine choices apply at once. An address is fixed once its page was published. A page is published only with a title and something to show in the store's default language (`page_not_ready`), and publishing names the revision the person looked at.

**In the store.** A page is at `/pages/{slug}`, in each of the store's languages, inside the store's own header and footer. Text missing in a language falls back to the default one's, marked with its language and direction. The merchant may put a page in the store's menu and choose whether search engines list it; both hold for either kind.

**Drawn, never injected.** `page-view.tsx` writes each element itself and skips any it does not know, whatever is stored. The page sits in a box with `contain: layout paint` on the element, so no style of it covers the header or the footer. A block with nothing to show (a product taken off the store) is left out. A video's player loads when a person opens it.

**One look.** A page with no style of its own takes the template's (`customPage.css` of its definition). The store and the editor's canvas use that same sheet. It is the platform's rules (`pageCss`), which every template has, with the template's own after them, so a page keeps its layout when the store changes template. The live blocks inside a page are drawn by the template and the page's type is not for them.

**Every template has them.** Custom pages are a feature a template may leave out (`uses.customPages`, [templates.md](templates.md), "What a template uses"); Essential, Showcase and Horizon all use them, each with its own sheet, ready sections and instructions (`customPage` on its definition). In a template without them a page's address answers "not found" and the pages are kept.

**Who.** Any member reads pages; the owner and admins change them. With the flag off nobody changes a page and every page is gone from its store; nothing is deleted.

## The editor

In the dashboard at `/w/$workspaceId/website/pages` (the list) and `/w/$workspaceId/website/pages/$pageId` (one page). It is built on GrapesJS, loaded only when a page is opened.

- **The screen** (redesigned 2026-12-27, the same as the site's editor: [editor.md](editor.md), "The screen"). The editor has the whole screen, with no side menu or top bar of the dashboard. One bar holds the way back, the button that hides or shows the side panel, the page's name, state and saving, the canvas's tools in the middle (undo, redo, computer or phone), then the preview, the page's settings and Publish. The side panel has the language edited (a store with two) at its top, what can be added or the choices of what is pressed, and "Ask your Web designer" at its foot. Hidden, the page has the whole width and what was chosen stays chosen. Below 1024px the page is above and the panel under it, so a choice is seen as it is made; hidden, the page has it all.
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
- **It is written to one text of craft** (`PAGE_CRAFT` in `page-kinds.ts`): one job for a page, a first screen that says what this is and what to do, headings that tell the page when read alone, one action in the same words, facts over praise, and a stop when it is said.
- **It is built to its kind** (The kinds of page, below).
- **It names only what the store has:** products, categories and discounts are offered to it under short names, never ids. A name it was not given places nothing.
- **It writes a draft, never a public page.** The old draft is kept with the run and can be put back until the page is saved again.
- **One run at a time for a page** (`page_run_going`). The page is not edited while it is written. A run with no answer after `PAGE_RUN_STUCK_MINUTES` counts as failed.
- **Credits:** the run's real cost, said when it ends. An answer that held no page is charged, as the model did answer.
- **Its pictures are the Designer's** (owner, 2026-12-20). The Web designer says where each goes, its shape and what it should show; the Designer makes it; it is on the page when the page is saved. Up to `PAGE_PICTURES_MAX` for a page, one picture serving every language, never of a particular product (a product's own photo comes with its block).
- **Pictures are a choice in the dialog:** on for a page with none, off for a page that has some. Those on the page stay either way. A campaign's page always asks for them.
- **A picture that cannot be made never costs the page.** Its place goes, with no gap left, and the end says how many of how many were made and why. Where pictures cannot be made at all, the Web designer is not told of them. None is made for an answer that held no page.
- **A page's pictures are kept.** What the team makes is deleted after some days unless saved ([files](../files-and-storage.md)); one put on a page is saved then, and counts in the account's storage. With no room it is left out (`storage_full`).
- **Asked in the chat too.** The Team chat may propose a new page, or a page of that chat written again (`changes`: the note says only what to change, the rest and its pictures stay) (the `page` proposal, [ai-and-chat.md](../ai-and-chat.md), Proposals; `page-proposals.ts`): confirmed by the owner or an admin, an extra page is made and written by this same run, with pictures, as a draft. Its card in the chat (since 2026-12-26) shows the page in the store's preview and asks for changes, another run on the same page; it is never published from there: **Open it to publish** leads to its own page, where that is confirmed. A written page not published yet is in the owner's and admins' "What's waiting for me".
- **A written page can be rated** like a chat reply (`page_run`, [output-feedback.md](../output-feedback.md)), from the notice that says how the run ended.
- **A campaign's landing page** is a task of the Team chat's plan ([plan and tasks](../plan-and-tasks.md)). It makes the campaign's page as a draft; asking for changes writes that same page again. Since 2026-12-25 (plan 17 stage 3) the plan's line may carry what was decided for the page (its brief: what the page is for, and up to 8 sections in order with a line each; [plan and tasks](../plan-and-tasks.md), Briefs): the Web designer is told it with the campaign's direction and writes the page to it, the layout and the words staying its own. Such a task is offered only when the workspace has a store and `site_pages` is on. A task that fails leaves no empty page.

## The kinds of page

A page is one of six kinds (`PAGE_KINDS` in `core/team/domain/page-kinds.ts`). The kind gives the page's sections in order and the fact each needs. A section whose fact was not given is left out, never made up; the first and the last need none, so a page always has a beginning and a way on.

| Kind | For | Leads to |
| --- | --- | --- |
| `offer` | a real offer with its terms | buying what is on offer |
| `launch` | one new thing | buying it, or seeing it whole |
| `collection` | several products together: a collection, a set, a marketplace's picks | choosing one |
| `occasion` | a date people buy for | choosing something in time |
| `story` | who the business is | the products, only at the end |
| `questions` | what people ask before they buy | an answer, then writing to the business |

- **Who chooses:** the Team chat, in a campaign's plan (`kind` in the page's brief) or a proposed page (`pageKind`), shown and changed before confirming; or the person, in the plan page's editor or when asking the Web designer (`kind` of `pages_ask`, kept on the run).
- **Nobody chose:** for a new page the Web designer is told all six and settles on one. A page written again keeps its shape, unless a kind is chosen: it is then brought to that kind.
- **What the person asked for stands over the kind.** Sections decided one by one take the place of the kind's.
- **The limit:** leaving a section out is the Web designer's to do from what it is told; code does not check a page against its kind. Not tried on real models yet.

## For staff

The admin's Stores page (`/stores`) counts pages kept and public, the last 30 days' runs that wrote a page or none, and the runs going now (`GET /v1/admin/store-pages/numbers`, `pages_numbers`, staff admins). Runs are deleted after 90 days (`pages.page_runs`); a page goes when its owner deletes it and with its store (`pages.store_page`).

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/website/pages` | anyone in the workspace (the owner and admins add and delete) | signed out: sign-in. Not their workspace: `/`. `sites` or `site_pages` off: the page says so in its place |
| dashboard | `/w/$workspaceId/website/pages/$pageId` | the same; a member reads that the owner and admins edit, and sees no canvas | the same. No such page: said, with the way back to the list |
| admin | `/stores` (the numbers, on the Stores page) | as the Stores page ([store.md](store.md)); the numbers are answered to staff admins | as the Stores page |
| sites | `/pages/{slug}` on a store's host, and under the other language's code | anyone, for a published page of a public store | the store's "not found" (404): no such page, not published, the flag off, or a template without custom pages |
| sites | the same under `preview.<stores domain>/<token>` | whoever holds the link; it shows the draft | the same |

### API

`{id}` is the workspace. Every customer route answers `sites_closed` or `site_pages_closed` with its flag off, and `store_not_set_up` while the store has no address.

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{id}/store/pages` | `pages_list`; besides the pages it answers `teamDrafts`, how many unpublished pages the team wrote and no person has published (a page whose Web designer's run ended with a draft, or a campaign's landing page whose task is approved): the Dashboard counts them under "Waiting for you" (workspace-home.md, 2026-12-25) | anyone in the workspace |
| `POST /v1/workspaces/{id}/store/pages` | `pages_create` | the account's owner and admins |
| `GET /v1/workspaces/{id}/store/pages/{pageId}` | `pages_get` | anyone in the workspace |
| `PATCH /v1/workspaces/{id}/store/pages/{pageId}` | `pages_save` | the owner and admins |
| `DELETE /v1/workspaces/{id}/store/pages/{pageId}` | `pages_delete` | the owner and admins |
| `PUT /v1/workspaces/{id}/store/pages/{pageId}/draft` | `pages_saveDraft` | the owner and admins (120 a minute) |
| `POST /v1/workspaces/{id}/store/pages/{pageId}/publish` | `pages_publish` | the owner and admins |
| `POST /v1/workspaces/{id}/store/pages/{pageId}/unpublish` | `pages_unpublish` | the owner and admins |
| `GET /v1/workspaces/{id}/store/pages/{pageId}/run` | `pages_run` | anyone in the workspace |
| `POST /v1/workspaces/{id}/store/pages/{pageId}/run` | `pages_ask` | the owner and admins (10 a minute) |
| `POST /v1/workspaces/{id}/store/pages/{pageId}/run/undo` | `pages_undoRun` | the owner and admins |
| `GET /v1/admin/store-pages/numbers` | `pages_numbers` | staff admins |
| `GET /v1/storefront/pages` | `storefront_pages` | the sites app (internal key, store id): the public pages, for the menu and the sitemap |
| `GET /v1/storefront/pages/{slug}` | `storefront_page` | the sites app (internal key, store id): one page with what its blocks show now; `?show=draft` for the preview |

## Actions

Everything waits for the API except what is done on the canvas, which is drawn at once and saved behind it.

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Add a page | the list, the new page dialog (what it is for, its campaign, its title); owner and admins, while the store has room | `pages_create` | waits; the dialog stays | the editor opens on it. `validation_failed` under the fields (a campaign deleted since is said under it). At 50 pages a note stands in the button's place |
| Delete a page | the list, the bin and a confirmation that says when the page is public; owner and admins | `pages_delete` | waits; the dialog cannot close | the list is read again; an error is said in the dialog |
| Edit the page | the editor's canvas and its panel; owner and admins | `pages_saveDraft`, 1.2 s after the last change | drawn at once; the bar says saving, saved or failed | what was left out is said. Refused whole (`too_long`, `too_many_nodes`, `too_deep`, `too_many_pictures`, `too_many_blocks`, `unreadable`) or failed: said, with "Retry". `page_changed`: the editor stops and offers to open the other person's version |
| Ask the Videographer | a video block's panel; owner and admins, with `ai_video` on | `videoWork_options`, `videoWork_ask`, then `task_get` while it moves; in review `task_approve`, `task_askChanges`, `task_discard` | the window's button loads; then the work's status, read again every 5 seconds; the window can be closed and the panel says a video is being made | approved: the block shows the video (saved with the draft like any edit) and the window closes. Refusals and failures as in the site's editor ([editor.md](editor.md), Actions) |
| Change language | the tabs of the editor's side panel, in a store with two languages | the waiting save first | waits for that save | the other language's page, or the choice to start it from the first one or empty |
| Settings | the editor, the settings dialog (title, description, address, menu, search engines); owner and admins | `pages_save` | waits | applies at once, on a public page too. Under the fields: the address `taken`, `invalid` or `fixed`, the menu `too_many` |
| Publish | the editor; owner and admins | the waiting save, then `pages_publish` | waits | the state becomes `public`. `page_not_ready` and `page_changed` are said above the canvas |
| Unpublish | the editor's settings dialog, on a page that is `public` or `changed`; owner and admins | `pages_unpublish` | waits | the state becomes `draft`; the draft stays |
| Preview | the editor, a link that opens a new tab; anyone who opens the editor | the waiting save, then the store's preview at the page's address | nothing to wait for | the draft, in the store |
| Ask the Web designer | the editor's panel, a dialog with the kind of page, a note and the pictures switch; owner and admins | the waiting save, then `pages_ask`; `pages_run` every 2 s | the canvas gives way to "writing" until what was written is read | a notice: written or not and why, pictures made of those asked, credits, a rating. `brief_incomplete` and `page_run_going` are said in the dialog (on the second the editor watches the run that is going) |
| Put the old page back | that notice, while the run says `canUndo` and nothing was edited since; owner and admins | `pages_undoRun` | waits | the page is read again. `page_changed` or `not_found` is said in the notice |

A page's states are `draft`, `public` and `changed` (public, with edits visitors do not see yet), worked out by the API (`pageStateOf`). A run's are `queued`, `working`, `done` and `failed`; one fails with `credits_exhausted`, `plan_required`, `ai_unavailable`, `brief_incomplete`, `workspace_locked`, `nothing_usable` or `failed`.

## Tests

- API unit: `page-cleaner.spec.ts` (attacks on the HTML and the CSS, the blocks, the bounds, a page cleaned twice), `page-run-rules.spec.ts` (what the Web designer is told, reading its answer and its pictures), `page-rules.spec.ts` (pictures put in place, or taken out).
- API integration: `store-pages.int-spec.ts` (drafts, revisions, publishing, roles, one store from another, the flag, the blocks' data), `store-page-runs.int-spec.ts` (a run, its credits, its pictures made, refused and with no room, putting back, failures, a campaign's task).
- Dashboard: `pages.page.test.tsx`, `page-editor.test.tsx` (with asking the Videographer for a video block: asked, remembered for that block alone, approved into the block; `ai_video` off), `element-rules.test.ts`; e2e `custom-pages.spec.ts` with the real canvas, in Arabic and in the dark too.
- Templates: `custom.test.tsx` (Essential's), and every template's custom page in `every-template.test.tsx`. Sites: `custom-page-view.test.ts`, `store-routes.test.ts`, `seo.test.ts`; e2e `custom-pages.spec.ts`.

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
  packages/templates/src/horizon/custom-page.ts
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
| `pages-waiting.ts` | The pages the team wrote that nobody published yet (docs/features/ai-and-chat.md, What's waiting for me), by the pages list's own count (`teamDrafts`). Only the owner and admins publish one. |  |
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
| `page-editor/ask-designer.dialog.tsx` | Asks the Web designer to write the page, or to write it again (sites/custom-pages.md): what it does, that it uses credits, what kind of page it is, whether the Designer makes pictures for it, and room for a note. |
| `page-editor/ask-designer.schema.ts` | Asking the Web designer for a page (sites/custom-pages.md). Pure. |
| `page-editor/block-fields.tsx` | What each live block of a page shows, chosen from the store's own products, categories and discounts. UI only. |
| `page-editor/canvas-area.tsx` | One language's page on its canvas. It fills two places of the editor around it: the panel, with what can be added or the choices of what is pressed, and the middle of the bar, with its tools. |
| `page-editor/canvas-css.ts` | A page's style sheet between the API's form and the canvas's (sites/custom-pages.md). Pure. |
| `page-editor/canvas-look.ts` | What the canvas's own document needs to look like the store (sites/custom-pages.md): the store's look, its template's sheet and its fonts. |
| `page-editor/canvas.ts` | The page editor's canvas (sites/custom-pages.md): the one file that knows GrapesJS. |
| `page-editor/element-fields.tsx` | A button's words, and where a button or a link leads: a page of the store, another custom page, or an address. |
| `page-editor/element-panel.tsx` | The chosen element's few choices, and what can be done with it. Each applies at once and can be undone. |
| `page-editor/element-rules.ts` | What the page editor lets a person change on each kind of element (sites/custom-pages.md): a few choices, every one of them in the store's own look. Pure. |
| `page-editor/page-editor-header.tsx` | The page editor's one bar (sites/custom-pages.md, "The editor"): the way out, the panel shown or hidden, the page's name and state, the canvas's own tools in the middle, then the preview, the page's settings and Publish. |
| `page-editor/page-editor.page.tsx` | The editor of a custom page (sites/custom-pages.md), alone on the screen: the page itself, and one panel beside it, which can be hidden, with what can be added or the few choices of what is pressed. |
| `page-editor/page-review-card.tsx` | A page the Web designer wrote for the store, as a card in the chat (ai-and-chat.md, Reviewing in the chat): the page itself in the store's preview, its state, and asking for changes. |
| `page-editor/page-settings.dialog.tsx` | A page's settings, which apply at once, and taking a public page off the store. UI only; see usePageSettings. |
| `page-editor/page-settings.schema.ts` | A page's settings form. Mirrors the API's `PAGE_LIMITS` and its address rule (`core/pages/domain/page-rules.ts`); the API checks again, and alone knows which addresses are taken. |
| `page-editor/use-canvas.ts` | The canvas in a box of the page, its state as React reads it. The library is loaded here, with the store's fonts. |
| `page-editor/use-choices.ts` | What a page's live blocks can show: the store's products, categories and discounts. No markup. |
| `page-editor/use-page-editor.ts` | The page editor's data and saving (sites/custom-pages.md). No markup and no canvas. |
| `page-editor/use-page-review.ts` | A page the Web designer writes, as a card in the chat (ai-and-chat.md, Reviewing in the chat; sites/custom-pages.md): the page, its last run followed while it goes, and asking for changes, which is another run on the same page. |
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

**`packages/templates/src/horizon/`**

| File | What it is for |
| --- | --- |
| `custom-page.ts` | How a custom page looks in Horizon (docs/features/sites/custom-pages.md): the platform's sheet on the store's night, with Horizon's own type (titles in widely spaced capitals where the language has capitals), hairlines in place of boxes, and the light button its pages use. |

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
| `core/ai` | the model's answer and its credits, and the campaign a landing page is for | `AiRunner`, `Campaigns`, `MadeBy`, `Proposals`, `WaitingWork`, `madeBy` |
| `core/auth` | who the acting person is, for the audit record | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | what the Web designer writes a page from | `Briefs`, `briefIncomplete` |
| `core/commerce` | the products, lists and discounts a page shows, and how an address is written | `Catalogs`, `Discounts`, `StoreCatalog`, `StoreProductCardDto`, `freeSlug`, `isCatalogSlug`, `slugFrom`, `textOf`, `tidyText` |
| `core/files` | a picture on a page is kept | `Files` |
| `core/flags` | `site_pages` closes custom pages | `FeatureFlags` |
| `core/sites` | the store a request acts for, its pictures, the Designer's part, and clearing its kept pages | `DrawnPictures`, `PICTURE_ERRORS`, `PictureError`, `PictureSource`, `StoreChanges`, `StoreOrderNumbers`, `StorePictureDto`, `StorePictureSources`, `StoreScope`, `StoreSites`, `StoreVideoDto`, `Stores`, `inStore`, `pictureErrorOf`, `templateOf` |
| `core/team` | the Web designer's instructions, and the landing page a campaign's task makes | `LandingPageAsk`, `LandingPageMade`, `LandingPageMaker`, `LandingPages`, `PAGE_CRAFT`, `PAGE_KINDS_NOTE`, `PAGE_KIND_IDS`, `PageKind`, `ROLES`, `RoleId`, `pageKindNote`, `pageKindOf` |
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
- `apps/dashboard/src/modules/site/features/page-editor/page-review-card.test.tsx`
- `apps/dashboard/src/modules/site/features/pages/pages.page.test.tsx`
- `apps/sites/e2e/custom-pages.spec.ts`
- `apps/sites/lib/custom-page-view.test.ts`
- `packages/templates/src/essential/view/custom.test.tsx`
<!-- /code-map -->
