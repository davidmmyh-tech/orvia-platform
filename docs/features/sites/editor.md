# The site's editor

**Status:** built 2026-12-19 (plan 10, stage 5, parts 5b and 5c).
**Apps:** api, dashboard, sites (`@orvistra/templates`)
**Flag:** `sites` (existing). Off: the editor's page is closed and the API refuses both calls (`sites_closed`).

## What it is

Where the owner and admins change their store's site: the template's settings in groups, beside the store's own page. A change shows in that page as it is made and is saved behind it. There is no draft and no save button.

## Flow

```mermaid
sequenceDiagram
  participant O as Owner (dashboard editor)
  participant F as The preview, in a frame (sites)
  participant A as API
  participant S as A visitor's page (sites)
  O->>A: GET store/site, GET store/preview
  A-->>O: template, version, settings, facts, pictures; the preview's address
  O->>F: loads the preview's address in a frame
  F-->>O: "ready" (a page has loaded)
  O->>F: the settings as they are in the editor
  O->>O: types in a field
  O->>F: the settings again, at once (postMessage, to the preview's origin only)
  F->>F: reads them with the template's schema, redraws in place
  O->>A: PATCH store/site: only the settings that differ (after a pause; a choice at once)
  A->>A: the store's row locked, the changes laid on what is saved, the whole checked by the schema
  A->>A: public store: its kept pages cleared
  A-->>O: the site as saved
  S->>A: next visit reads the new settings
```

## Rules

**The screen** (redesigned 2026-12-27: more room, fewer options, one thing at a time).

- The editor has the whole screen: the shell shows no side menu and no top bar on its page (`alone` on `AppShell`), so its search and credits menu are not there either. The account's banners still show above it.
- One bar holds four things: the way back to the website page, the button that hides or shows the settings, the page the preview shows, and the preview in a new tab. Everything else is in the settings panel.
- **The settings panel** opens on a list of the template's groups in three parts (`partsOf`, from each group's `page`): Home page, The whole site, Other pages. Choosing a group shows it alone, with "All settings" to go back. In the Home page part a row leaves out the "Home:" its heading already says; a screen reader still hears it.
- The panel can be hidden, to see the store at its full width. What was open in it stays, and the preview is not loaded again. The editor always opens with the panel shown.
- At the top of the panel, the language edited (a store with two); at its foot, "Draft my site". A proposal is shown and answered at the top of the panel, beside the preview that shows it.
- Below 1024px the settings and the store take turns on the screen, with the same button.

**Every edit is live at once** (owner, 2026-12-19).

- No draft, no publish step for content, no save button. A published store shows a change within seconds of it being made. What holds a store back from the public is its state ([publishing.md](publishing.md)), not its content.
- Saving says nothing unless it fails. A failure is said under the bar, across the screen, with Try again, and what was typed stays; a value the API refuses is marked under its field and is not sent again until it is edited.
- A value the template's schema does not take (too long, not an address) is marked as it is typed, is not shown in the preview and is not saved. The preview keeps the last value that was fine.
- **A list is saved when its open item is done with.** The preview shows the item as it is typed; Done saves the list, Cancel puts it back. An item half written never reaches the store.
- Leaving the editor sends what is still waiting.

**Every page** (owner, 2026-12-22).

