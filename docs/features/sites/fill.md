# The fill action

**Status:** built 2026-12-19 (plan 10, stage 6, parts 6a and 6c): the Web designer's draft and the Designer's pictures, written at once on a draft store (6a, 6c) and kept as a proposal to approve on a public one (6b).
**Apps:** api (and its worker), dashboard (`@orvistra/templates`)
**Flag:** `sites` (existing). Off: every call is refused (`sites_closed`). The AI switch and the daily cap stop a run like any other AI work ([ai-and-chat.md](../ai-and-chat.md)); `ai_media` off stops its pictures only ([ai-media.md](../ai-media.md)).

## What it is

In the site's editor, "Draft my site" has two roles of the team draft the store's site from its brief ([team-roles.md](../team-roles.md)). The **Web designer** writes the texts in the store's languages and chooses which sections show and how they are laid out. The **Designer** makes the pictures, when asked for. They work at the same time. One section can be drafted again with a note. It uses AI credits and says what it took once it has ended.

## Flow

```mermaid
sequenceDiagram
  participant O as Owner (dashboard editor)
  participant A as API
  participant W as Worker
  participant T as The text model (behind its port)
  participant I as The image model (behind its port)
  O->>A: PATCH store/site (what was typed and not saved yet)
  O->>A: POST store/site/fill {template, version, group?, note?, pictures}
  A->>A: refused here when it could make nothing (see Rules)
  A-->>O: the run, queued
  O->>O: the form is locked, "Your Web designer is drafting your site"
  W->>A: takes the run (queued to working, once)
  par The Web designer
    W->>T: one call: the brief, each setting's note and bound, where a picture is or will be, the person's note
    T-->>W: one JSON object, a value per setting
    W->>W: each value checked by the template's schema; what fails is left as it was
    W->>A: draft store: the texts and choices saved the way the editor saves
  and The Designer (when pictures were asked for)
    W->>T: one call: the brief and each place a picture is needed
    T-->>W: what each picture shows
    W->>I: each picture, at the same time, in its place's shape
    I-->>W: the pictures, kept in the workspace's files
    W->>A: draft store: the pictures made, put in their places
  end
  W->>A: public store: nothing saved, both kept on the run as a proposal
  loop every 1.5 seconds while the run goes
    O->>A: GET store/site/fill
  end
  A-->>O: done (settings written, pictures made of those asked, credits) or failed (why, credits)
  O->>A: GET store/site (after a run that made something)
  O->>O: the editor starts again from what was made
  opt a proposal (public store)
    O->>O: the preview shows the settings with the proposal over them; the form is locked
    O->>A: POST store/site/fill/{id}/approve, or /discard
    A->>A: approve: every change in it saved over the settings as they are now
    A-->>O: the run, decided; the editor reads the site again
  end
```

## Rules

**Two roles do it, together** (owner, 2026-12-19).

- The Web designer (`web`) owns the action. It is asked from the site's editor, never through a campaign's plan, and has no tasks of its own; in the team room it offers the way to the editor and a talk.
- **From the chat too.** The Team chat may propose it (`site_fill`, `site-proposals.ts`; [ai-and-chat.md](../ai-and-chat.md), Proposals): confirmed by the owner or an admin, it is this same action for the whole site, on the store's template, with the note and the pictures the proposal names, and its card leads to the editor. While a draft waits for its answer, what the chat asks for is a change of that draft and takes its place (`SiteFills.ask`), its pictures kept unless new ones are asked for ([ai-and-chat.md](../ai-and-chat.md), When a card is outdated).
- The Designer (`designer`) makes the pictures, with the same brief for pictures as in every campaign (`PICTURE_NOTE`). They are drawn from no photo, so they are generic pictures in the business's identity and never show a product: the Designer and the image model are both told so (`PRODUCT_NOT_SHOWN`, `withoutProduct`; the same for a custom page's pictures).
- **Neither waits for the other.** The Web designer is told where a picture is, where one is being made and where there is none, and lays the page out for that. Each part saves what it made; one failing does not undo the other.
- Every call is recorded with its role: `site.fill` (Web designer), `site.pictures` and `site.picture` (Designer).

