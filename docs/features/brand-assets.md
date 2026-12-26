# Brand assets

**Apps:** api, dashboard
**Status:** built 2026-12-14 (plan 08, section 7, step 4, part 2 of 3), behind `brand_assets`. Files themselves (uploads, the limit, storage) are in [files-and-storage.md](files-and-storage.md).

## Purpose

A workspace keeps its brand in one place: its logos (the one uploaded, and the brand's two: main and for dark backgrounds), its colours, its fonts and a library of photos. Your team reads the colours and fonts with the brief; the logo is put on every picture the Designer makes for a campaign (`withLogo`, team-roles.md) and shown by the workspace's store.

## Main flow

```mermaid
sequenceDiagram
    participant O as owner or admin
    participant D as dashboard
    participant A as API
    participant P as Postgres
    O->>D: opens Your brand
    D->>A: brand_get, files_list (photos)
    O->>D: drops a logo on a slot
    D->>D: checks type, size and the storage left
    D->>A: files_upload (kind logo, slot)
    A->>P: one transaction: the new logo is ready, the slot's old one is deleted
    O->>D: adds a colour (hex, name, role)
    D->>A: brand_addColor
    O->>D: labels a photo, links it to a product
    D->>A: files_update
    Note over A,P: when the team works: the compiled brief gains the colours with a role and the fonts
```

- **Logos.** Two slots: the main logo, and one for dark backgrounds. A slot holds one logo: a new upload replaces the old one in the same transaction that makes the new one ready, so a failed upload leaves the old logo in place. The old logo's space is given back.
- **Colours.** Each is a hex code, with an optional name (40 characters) and an optional role: main, accent, background, text or other. `#abc`, `abc` and `#AABBCC` are all stored as `#AABBCC`. There is no product limit on how many; 500 per workspace is a guard only (`brand_colors_full`).
- **Fonts.** One for headings, one for body text, stored by name: one of the fonts offered (`fontChoices` in `brand_get`), or any other name (60 characters). No font file is stored.
- **Fonts are shown at work.** In the list each name is written in its own font, and the font chosen is shown under it as a line in English and a line in Arabic (bold for headings, regular for body text); the saved fonts show the same way. The font files ship with the dashboard (nothing is fetched from another site) and each loads when first shown. A font named by hand has no preview. A font added to `FONT_CHOICES` needs its file added in `font-preview.ts`, or it shows without one.
- **A colour is picked in a dialog** (2026-12-14): by eye on a square (saturation, brightness) and a hue strip, by typing its hex code, or from anywhere on the screen where the browser offers that (Chromium browsers). The three stay in step, and a tile shows the colour with its name written in black or white, whichever reads better.
- **Photos.** Each can carry what it shows (product, lifestyle, team) and one product of the brief. Removing the product keeps the photo, without its link.
- **An empty kit starts with the logo alone** (decided 2026-12-23, the owner): with no main logo and no colour, the page shows one place to drop the logo, and the rest of the kit comes once it is in or when the person chooses "Set it up yourself". When a main logo is put in a kit that has no colour yet, its identity is set from it at once by the same call as the button below (`useLogoIdentity`). The person then reads the kit and changes or adds what they like. The page is the same component on its own address and as onboarding's step.
- **Colours and fonts from the logo are one call** (decided 2026-12-23, the owner: one button). `brand_identityFromLogo` reads the colours from the logo's pixels (no model, no credits, as `brand_colorsFromLogo`) and, at the same time, has the Designer look at the logo and name a heading and a body font from the brand's list (one AI action with the picture; credits). The two are apart inside the call on purpose: **the fonts never stop the colours**. With no credits, AI closed, a model that reads no pictures, or no font of the list coming back, the colours are still set and the answer says which (`fonts`: `no_credits`, `unavailable`, `not_found`). The fonts are a best match, not the logo's own lettering, which is often drawn by hand. **Fonts are saved only where the brand had none**; fonts a person chose are never replaced: the suggestion comes back (`suggested`) and the person uses it through `brand_saveFonts`, a part with no match keeping its font.
- **Three logos, three places, and none fills another** (decided 2026-12-23, the owner). `uploaded` is the logo as the person gave it: the source the team reads (colours, fonts, the drawing) and nothing else; it is never changed or replaced by what is made from it. `main` and `dark` are the brand's two logos: the Designer draws them from the uploaded one, or a person uploads their own in the Logos section. An upload fills neither. Where a page shows the brand's main logo before there is one (a store), the uploaded one is shown in its place (`logoToShow`); that is a reading, nothing is copied. A brand whose logo was uploaded as `main` before `uploaded` existed has that file moved to `uploaded` the first time its logos are drawn.
- **The uploaded logo's row stays on the page** (decided 2026-12-23, the owner: the input stays on the same screen so the action can be done again, and stays quiet). Above the kit, for the owner and admins, one row: the uploaded logo, **Set colours and fonts from logo**, **Draw my brand's logos**, and **Replace logo**, which opens the same zone the kit started with. One result shows at a time under the row.
- **The Designer draws the brand's logos** (decided 2026-12-23, the owner chose a drawing by the picture model over plain resizing). `brand_redrawLogo` sends the uploaded logo to the picture model as the picture to change, once per version, **one after the other** (each holds credits while it is drawn, and two holds at once refused accounts that could pay for both): the main one sharp on white, then the one for dark backgrounds on black (dark parts made white, brand colours kept). The plain ground is then taken out on our server (`groundToAlpha`: no model), so each is a transparent PNG of 1024 px, trimmed. **Each version that comes out is the brand's logo in its place at once**, stored like an upload and counted in storage, taking the place of the version before; each has a PNG download. A version that was not made says why (`mainMissing`, `darkMissing`: `no_credits`, `no_space`, `failed`) and the logo in its place stays. It can be asked again as often as the person likes; each time uses credits for what was drawn, said after. `redraw` on `brand_get` says beforehand whether it can be asked (pictures on, and a model that takes a picture to change).
- **Colours from the logo, in one click** (decided 2026-12-23, onboarding.md). Once there is a main logo, "Take colours from logo" reads it small on the API's own server (no model, no credits) and sets the main colour, and an accent when the logo has a second colour clearly apart from it: the oldest colour of that role changes, or one is added, its name cleared. Transparent pixels and a white or near-black background are left out, close shades count as one, and specks under 2% are ignored; a logo with no colour gives its dark shade as the main one (`logoPalette` in `brand-rules.ts`). A file that cannot be read, or has no colour, is `brand_logo_unreadable`; no main logo is `brand_logo_missing`.
- **In the brief.** The compiled brief ends with the colours that have a role (in role order, at most 12, then a count of the rest) and the fonts, labelled in English or Arabic like the rest of it. A brand with no roles and no fonts adds nothing.
- **Before an upload is sent,** the dashboard checks its type, its size and the storage the account has left, and says which one refused it. The API checks all three again.

## Routes

| Page | Path | Who can open it |
| --- | --- | --- |
| Your brand | `/w/{workspaceId}/brand` | whoever can open the workspace; only the account's owner and admins change it |
| Files | `/w/{workspaceId}/files` | whoever can open the workspace; only the account's owner and admins remove files |

The top bar's usage panel shows the account's storage as a bar with its numbers, marks the usage button from 80% full, and opens Files ([free-account.md](billing/free-account.md)). The storage part and both side-bar links show only while `brand_assets` is on.

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/brand` | `brand_get` | whoever can open the workspace |
| `PUT /v1/workspaces/{workspaceId}/brand/fonts` | `brand_saveFonts` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/brand/colors` | `brand_addColor` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/brand/colors/from-logo` | `brand_colorsFromLogo` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/brand/logo/redraw` | `brand_redrawLogo` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/brand/identity/from-logo` | `brand_identityFromLogo` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/brand/colors/{colorId}` | `brand_updateColor` | the account's owner and admins |
| `DELETE /v1/workspaces/{workspaceId}/brand/colors/{colorId}` | `brand_removeColor` | the account's owner and admins |
| `PATCH /v1/workspaces/{workspaceId}/files/{fileId}` | `files_update` | the account's owner and admins |

`files_upload` takes `slot` with a logo (required) and `label` and `productId` with a photo; `files_list` narrows by `label` and `productId`.

## Actions

| Page | Action | Calls | Result, errors |
| --- | --- | --- | --- |
| Your brand | Drop a logo on a slot, or Replace | `files_upload` | the logo in its slot. Refused before sending: wrong type, over 10 MB, not enough storage left. From the API: the upload errors of files-and-storage.md |
| Your brand | Remove a logo or a photo | `files_delete` | asks first; gone for good, space given back |
| Your brand, and onboarding's brand step | Add your logo (an empty kit) | the file's upload (`slot=uploaded`), then `brand_identityFromLogo` | waits: the zone says it is sending, then a line says the logo is being read. The kit opens with its colours and fonts, the logo's row saying what was set and what was not (no colour read, fonts skipped and why) |
| Your brand, and onboarding's brand step | Set it up yourself (an empty kit) | none | the kit opens empty |
| Your brand, and onboarding's brand step | Set colours and fonts from logo (the logo's row) | `brand_identityFromLogo` | waits: the button is busy and a line says the logo is being read. Then what was set; fonts the person had stay, with **Use these fonts** (`brand_saveFonts`) for the suggested ones. `brand_logo_missing` under the row |
| Your brand, and onboarding's brand step | Replace logo (the logo's row) | the file's upload | the zone opens under the row and says it is sending; colours and fonts a person has are not changed by it |
| Your brand, and onboarding's brand step | Draw my brand's logos, Redraw again (the uploaded logo's row) | `brand_redrawLogo` | waits, up to a minute or two: the button is busy and a line says the Designer is drawing. Then both logos show on the ground they are for, in the brand already, each with **Download PNG**, and the credits used; one that was not made says why. `brand_logo_redraw_failed`, `credits_exhausted`, `ai_media_closed`, `ai_unavailable` under the row; with `redraw` unavailable the button is not shown |
| Your brand, and onboarding's brand step | Take colours from logo (shown once there is a main logo) | `brand_colorsFromLogo` | waits: the button is busy. `brand_logo_missing`, `brand_logo_unreadable`, `brand_colors_full` above the buttons |
| Your brand | Add, edit or remove a colour | `brand_addColor`, `brand_updateColor`, `brand_removeColor` | one colour at a time, in a dialog with the colour picker. `validation_failed` under the field, `brand_colors_full`, `not_found` |
| Your brand | Edit fonts | `brand_saveFonts` | a locked summary until opened, each font with its preview; "Another font" asks for its name |
| Your brand | Drop photos (up to 10 at once) | `files_upload` | sent one after another; the first refusal stops the rest |
| Your brand | Edit a photo | `files_update` | its label and product. A product of another workspace: `validation_failed` |
| Files | Edit a file | `files_update` | its name (120 characters) and description (500), one file at a time in a dialog; any listed file, a logo or a file the team made included. An empty field clears it. Too long: under its field. A photo also has its label and product there, the same two as on Your brand; the dialog waits for the brief's products before it shows the form, so a product is never cleared by a list that did not load |
| Files | Download | `files_content` (`download=1`) | the stored file, named after the file's name |
| Files | Remove | `files_delete` | asks first |

Every change answers `files_closed` while the flag is off and `forbidden` to a member. With no plan the brand is still edited, and a new file is taken while it fits the base storage every account has (files-and-storage.md); past it a new file is refused (`plan_required`).

## Data

- `WorkspaceBrand`: one row per workspace, made on the first save: the two font names and who last changed them.
- `BrandColor`: hex (checked by the database too), name, role.
- `WorkspaceFile` gains `logoSlot` (`uploaded`, `main`, `dark`), `photoLabel` and `productId`. The database allows one ready logo per workspace and slot, a slot only on logos, and a label or product only on photos.
- Colours and fonts are deleted with the workspace (rules `brand.colors`, `brand.fonts`).
- The account's export carries each workspace's colours and fonts (`brands` in `data.json`) and its files.

## Admin monitoring and controls

- **Flag `brand_assets`** (shared with files). Off: nothing of the brand changes (`files_closed`), the pages say so, and the brand is still read, so the compiled brief keeps its colours and fonts.
- **The redraw is stopped with pictures**: flag `ai_media` off, or no picture model set, and `redraw` answers `unavailable`. Its spend shows in the admin's AI numbers under the action `brand.logo_redraw`; credits and the daily cap apply as to every picture. At most 30 drawings an hour per person; credits are the real limit.
- **The fonts of `brand_identityFromLogo`** follow AI: closed or with a model that reads no pictures, `fontSuggestion` answers `unavailable` and the call sets colours only. Its spend is the action `brand.fonts_from_logo`. At most 20 an hour per person.
- **Log:** `brand.colors_from_logo`, `brand.fonts_from_logo`, `brand.fonts_from_logo_failed`, `brand.logo_redrawn`, `brand.logo_redraw_failed`, `brand.color_saved`, `brand.color_removed`, `brand.fonts_saved`, with ids only. A logo's bytes and the prompts are never logged. Hex values, colour names and font names are never logged.
- No audit events and no staff screen: staff do nothing to a brand.

## Release

With `brand_assets`: see files-and-storage.md. Turning the flag off needs no clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/brand/domain/brand-kits.ts
files:
  apps/api/src/modules/core/brand/**
  apps/api/src/modules/customer/brand/**
  apps/dashboard/src/modules/brand/**
  apps/api/test/integration/brand-assets.int-spec.ts
  apps/api/test/integration/logo-redraw.int-spec.ts
  apps/dashboard/e2e/brand.spec.ts
uses:
  core/accounts: who is a member of the account or workspace, and with which role
  core/auth: the signed-in person who acts
  core/files: logos and photos are workspace files: stored, counted and deleted there
  core/ai: the Designer's redraw of the logo goes through the media runner, and the fonts from the logo through the AI runner: credits, the daily cap and the models
  core/brief: reads the first JSON object in a model's answer (`firstJsonObject`)
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/brand/domain/brand-kits.ts`. A workspace's colours and fonts (docs/features/brand-assets.md). Its logos and photos are files (modules/core/files).

**`apps/api/src/modules/core/brand/`**

| File | What it is for |
| --- | --- |
| `brand.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | Brand colours and fonts (docs/features/brand-assets.md). Logos and photos are files (files.files). |

**`apps/api/src/modules/core/brand/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `brand-kits.ts` | A workspace's colours and fonts (docs/features/brand-assets.md). Its logos and photos are files (modules/core/files). | `BrandColor`, `WorkspaceBrand` |
| `brand-rules.ts` | Rules for a workspace's colours and fonts (docs/features/brand-assets.md). Pure: no database. |  |
| `brand.dto.ts` | Colours and fonts, as the core service gives them; the route adds the logos. |  |
| `brand.events.ts` | Log event names for brand colours and fonts (backend-logging skill). Ids only: names and values are never logged. |  |

**`apps/api/src/modules/customer/brand/`**

| File | What it is for |
| --- | --- |
| `brand.module.ts` | Dashboard routes for a workspace's brand: its colours and fonts, with its logos, and the Designer's redraw of the main logo. |

**`apps/api/src/modules/customer/brand/features/`**

| File | What it is for |
| --- | --- |
| `brand/brand.controller.ts` | A workspace's brand (docs/features/brand-assets.md): its logos, colours and fonts. Anyone who can open the workspace reads it; the account's owner and admins change it. |
| `logo-identity/logo-fonts-rules.ts` | Fonts suggested from the logo (docs/features/brand-assets.md): what the model that looks at the logo is asked, and how its answer becomes two names of the brand's own list. Pure. |
| `logo-identity/logo-fonts.service.ts` | The fonts that suit a logo (docs/features/brand-assets.md): the Designer looks at the picture and names two fonts of the brand's list. |
| `logo-identity/logo-identity.controller.ts` | The brand's colours and fonts from its main logo, in one call (docs/features/brand-assets.md). The account's owner and admins. |
| `logo-identity/logo-identity.dto.ts` | What one reading of the main logo gave the brand. Read the brand again for what it holds now. |
| `logo-identity/logo-identity.service.ts` | "Set my identity from the logo" (docs/features/brand-assets.md): one reading of the main logo gives the brand its colours (read from the pixels: no model, no credits, always) and its fonts (the Designer's guess: credits, and only when AI can look at a picture). |
| `logo-redraw/logo-redraw-rules.ts` | Takes a plain white or black ground out of a picture (`rgba`, 4 bytes a pixel, changed in place and returned): each pixel becomes as see-through as it is close to the ground's colour, and its own colour is worked back out, so soft edges stay soft and show no halo on another background. |
| `logo-redraw/logo-redraw.controller.ts` | The Designer's redraw of the main logo (docs/features/brand-assets.md). The account's owner and admins. |
| `logo-redraw/logo-redraw.dto.ts` | What the Designer drew from the uploaded logo: each version that came out is the brand's logo in its place now. |
| `logo-redraw/logo-redraw.service.ts` | The Designer draws the brand's two logos from the one the person uploaded (docs/features/brand-assets.md): the main one, sharp, and the one for dark backgrounds, each a transparent PNG. |

**`apps/api/src/modules/customer/brand/shared/`**

| File | What it is for |
| --- | --- |
| `font-suggestion-availability.ts` | Whether fonts can be suggested from a logo now (docs/features/brand-assets.md): AI is open and the model in use reads pictures. The one answer, for the brand's read and for the action. |
| `logo-colors.service.ts` | "Take the colours from the logo" in one click (docs/features/brand-assets.md): the main logo is read small, on this server, and its colours become the brand's main and accent. No model. |
| `redraw-availability.ts` | Whether the Designer can redraw a logo now (docs/features/brand-assets.md): pictures are on, and the picture model in use takes a picture to change. |

**`apps/dashboard/src/modules/brand/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the brand module. Other code imports only from here. |
| `messages.ts` | Brand module strings (`brand.*`): the brand page and the files page. Arabic copy needs native review before launch. |
| `routes.tsx` | The dashboard's brand pages: the brand kit at `/w/$workspaceId/brand` and the files at `/w/$workspaceId/files` (brand-assets.md, Routes). |

**`apps/dashboard/src/modules/brand/features/`**

| File | What it is for |
| --- | --- |
| `brand-kit/brand-sections.tsx` | The brand page's logos, colours and fonts. UI only; see use-brand. |
| `brand-kit/brand-start.tsx` | The one place for the logo, on the page. |
| `brand-kit/brand.page.tsx` | Your brand (brand-assets.md): logos, colours, fonts and photos, one thing open at a time. `leftBytes` is the storage the account has left (null: no limit). |
| `brand-kit/brand.schema.ts` | The brand kit forms' rules: a colour, the fonts, a photo's details (brand-assets.md). Mirrors the API's brand bodies. |
| `brand-kit/color.dialog.tsx` | One colour, added or changed: picked by eye on the square and the strip, typed as a hex code, or taken from anywhere on the screen (a logo, a website) where the browser can. |
| `brand-kit/logo-identity.tsx` | What one reading of the logo gave the brand: its colours, and its fonts. Fonts the brand had are never replaced: the ones that suit the logo wait here for the person to use. |
| `brand-kit/logo-redraw.tsx` | What the Designer drew from the uploaded logo: the brand's two logos, each on the ground it is for, in the brand already and there to download as a PNG. |
| `brand-kit/photos-section.tsx` | The photo library: a card each, its label and product edited one photo at a time. |
| `brand-kit/use-brand.ts` | The brand page's data and forms. No markup. |
| `files/file-details.dialog.tsx` | The Edit button of one file, and the dialog it opens: its name and description, and for a photo what it shows and the product it is linked to. |
| `files/file-details.schema.ts` | What the Files page edits on one file: its name and description, and for a photo its label and product. Pure: no React. |
| `files/file-video.dialog.tsx` | A video the team made, as a button showing its poster, a play mark and its length: pressed, the video opens in a dialog with a player's own controls. |
| `files/file-view.dialog.tsx` | A file's picture as a button: pressed, the picture itself (not its thumbnail) opens large in a dialog, under its name and description. `children` is what the button shows: the card's thumbnail. |
| `files/files.page.tsx` | Every file the workspace keeps, a card each with its picture, name, description and size (files-and-storage.md). A picture opens large when pressed. |
| `files/use-file-details.ts` | Editing one file on the Files page: the products a photo can be linked to, and the form. No markup. |
| `files/use-files-page.ts` | The files page's data: every file of the workspace, a page at a time. No markup. |

**`apps/dashboard/src/modules/brand/shared/`**

| File | What it is for |
| --- | --- |
| `brand-queries.ts` | The brand module's reads with their cache keys, and what is read again after the brand or its files change. |
| `brand.service.ts` | A field left out stays as it is; null clears it. |
| `choice.tsx` | One choice from a list. |
| `file-parts.tsx` | The pieces the brand page and the files page share. UI only; see use-files. |
| `photo.schema.ts` | A photo's label and the product it shows, as the brand page and the Files page edit them (brand-assets.md). Pure: no React. |
| `use-files.ts` | Uploading and removing a workspace's files. No markup. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account or workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/ai` | the Designer's redraw of the logo goes through the media runner, and the fonts from the logo through the AI runner: credits, the daily cap and the models | `AiRunner`, `MediaRunner` |
| `core/auth` | the signed-in person who acts | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | reads the first JSON object in a model's answer (`firstJsonObject`) | `firstJsonObject` |
| `core/files` | logos and photos are workspace files: stored, counted and deleted there | `Files`, `LOGO_VARIANTS`, `WorkspaceFileDto`, `logoToRead` |

**Tests**

- `apps/api/src/modules/core/brand/domain/brand-rules.spec.ts`
- `apps/api/src/modules/customer/brand/features/logo-identity/logo-fonts-rules.spec.ts`
- `apps/api/src/modules/customer/brand/features/logo-redraw/logo-redraw-rules.spec.ts`
- `apps/api/test/integration/brand-assets.int-spec.ts`
- `apps/api/test/integration/logo-redraw.int-spec.ts`
- `apps/dashboard/e2e/brand.spec.ts`
- `apps/dashboard/src/modules/brand/features/brand-kit/brand.page.test.tsx`
- `apps/dashboard/src/modules/brand/features/brand-kit/brand.schema.test.ts`
- `apps/dashboard/src/modules/brand/features/files/files.page.test.tsx`
<!-- /code-map -->