- In the editor's bar, "Page shown" names the page it shows and goes to any other: the store's own pages, the list of products, a category, a product, the search, the cart, the checkout and "not found". The preview says which it has (`ReadyMessage.places`, made by `previewPlaces` in the sites app from the template's `uses` and the store's first category and product), so the editor knows no template; the editor sends a place (`ShowMessage.page`) and the preview goes to its address in the language shown. A page with no place of its own (a custom page) shows as "Another page".
- Picking a page opens the first group of settings that shows on it (`FieldGroup.page`, any place: Essential's "Page not found" is `notFound`); opening a group still sends the preview to its page.
- **Sample products in a preview** (`sampleOf` in `page-data.ts`): a store that shows no product yet shows its template's sample products, categories and pictures in their place, in its preview only, and its banner says so. A public page never does.
- **The cart and the checkout in a preview** are the template's sample cart, inside the store's header and footer, with the cart's forms switched off and a checkout that sends nothing (the same views as the sample store, [demo.md](demo.md)). A preview serves its template's sample pictures (`/media/<id>` and their copies' addresses) from the template's files.

**The save changes the settings named and no others.**

- The body is a map from a setting's path to its new value. A path is one of the template's fields; a list is replaced whole. Anything else is `validation_failed` with `unknown_setting` under that path.
- The API lays the changes on what is saved, inside a transaction that locks the store's row, and checks the whole result with the template's schema. Two people changing different settings at the same moment both keep their change; on the same setting the later one stays.
- Nothing is saved when any change is refused. Each refusal names its path and one rule: `invalid`, `too_long`, `too_many`, `unknown_setting`, `not_a_picture`, `not_a_model`.
- Saves are limited to 240 a minute (`rate_limited`): the limit only stops a runaway client, and is said like any failed save.
- **A picture must be a ready picture of that workspace** when it is saved (`not_a_picture`): another workspace's file is refused here, and would not be served either ([templates.md](templates.md)).
- The body names the template and the version the editor shows. When the store's are different (the template was changed, or the API is newer than the page), the answer is `site_out_of_date` (409) and the editor stops sending and asks for a reload.
- Saved settings that cannot be read start again from the defaults on the next save.
- The log line (`store.site_saved`) holds the paths that changed, never a value: the content is the merchant's.

**The preview beside the form** (owner, 2026-12-19: no loading, no blinking).

- The frame is the store's real preview ([preview.md](preview.md)): the same markup a visitor gets, drawn by the stores app. The editor never draws a store's page itself and the dashboard does not load a template's markup.
- The editor sends the settings to the frame with `postMessage`, to the preview's origin and to no other. The preview's page listens only to the origins in `EDITOR_ORIGINS`, reads what arrives with the template's schema (what it cannot read is ignored), and redraws in place: no request, no reload, the scroll position kept.
- A message can change what one open page draws and nothing else: nothing is saved from the frame, and a picture it names must be one the store's site already lists.
- A picture is shown in the preview once its save is answered, since the stores app serves only pictures the saved site names.
- Opening a group that belongs to a page takes the preview to that page. A page that loads in the frame says so, and is sent the settings as they are in the editor, so following a link there never shows older content.
- A preview may be framed only by `EDITOR_ORIGINS` (`frame-ancestors`); with none set, by nobody. A store's public pages are not framed by the editor.

**The editor is generic.**

- It draws inputs from the template's fields and groups by their kind (`FIELD_KINDS`: text, long text, picture, 3D model, video, colour, font, choice, switch, link, address, list, menu) and knows nothing about any template. A new template, or a new setting, needs no change in the dashboard.
- Each text holds both languages; in a store with two, the editor edits one at a time, the store's default first. The preview shows the language being edited, and the editor follows the preview when its own language link is used.
- **A text not written in the second language is marked, never refused**: counted on its group, said under the field, with the default language's text (what shoppers read meanwhile) in the empty input. Nothing is "missing" in the default language.
- **A template's warning is not a refusal**: a colour that is hard to read is said under its setting and saved like any other ([templates.md](templates.md), "The look can always be read").
- A list may offer items made from the store's facts (social links from the brief). An offer is added only when chosen.
- A list is summary rows with one item open at a time. One group of settings is shown at a time.

**A 3D model** (owner, 2026-12-22). A template's `model` setting is chosen from the workspace's 3D models the team made, by name (or "3D model of <date>" for one nobody named), and removed with its own button. While the list loads it says so; when it fails it says so with a way to try again; with no model yet it says the Designer makes one in chat, and that the page shows the picture until then; a model chosen before and gone from the files is said, to choose another or remove it. While none is chosen, the preview (never a public page) shows the template's sample model in its place, labelled as a sample to replace from the editor, so the stage can be tried as a shopper would (owner, 2026-12-22); a model chosen and since gone is not replaced. The API checks it again (`not_a_model`); once saved, the preview is sent it with the settings and draws it at once ([templates.md](templates.md), "Showcase").

**A video** (owner, 2026-12-25; [videos.md](../videos.md), "On the store"). A template's `video` setting is chosen from the videos the team made for the workspace, each shown by its poster, its name (or "Video of <date>") and its length; pressing the chosen one again, or Remove, takes it off. The newest page of them is listed, and the picker says so when there are more. While the list loads it says so; when it fails it says so with a way to try again; with none made yet it says to ask the Videographer and links to the Videographer's page; a chosen video that is no longer in the files is said, and can be removed. The save refuses anything but a ready video of the workspace (`not_a_video`, said under the field). The preview is told what the store's videos are with the settings (`videos` of the settings message), from the API's answer to the save, so a video just chosen plays once it is saved. The same picker (`VideoPicker`, `modules/site/shared`) chooses a custom page's video block.

**Asking the Videographer from the setting** (owner, 2026-12-25; [videos.md](../videos.md), "On the store"). Beside the list, **Ask the Videographer** opens a window with the studio's own ask (pictures in order, a shape, a note; the form opens on the shape that suits the setting where its field names a `ratio`, else on the form's default). Once asked, the window shows the work as it moves and can be closed: the work goes on, and the setting says a video is being made for it, then that one is ready to review, or that it was not made, with a button that opens the window again. In review, the window shows the draft as the studio does (the player, the line per clip, the credits it used, approve, ask for changes, discard). **Approving there puts the video in the setting** by the editor's own live edit, saved at once; before approving, the window says what that means for this store: public at once on a published store, seen by nobody on a draft (the store's state is read while the window is open; not read, it says what the editor says of every change). Nothing of the store changes before that approval. The ask is remembered in the browser's tab per workspace, template and setting (`useVideoPlace`, session storage) while its task is open, so reading the page again loses nothing; a task that is approved elsewhere, discarded or gone is forgotten, and its video, if any, is in the list to choose. With `ai_video` off the setting says so and offers no ask (one asked before can still be opened); the videos made can still be chosen.
**A film the template describes** (owner, 2026-12-26; [fill.md](fill.md), "The film"). Where the setting's note says what its film is, the window opens as that storyboard: its moments and its note are written, the shape, loop, sound and logo are not asked, and only the product's photos are left to add, once for every moment. A film the fill action asked for is followed in its setting the same way, and approving it there puts it in the store.