**After changing template** (owner, 2026-12-22).

- Once a template is chosen on the templates page, the page offers "Let your team adapt your texts": a run for the whole site, with `from` the template the store left (`StartSiteFillDto.from`, kept on the run as `adaptFrom`).
- The Web designer is given what the store's texts said there (each text target of that template with its saved value, read by `textsIn`) under `[What the store said in its previous template, <name>]`, and told to reuse their words and facts where a setting here has the same purpose, and to write from the brief only what they do not cover.
- It is an ordinary run otherwise: the same checks and refusals, a proposal on a public store, the real credits said after, followed in the editor. The page says what it may take before it is asked for (the texts' part of `store_siteFillCost`). Where the store saved nothing in the template it left (`saved` in `store_siteTemplates`), the page does not offer it: it says there are no words to bring over and sends the person to "Draft my site" in the editor. Refused with `validation_failed` (`nothing_to_adapt` under `from`) when `from` is the template the store uses or one it has nothing saved in. It never asks for pictures.

**Draft again** (owner, 2026-12-26). Once the whole site was drafted in this template, "Draft my site" reads "Draft again"; while a proposal waits it is beside Approve and Discard. It opens the same dialog, with its list, cost and warning, and asks with `fresh`: every text and choice is written differently from what is there (the Web designer is shown it as the draft not to keep), and the pictures the team made are drawn again (`picturePlaces`), never one the person uploaded. The film is asked for again only when switched on. On a proposal the new run takes its place, and gives it back if it fails.

**Photos for the film** (owner, 2026-12-26). Where the store shows no published product with a photo, the dialog asks for photos of the product, from the workspace's files or uploaded there (`videoPhotos`, up to `photosMax`), and the films are made from those. The first is also put where the template shows a picture while it has no film (`still` on its plan; Premiere's opening), so with the film switched off the page opens on that photo as it is, with no credits; with a product shown, on the product's first photo. That place is the merchant's: the Designer never draws the product for it. Never from words: with no photo at all the film is left out, which the dialog says beforehand, and the rest is made.

**Before it starts** (owner, 2026-12-26). The dialog lists what the team may make (how many texts and choices, and each new picture and film by the place it goes in), following its switches, and warns that all of it uses credits, a film the most, and that used credits are not returned. Beside each part is what it may take at most (Cost, below).

**The film** (owner, 2026-12-26; before, a fill never asked for a video).

- A template drawn around a film says what the film is in the setting's note (`SettingNote.video`, a `VideoPlan`: the shape, whether the scroll plays it, up to 3 moments and a note), as it says what a picture is. `videoSlots` lists the places; a template with none is offered nothing.
- With `videos` on, the run asks the Videographer for one film per place (`SiteVideos`, through the one ask every video goes through, `VideoWork.ask`): the template's words as they are, every moment drawn from the photos of the store's first published product (`StoreProductPhotos`, which commerce registers with). The film shows that product and is never made up: with no published product, or none of its photos, nothing is asked and the run says why (`photo_missing`).
- For the whole site, only where the setting is empty. Never where a film already asked for is still being made or waits to be looked at. For one group, its own films, even where there is one.
- **A film goes in its place by itself** (owner, 2026-12-26; before, a person approved each one). The run ends without waiting for it; it is a task of the Videographer with credits of its own. Once made, on a store that is a draft and still in that template, it is approved by itself (marked so on the task) and saved in its setting (`SiteFilmPlacing`), and an open editor takes it without starting again. On a public store it waits in review until a person approves it in its place, as all the team drafts there does. One that cannot be kept (storage full) waits in review too. `store_fill` lists the films the store's places still wait on, whichever run asked (`videos`), so each video setting in the editor follows its own.
- In the dialog the switch is on where a place is empty, and says that a film uses far more credits than pictures. With `ai_video` off it is not shown. From the chat the proposal's `film` is off unless the Team chat puts it on.
- One thing failing does not undo another: texts and pictures are kept when the film was not asked for (`videoError`).

