# Brand assets

**Apps:** api, dashboard
**Status:** built 2026-12-14 (plan 08, section 7, step 4, part 2 of 3), behind `brand_assets`. Files themselves (uploads, the limit, storage) are in [files-and-storage.md](files-and-storage.md).

## Purpose

A workspace keeps its brand in one place: two logos, its colours, its fonts and a library of photos. Your team reads the colours and fonts with the brief, and later picks logos and photos for what it makes.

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
- **In the brief.** The compiled brief ends with the colours that have a role (in role order, at most 12, then a count of the rest) and the fonts, labelled in English or Arabic like the rest of it. A brand with no roles and no fonts adds nothing.
- **Before an upload is sent,** the dashboard checks its type, its size and the storage the account has left, and says which one refused it. The API checks all three again.

## Routes

| Page | Path | Who can open it |
| --- | --- | --- |
| Your brand | `/w/{workspaceId}/brand` | whoever can open the workspace; only the account's owner and admins change it |
| Files | `/w/{workspaceId}/files` | whoever can open the workspace; only the account's owner and admins remove files |

The top bar shows the account's storage as a bar, with the numbers in its name and tooltip; it opens Files. The bar and both side-bar links show only while `brand_assets` is on.

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/brand` | `brand_get` | whoever can open the workspace |
| `PUT /v1/workspaces/{workspaceId}/brand/fonts` | `brand_saveFonts` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/brand/colors` | `brand_addColor` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/brand/colors/{colorId}` | `brand_updateColor` | the account's owner and admins |
| `DELETE /v1/workspaces/{workspaceId}/brand/colors/{colorId}` | `brand_removeColor` | the account's owner and admins |
| `PATCH /v1/workspaces/{workspaceId}/files/{fileId}` | `files_update` | the account's owner and admins |

`files_upload` takes `slot` with a logo (required) and `label` and `productId` with a photo; `files_list` narrows by `label` and `productId`.

## Actions

| Page | Action | Calls | Result, errors |
| --- | --- | --- | --- |
| Your brand | Drop a logo on a slot, or Replace | `files_upload` | the logo in its slot. Refused before sending: wrong type, over 10 MB, not enough storage left. From the API: the upload errors of files-and-storage.md |
| Your brand | Remove a logo or a photo | `files_delete` | asks first; gone for good, space given back |
| Your brand | Add, edit or remove a colour | `brand_addColor`, `brand_updateColor`, `brand_removeColor` | one colour at a time, in a dialog with the colour picker. `validation_failed` under the field, `brand_colors_full`, `not_found` |
| Your brand | Edit fonts | `brand_saveFonts` | a locked summary until opened, each font with its preview; "Another font" asks for its name |
| Your brand | Drop photos (up to 10 at once) | `files_upload` | sent one after another; the first refusal stops the rest |
| Your brand | Edit a photo | `files_update` | its label and product. A product of another workspace: `validation_failed` |
| Files | Download | `files_content` (`download=1`) | the stored file |
| Files | Remove | `files_delete` | asks first |

Every change answers `files_closed` while the flag is off and `forbidden` to a member. With no plan the brand is still edited; only a new file is refused (`plan_required`), unless storage was given.

## Data

- `WorkspaceBrand`: one row per workspace, made on the first save: the two font names and who last changed them.
- `BrandColor`: hex (checked by the database too), name, role.
- `WorkspaceFile` gains `logoSlot`, `photoLabel` and `productId`. The database allows one ready logo per workspace and slot, a slot only on logos, and a label or product only on photos.
- Colours and fonts are deleted with the workspace (rules `brand.colors`, `brand.fonts`).
- The account's export carries each workspace's colours and fonts (`brands` in `data.json`) and its files.

## Admin monitoring and controls

- **Flag `brand_assets`** (shared with files). Off: nothing of the brand changes (`files_closed`), the pages say so, and the brand is still read, so the compiled brief keeps its colours and fonts.
- **Log:** `brand.color_saved`, `brand.color_removed`, `brand.fonts_saved`, with ids only. Hex values, colour names and font names are never logged.
- No audit events and no staff screen: staff do nothing to a brand.

## Release

With `brand_assets`: see files-and-storage.md. Turning the flag off needs no clean-up.