**The fill action** ([fill.md](fill.md)) has the Web designer draft the site from the brief and the Designer make its pictures. On a public store what they made is a proposal: the preview is sent the settings with it laid over them, the form takes nothing until it is approved or discarded, and nothing of it is saved from the editor. While one of its runs goes the form takes nothing, and a run that wrote something makes the editor read the site again.

**Who.**

- Anyone who can open the workspace reads the site and sees the preview. The account's owner and admins save; a member sees the preview with no settings.
- A store with no address has nothing to edit (`store_not_set_up`): the page says to choose one.
- Building is free: the editor works on any plan and on the free account, with no plan ([free-account.md](../billing/free-account.md)). A locked workspace is read only (`workspace_locked`).

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/website/editor` | anyone who can open the workspace; settings: owner and admins | flag off: closed. No address yet: a line saying so, and the way back |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/store/site` | `store_site` | a member of the workspace |
| `PATCH /v1/workspaces/{workspaceId}/store/site` | `store_saveSite` | the account's owner and admins |

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Change a setting | the editor | `store_saveSite`, after a pause in typing or at once for a choice | nothing shows: the preview already has the change | nothing on success. A refusal under its field; a failure under the editor's bar with Try again; `site_out_of_date` asks for a reload |
| Add, edit, move or remove a list's item | the same | `store_saveSite` on Done, on a move and on a removal | the same | the same |
| Choose a picture | the same, from the workspace's files or an upload there | `store_saveSite` | the tile shows the picture at once | the preview shows it once saved; `not_a_picture` under the field |
| Choose or remove a 3D model | the same, a `model` setting: the workspace's models by name | `store_saveSite` | the list says it is loading, or that it failed with Try again | the preview draws it once saved; `not_a_model` under the field |
| Ask the Videographer | the same, a `video` setting: **Ask the Videographer** beside the list; owner and admins, with `ai_video` on | `videoWork_options`, `videoWork_ask`, then `task_get` while it moves; in review `task_approve`, `task_askChanges`, `task_discard`; approving then `store_saveSite` | the window's button loads; then the work's status, read again every 5 seconds; the window can be closed and the setting says a video is being made | approved: the video is in the setting, saved at once, and the window closes. The ask's refusals under their fields or on the form's line (`ai_video_closed`, `team_closed`); a task that failed says why with Run again and Discard; the work not loading says so with Try again; with `ai_video` off, the notice and no ask ([videos.md](../videos.md)) |
| Order the menu | the same, "Menu": a row per entry, moved up or down | `store_saveSite` | the row moves at once | the same as a setting ([templates.md](templates.md), "The menu") |
| Choose the language edited | the tabs at the top of the settings panel, in a store with two languages; owner and admins | none: the preview is told (`ShowMessage.language`) | none | the form edits that language's texts and the preview shows the same page in it |
| Hide or show the settings | the editor's bar; owner and admins | none | none | the store takes the whole width; shown again, the settings are as they were |
| Open a group, go back to the list | a row of the settings panel; "All settings" above an open group | none: the preview is told (`ShowMessage.page`) when the group belongs to a page | none | the group alone in the panel; going back leaves the preview where it is |
| Pick the page shown | "Page shown" in the editor's bar; anyone in the workspace | none: the preview is told (`ShowMessage.page`) | none | the preview goes to that page, and the first group of settings that shows on it opens |
| Open the preview | "Open in a new tab" in the editor's bar; anyone in the workspace | none (the preview's link, in a new tab) | none | the store's preview ([preview.md](preview.md)) |
| Try again | under the editor's bar, after a save that failed | `store_saveSite` | nothing shows | the failure goes, or is said again |
| Reload | the line that says the site changed (`site_out_of_date`), or that the page is older than the template | `store_site` again, or the page is loaded again | the page's loader | a new editor on the site as it is; nothing typed into the old one is carried over |