**What the Web designer writes.**

- The template's text settings whose note says they come from the brief (`source: "brief"`), and lists made only of such texts.
- The switches and choices whose note leaves them to it (`source: "designer"`): which sections of the home page show, how the opening is laid out, whether the name sits beside the logo, whether products show on the home page and whether the announcement line shows.
- **The look, worked out from the brand kit** (owner, 2026-12-22; it was the brand kit's alone): the four colours as `#RRGGBB`, the corners, and the two fonts from the brand kit's list (`FONT_CHOICES`, handed to `fillTargets`). It chooses among the brand's own colours and fonts and makes one up only where the kit has none; null keeps the kit's own, which then follows the kit. Text must stay readable on the background; a colour that is hard to read is still warned about in the editor and drawn readable on the page, never refused.
- **The announcement line** from the brief, only a fact it states (where the store delivers, how people pay, a promise it makes); never an offer, a price or a date it does not name.
- **What the template is and what the store has.** Before the settings, the request says what the template's pages draw (`forDesigner`), its look and feel (`look`, also told to the Designer for the pictures) and what the store has with it (`describeUses`, from the template's `uses`), both as facts, never a judgment of who it suits ([templates.md](templates.md), "What a template uses"). A test fails for a template without them.
- Never a link, the social links (the brief has handles, not addresses, and an address is never guessed), the menu's order or the policies (legal texts only the merchant states).
- Which settings those are is the template's (`fillTargets` in `@orvistra/templates`). A new template or setting needs no change in the API or the dashboard.
- Each text is written in every language the store has. A language the store does not have keeps what it had, and so does a language the answer leaves out.
- **It replaces what is there.** The dialog says so before it starts. There is no undo ([editor.md](editor.md), Later).

**What the Designer makes.**

- A picture for a picture setting of the template (`pictureSlots`), in the shape the template draws it in (`ratio` on the field; an image model that refuses the shape draws it square), with no words on it.
- **The whole site: only where there is no picture.** A merchant's own photo is never replaced. **One section: its picture again**, replacing the one there, and only when the person turns that on.
- Asked for with a switch in the dialog, on by default where a place is empty. It says each picture uses more credits than the texts.
- A picture is kept in the workspace's files like any design. Once it is saved in the site it is no longer temporary and counts in the account's storage ([files](../files-and-storage.md)); a proposal's waits, temporary, until it is approved.
- A picture that was not made leaves its place as it was. The run says how many were made of those asked for, and why fewer (`pictureError`: the AI keys, `ai_media_closed`, or `storage_full`).

**One call per run for the texts** (owner, 2026-12-19: "both can be").

- The whole site is one model call for every setting. One section again is one call for that section alone, given what it says now.
- The model is given the brief as the team reads it, each setting's note and bound, and the person's note. Nothing else about the account.
- **It invents no claim**: the instruction is to state nothing the brief does not (no price, number, guarantee, award, date or customer) and to leave a text out rather than a placeholder. There is no second call that checks the answer; the person reads the draft, and the store is not public while it is written.
- A value the template's schema refuses (too long, not one of the choices) is left out and that setting stays as it was. A list keeps its usable items, up to its bound.

**On a public store: a proposal.**