The fill action's buttons ("Draft my site", a section again, a proposal's Approve and Discard) are in [fill.md](fill.md).

## Settings

| Where | Setting | For |
| --- | --- | --- |
| sites | `EDITOR_ORIGINS` | the dashboard's origins, separated by commas: who may frame a preview and whose messages its page reads. Unset: nobody, and the editor's preview stays as saved |

## Later

- Undo and a history of changes: not built. A change is live when made; the one way back is to change it again.
- Two people editing the same store do not see each other's changes until they reload.

## Tests

- `@orvistra/templates`: `kit/changes.test.ts` (paths, laying changes on settings, each refusal, what differs between two settings), the messages' shapes in `templates.test.ts`.
- API integration (`store-site.int-spec.ts`, "in the dashboard's editor"): who reads and who saves, another account, only the named settings change and the store's pages show them, each refusal with nothing saved, another workspace's picture, another template or version, no address, the flag, two saves at once, unreadable settings; `locked-workspace.int-spec.ts`.
- Dashboard: `editor.schema.test.ts`; `editor.page.test.tsx` (the list of groups and one shown alone, the settings hidden and shown again, loading, failed, no address, a member, the preview's link failing, a newer template, the preview drawn before the API answers, only what changed is sent, the frame's "ready" and whose it is, a refused value, a failed save and Try again, out of date, a list's item, leaving, Arabic, the language shown and followed, what is not translated, a colour's warning, offered social links); `video-ask.test.tsx` (asking the Videographer from a video setting: the ask, the work followed after the window is closed, the review with what approving means on a public and on a draft store, approving saved as the setting, an ask found again after the page is read again, a video not made, `ai_video` off, Arabic) and `video-picker.test.tsx`; e2e in `website.spec.ts`.
- Sites: `preview-rules.test.ts` (framing), `settings-rules.test.ts` (`EDITOR_ORIGINS`); e2e `live-preview.spec.ts` (redrawn in place with no reload, messages it ignores, going to another page or language, who may frame it).

## Code map

<!-- code-map
start: apps/dashboard/src/modules/site/features/editor/editor.page.tsx
files:
  apps/dashboard/src/modules/site/features/editor/**
  apps/api/src/modules/core/sites/domain/site-editor.dto.ts
  apps/api/src/modules/customer/site/features/site-editor/**
  packages/templates/src/kit/changes.ts
  packages/templates/src/kit/changes.test.ts
  packages/templates/src/kit/preview-messages.ts
  apps/dashboard/src/modules/site/shared/use-preview-frame.ts
  apps/dashboard/src/modules/site/shared/video-picker.test.tsx
  apps/sites/components/live-preview.tsx
  apps/sites/components/store-root.tsx
  apps/sites/e2e/live-preview.spec.ts
uses:
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is, for the log
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/dashboard/src/modules/site/features/editor/editor.page.tsx`. The site's editor (sites/editor.md), alone on the screen: the template's settings, one group at a time in a panel that can be hidden, beside the store's own page in a frame.

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `site-editor.dto.ts` | A store's site as the dashboard's editor reads and changes it (docs/features/sites/editor.md). |

**`apps/api/src/modules/customer/site/features/`**

| File | What it is for |
| --- | --- |
| `site-editor/site-editor.controller.ts` | A store's site in the dashboard's editor (docs/features/sites/editor.md): anyone who can open the workspace reads it; the account's owner and admins change it, a setting at a time. |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `editor/editor-header.tsx` | The editor's one bar (sites/editor.md, "The screen"): the way out, the settings shown or hidden, the page the preview shows, and the preview in a tab of its own. Everything else is in the settings panel. |
| `editor/editor-notices.tsx` | What the editor has to say, under its bar and across the whole screen, so it is read with the settings hidden too: a save that failed, a site changed elsewhere, how a run ended, the answer given to a proposal. |
| `editor/editor.page.tsx` | The site's editor (sites/editor.md), alone on the screen: the template's settings, one group at a time in a panel that can be hidden, beside the store's own page in a frame. |
| `editor/editor.schema.ts` | The groups in the parts the editor lists them in: the home page's sections, what is the whole site's, then the other pages. The template's own order is kept inside a part; an empty part is left out. |
| `editor/fill-review-card.tsx` | What the Web designer made of a store's site, as a card in the chat (ai-and-chat.md, Reviewing in the chat; sites/fill.md). |
| `editor/fill-texts.ts` | What became of the template's films, asked of the Videographer apart: how many wait to be made or looked at, and why one was not asked for. |
| `editor/fill.dialog.tsx` | Asks the Web designer to draft the store's site from its brief (sites/fill.md): what it does, that it uses credits, a list of what may be made that follows the switches, whether the Designer makes pictures and the Videographer the template's film too, and room for a note. |
| `editor/fill.schema.ts` | The fill action's rules in the editor (sites/fill.md). Pure. |
| `editor/list-input.tsx` | A list setting (sites/editor.md): a summary row per item, and one item open at a time with Done and Cancel. |
| `editor/menu-input.tsx` | The order of the store's menu (sites/templates.md, "The menu"): a row per entry, moved up or down; nothing is added or removed here (a custom page joins the menu from its own settings). |
| `editor/menu.schema.ts` | The rows of the menu's order in the editor (sites/templates.md, "The menu"): the store's own pages, its products and the custom pages in its menu, in the store's order (`orderMenu`, the same rule its pages are drawn with). |
| `editor/model-input.tsx` | A 3D model: one the team made for the workspace (the Designer makes them in chat), picked by its name. The setting holds the file's id; the store's page shows the model where the template draws it. |
| `editor/place-labels.ts` | The name of each of the store's own pages, as the editor says it (a link's target, a page of the preview). |
| `editor/proposal-notice.tsx` | A proposal that waits (sites/fill.md), at the top of the settings panel beside the preview that shows it: what it would change, and the two answers. The store shows none of it until Approve. |
| `editor/setting-input.tsx` | One setting's input, by its kind (sites/editor.md): the editor knows these kinds and nothing about any template. Controlled: the value comes in and each change goes out whole. |
| `editor/settings-panel.tsx` | The settings beside the preview (sites/editor.md, "The screen"): first the list of the template's groups, then one group alone with the way back to the list. |
| `editor/use-fill-review.ts` | A run of the fill action as a card in the chat (ai-and-chat.md, Reviewing in the chat; sites/fill.md). No markup. |
| `editor/use-menu-pages.ts` | The store's custom pages, for the menu's order: those in the menu join its rows. No markup. |
| `editor/use-models.ts` | The 3D models a model setting can name (sites/editor.md, "A 3D model"): the workspace's ready models the team made, newest first. The API checks the chosen one again when it is saved. |
| `editor/use-site-editor.ts` | The editor's data and logic (sites/editor.md). No markup. |
| `editor/use-site-fill.ts` | The fill action in the editor (sites/fill.md): asking for a run, watching it, and telling how it ended. No markup. |
| `editor/video-input.tsx` | A video: one the team made for the workspace, picked by its poster (sites/editor.md, "A video"). The setting holds the file's id; the store's page plays it where the template draws it. |

**`apps/dashboard/src/modules/site/shared/`**

| File | What it is for |
| --- | --- |
| `use-preview-frame.ts` | Speaking to the store's preview in a frame (sites/editor.md): the store's real page, on another origin, sent what to draw. Messages go to the preview's own origin only, and are heard only from this frame. |

**`apps/sites/components/`**

| File | What it is for |
| --- | --- |
| `live-preview.tsx` | A preview's page, drawn again in the browser (docs/features/sites/editor.md): it starts as the server drew it, and when the dashboard's editor sends changed settings it draws them in place. |
| `store-root.tsx` | What wraps every page of a store inside its document (docs/features/sites/templates.md): the store's look as variables the template's styles read, and the way past the header for a keyboard. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `changes.ts` | The settings with the changes applied, or what is wrong with them. Nothing is applied when any change is refused. |
| `preview-messages.ts` | A message from the editor, or null for anything else a window may be sent. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | who the acting person is, for the log | `AuthenticatedUser`, `CurrentUser` |

**Tests**

- `apps/dashboard/src/modules/site/features/editor/editor.page.test.tsx`
- `apps/dashboard/src/modules/site/features/editor/editor.schema.test.ts`
- `apps/dashboard/src/modules/site/features/editor/fill-review-card.test.tsx`
- `apps/dashboard/src/modules/site/features/editor/fill.test.tsx`
- `apps/dashboard/src/modules/site/features/editor/menu.schema.test.ts`
- `apps/dashboard/src/modules/site/features/editor/video-ask.test.tsx`
- `apps/dashboard/src/modules/site/shared/video-picker.test.tsx`
- `apps/sites/e2e/live-preview.spec.ts`
- `packages/templates/src/kit/changes.test.ts`
<!-- /code-map -->