- The same action, asked the same way. The run writes nothing: what the two roles made is kept on the run as a proposal (`proposal: open`), and the store is as it was for its visitors and in its settings. Which it is, is decided when the run starts, not when it was asked for: a store published in between gets a proposal.
- The editor shows the proposal in the preview, laid over the settings as they are, with a switch to see the store as it is; it lists the settings it would change by section. The form is locked while a proposal waits, like during a run. A proposed picture is already a file of the workspace, so the preview can show it; no setting names it yet.
- **Approve applies everything in it, over whatever the settings say then** (owner, 2026-12-19: the proposal wins over a later edit by hand). It is saved the way the editor saves, so the public store shows it within seconds. A change the site no longer takes (its picture was deleted since) is left out and the rest applied. A template changed since refuses it (`site_out_of_date`): it stays open, to discard.
- **Discard** leaves the store as it is. The pictures made stay in the workspace's files.
- **Answered from the chat too** (2026-12-26, [ai-and-chat.md](../ai-and-chat.md), Reviewing in the chat): a proposal is a card in the chat that asked for it, and is listed in "What's waiting for me". Its card shows the store's own preview with the changes in it, read from the run alone, and has the same Approve and Discard.
- **Ask for changes** on a proposal (`store_fillAgain`, from the chat's card): another run takes its place in one step, so two people cannot both do it. It starts from what was proposed, so what the person did not mention stays, and keeps the pictures unless new ones are asked for. It always ends as a proposal, and the chat's card goes on with it. It is charged like any other; one that fails gives the last proposal back, to approve as it was.
- One proposal at a time: while one waits, asking again is refused (`site_proposal_open`). Approved or discarded once: the second answer finds nothing (`not_found`).
- The owner and admins decide; a member sees neither the proposal nor its preview. The credits were taken by the run, whichever the answer.

**The run is the worker's.**

- One run at a time per store (`site_fill_running`), kept by the database, not by a check.
- The form is locked while a run goes, for everyone who has the editor open. What was typed before is saved first.
- **A run is `done` when either role made something**, and `failed` when neither did. `error` says why the Web designer wrote nothing, also on a run that is done with pictures alone.
- A run is not tried again by itself. The keys: `credits_exhausted`, `plan_required`, `ai_unavailable`, `workspace_locked`, `brief_incomplete`, `site_out_of_date`, `nothing_usable`, `failed`. The person asks again.
- A run nobody ended 10 minutes after it was asked for (its worker died) reads as `failed`, and the store is free for another.
- The page tells how a run ended only when it watched it go. A run that ended before the page was opened is history.
- A run that made something can be rated, in the line that says how it ended and in a proposal (`site_fill`, [output-feedback.md](../output-feedback.md)).

**Cost** (owner, 2026-12-26: an expected cost before, the real one after; it reverses "nothing is estimated beforehand").

- The dialog says what the run may take at most, for the texts, the pictures and the films apart, and in all as its switches stand (`store_siteFillCost`). The API works it out from the very calls the run would make, priced as they are held (`AiRunner.quote`, `MediaRunner.quote`), so it is on the high side and the run usually takes less. A part that cannot be made now has no number and says so; nothing is made up; the line after the run says how many it took, texts and pictures together, on a failure too when a model was called.
- Credits are held and charged by the AI runners like any other AI work. A picture that was not made is not charged.

**Who.**

- The account's owner and admins ask. Anyone who can open the workspace sees a run going and how it ended.
- Refused at the asking, with nothing queued: no address (`store_not_set_up`), a proposal waiting for its answer (`site_proposal_open`), another template or version than the editor shows (`site_out_of_date`), a section with nothing to write and no picture asked for (`validation_failed`, `nothing_to_fill` under `group`), a brief that is not complete (`brief_incomplete`), a locked workspace, a run already going. Asking is limited to 10 a minute (`rate_limited`).

**What is kept.** A run's row holds who asked, their note, how it ended, how many settings, pictures and credits; what was written only while it is a proposal waiting for its answer, cleared when it is approved or discarded. Deleted after 90 days and with the store, a proposal nobody answered with it. The log lines hold counts and keys, never a text, a picture's description or the note.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/website/editor` ([editor.md](editor.md)): the button at the foot of the settings panel, and one inside each section the Web designer can write or that has a place for a picture | asking and deciding: the account's owner and admins. A member sees a run going and how it ended | flag off: closed |
| dashboard | `/w/$workspaceId/website/templates` ([templates.md](templates.md)): "Let your team adapt your texts", once a template was changed there | the account's owner and admins | the same |
| dashboard | `/w/$workspaceId/team`: the Web designer's window leads to the editor | anyone in the workspace | - |
| dashboard | the chat: a `site_fill` proposal's card ([ai-and-chat.md](../ai-and-chat.md)) | confirming: the account's owner and admins | - |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/store/site/fill` | `store_siteFill` | a member of the workspace |
| `GET /v1/workspaces/{workspaceId}/store/site/fill/cost` | `store_siteFillCost` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/store/site/fill` | `store_fillSite` | the account's owner and admins |
| `GET /v1/workspaces/{workspaceId}/store/site/fill/{fillId}` | `store_getSiteFill` | a member of the workspace |
| `POST /v1/workspaces/{workspaceId}/store/site/fill/{fillId}/again` | `store_fillAgain` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/store/site/fill/{fillId}/approve` | `store_approveProposal` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/store/site/fill/{fillId}/discard` | `store_discardProposal` | the account's owner and admins |

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Draft my site | the editor, at the foot of the settings panel | `store_saveSite` for what is waiting, then `store_fillSite` | the dialog's button is loading and it cannot close; then the form is locked under "Your Web designer is drafting your site" | the texts, choices and pictures in the form, and a line with how many settings were written, how many pictures were made of those asked for, and the credits used. A refusal stays in the dialog with the note typed. A run that made nothing: why, under the editor's bar |
| Draft this section again | inside a section | the same, with `group` | the same | the same |
| Let your team adapt your texts | the templates page, in the line that says the template changed; owner and admins | `store_fillSite` with `from`, no pictures | the button is loading | "Your Web designer is adapting your texts. Follow it in the editor." and the way to the editor. A refusal is said under the line |
| OK | the line that says how a run or a decision ended | none | none | the line goes |
| Approve (a proposal) | the proposal, at the top of the settings panel | `store_approveProposal` | the button is loading, Discard is off | the site is read again with what was applied, and "Approved. Your store shows the changes now." A failure is said there, and the proposal stays |
| Discard (a proposal) | the same | `store_discardProposal` | the button is loading, Approve is off | the form opens again, and "Discarded. Your store is as it was." |
| Show my store as it is / Show the proposal | the same | none: the preview is told | none | the preview draws the settings with or without the proposal |

## Staff

The admin's stores page shows the runs of the last 30 days that made something, those that did not, and how many are going now. The AI numbers by role count the Web designer's and the Designer's calls like any other.

## Later

- Entries in [later-decisions.md](../../later-decisions.md): no second call that checks the draft against the brief; a run is not tried again by itself; a picture made for a section the Web designer then hides.

## Tests

- `@orvistra/templates`: `kit/fill.test.ts` (which settings are written, the layout choices, one group, each language, a refused value, lists, where a picture may be made).
- API unit: `site-fill-rules.spec.ts` (the Web designer's instruction and request, the Designer's request read by the pictures' own rule, a picture's size, the token bound, error keys, a lost run); `roles.spec.ts`.
- API integration (`store-site-fill.int-spec.ts`): a whole run and what it charges, the layout choices, pictures for the empty places and one section's again, pictures off or failing with the texts kept, one group, who asks and who reads, each refusal at the asking, one at a time, a public store, no credits, nothing usable, the model away, a lost run, a locked workspace, staff's numbers.
- Dashboard: `fill.test.tsx` (the note's bound, what is offered about pictures, words for every ending, saved first then asked, locked while it goes, what was made and what it took, pictures chosen or not, one section, a refusal in the dialog, opened while a run goes, a failed run, a member, Arabic; a proposal: in the preview and not the form, the store as it is, approving, discarding, a failed answer, a member, Arabic); `room.page.test.tsx` (the Web designer's window); e2e `website.spec.ts`.
- Admin: `stores.page.test.tsx` (the numbers).

## Code map

<!-- code-map
start: apps/api/src/modules/core/sites/domain/site-fills.ts
files:
  apps/api/src/modules/core/sites/domain/site-fills.ts
  apps/api/src/modules/core/sites/domain/site-fill-rules.ts
  apps/api/src/modules/core/sites/domain/site-fill-rules.spec.ts
  apps/api/src/modules/core/sites/domain/site-fill.dto.ts
  apps/api/src/modules/core/sites/domain/drawn-pictures.ts
  apps/api/src/modules/core/sites/domain/drawn-picture-rules.ts
  apps/api/src/modules/core/sites/domain/drawn-picture-rules.spec.ts
  apps/api/src/modules/core/sites/jobs/fill-site.processor.ts
  apps/api/src/modules/core/sites/sites.jobs.module.ts
  apps/api/src/modules/customer/site/features/site-fill/**
  apps/api/test/integration/store-site-fill.int-spec.ts
  packages/templates/src/kit/fill.ts
  packages/templates/src/kit/fill.test.ts
uses:
  core/brand: the fonts a store may use, offered to the Web designer for the look
  core/ai: the text and picture calls, their credits and their refusals
  core/team: the two roles as the model is told them, and the rule that reads the Designer's pictures
  core/files: whether picked photos are pictures of the workspace, and which pictures the team made
  providers/ai: the shape of a turn sent to the text model
  core/brief: whether the brief is complete, and the brief as the team reads it
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/sites/domain/site-fills.ts`. The fill action (docs/features/sites/fill.md): the person asks, and two roles of the team draft the store's site from its brief, for the whole site or for one group with a note.

**`apps/api/src/modules/core/sites/`**

| File | What it is for |
| --- | --- |
| `sites.jobs.module.ts` | The stores' job processors: the fill action's runs, the public copies of stores' pictures, and own domains. Only the worker imports this. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `drawn-picture-rules.ts` | What the Designer is asked for a store's pictures (docs/features/sites/fill.md, docs/features/sites/custom-pages.md): one picture for each numbered place, in the place's shape. Pure: no database, no clock. |  |
| `drawn-pictures.ts` | The Designer's pictures for a store: its site (docs/features/sites/fill.md) and its custom pages (docs/features/sites/custom-pages.md). |  |
| `site-fill-rules.ts` | The rules of the fill action (docs/features/sites/fill.md): what the Web designer is asked, how much may be written, and how a run ends. Pure: no database, no clock. |  |
| `site-fill.dto.ts` | A run of the fill action on a store's site (docs/features/sites/fill.md). |  |
| `site-fills.ts` | The fill action (docs/features/sites/fill.md): the person asks, and two roles of the team draft the store's site from its brief, for the whole site or for one group with a note. | `StoreSiteFill` |

**`apps/api/src/modules/core/sites/jobs/`**

| File | What it is for |
| --- | --- |
| `fill-site.processor.ts` | Runs the fill action (docs/features/sites/fill.md): one job, one run. Never retried: a run records its own failure, and the person asks again. |

**`apps/api/src/modules/customer/site/features/`**

| File | What it is for |
| --- | --- |
| `site-fill/site-fill.controller.ts` | The fill action in the dashboard's editor (docs/features/sites/fill.md): the account's owner and admins ask for the store's texts to be written from its brief; anyone who can open the workspace sees whether a run is going and how the last one ended. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `fill.ts` | The settings the action writes, in the template's order. `group`: only that group's. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/ai` | the text and picture calls, their credits and their refusals | `AiRunner`, `MadeBy`, `MediaOutcome`, `MediaRunner`, `Proposals`, `madeBy` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/brand` | the fonts a store may use, offered to the Web designer for the look | `FONT_CHOICES` |
| `core/brief` | whether the brief is complete, and the brief as the team reads it | `Briefs`, `briefIncomplete`, `firstJsonObject` |
| `core/files` | whether picked photos are pictures of the workspace, and which pictures the team made | `Files` |
| `core/team` | the two roles as the model is told them, and the rule that reads the Designer's pictures | `PRODUCT_NOT_SHOWN`, `PRODUCT_PHOTOS_MAX`, `ROLES`, `RoleId`, `lookNote`, `pictureForPost`, `splitPictures`, `taskSystemTurn`, `withoutProduct` |
| `providers/ai` | the shape of a turn sent to the text model | `TextTurn` |

**Tests**

- `apps/api/src/modules/core/sites/domain/drawn-picture-rules.spec.ts`
- `apps/api/src/modules/core/sites/domain/site-fill-rules.spec.ts`
- `apps/api/test/integration/store-site-fill.int-spec.ts`
- `packages/templates/src/kit/fill.test.ts`
<!-- /code-map -->
