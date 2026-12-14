# Packages and prices (billing, part A)

**Apps:** api, admin, landing
**Status:** built (2026-12-12)

## Purpose

Staff define the packages Orvia sells: their names, prices per region and billing period, limits, and the card each one gets on the landing. Everything the landing's pricing section shows is edited under Packages in the admin, not in the CMS: each package's own page holds its card, and a Landing text page holds the section's own words. The landing reads it all from one API read, so the page can never show a price that differs from what checkout charges (part C).

Nothing customer-facing changes until a package is published. Every active package shows on the landing, in the packages' order. Limits are stored here and enforced by part B ([trial-and-limits.md](trial-and-limits.md)).

## Main flow

```mermaid
sequenceDiagram
    participant Ad as Staff admin
    participant P as admin /packages
    participant API
    participant L as Landing
    Ad->>P: create a draft; fill details, limits, landing card, prices
    Ad->>P: Publish
    P->>API: packages_publish
    Ad->>P: later: Edit prices, card or Landing text
    P->>API: packages_setPrices / packages_update / packages_setCard / pricingText_update
    API->>API: new package version (card and text: saved in place), audit event
    API->>L: landing refresh (revalidate)
    L->>API: packages_listPublic (text, packages, VAT notes)
```

- **Pricing is not CMS content.** The CMS has no pricing entry; the migration that moved it gave each package the card copy its CMS card had, and the section's words their own row (`pricing_texts`).
- **Every price or package change on an active package makes a new version**, live at once for the landing and new subscribers. Subscribers already paying keep their period's price until renewal (part C).
- **A change refreshes the landing** the same way a CMS publish does (the landing refresh queue, `landing_refreshes`), so the landing reads the new prices without a deploy.

## Packages

```mermaid
stateDiagram-v2
    [*] --> draft: packages_create
    draft --> active: packages_publish (complete: names, limits, card, a price in each region)
    draft --> [*]: packages_delete
    active --> archived: packages_archive (optional replacement)
    archived --> active: packages_restore
```

- **A package** has a key (`a-z`, `0-9`, `-`; unique, never changed, what subscriptions refer to), a sort order (the landing's order too), a status, and its current version.
- **A version** holds everything sold: name and description (English and Arabic), prices, limits, monthly AI credits and rollover. Versions are kept for good; part C copies one onto each paid period.
- **The landing card is on the package, not its versions:** it is display copy, not what a customer buys, so a card change saves in place and never makes a version.
- **Every save names the package's `revision`** (it changes on every save and status change); a save from an older one is refused (`package_version_conflict`). This catches two admins saving the same package at once.
- **Draft:** edited in place (one version, changed until publish), and may be incomplete. Can be deleted; nothing refers to it.
- **Active:** each save creates the next version. A save cannot take away anything publishing needs (`package_not_publishable`). A package published before it had a card can still save its other sections; the page lists what it is still missing.
- **Archived:** no new subscribers; existing ones keep it until renewal, when they move to the replacement staff named, if any (part C). Read-only (`conflict`) until restored. Never deleted. Restoring makes it active again, with no replacement.
- **Publish needs** a name and description in both languages, every limit, a landing card (at least one feature, every feature and the button text in both languages) and, in **each region**, at least one billing period with a price (`package_not_publishable`; `details` lists what is missing, and the admin shows it on the package's page).

### Prices

- **One row per region and billing period:** `egypt` or `global` × `month_1`, `month_3`, `month_6`, `month_12`, in the region's currency (EGP or USD). An empty cell means that period is not sold in that region.
- **Typed by staff as the final amount**, in the currency's main unit with up to 2 decimals; stored as an integer in the smallest unit. No conversion between currencies, no VAT added, nothing derived from a discount.
- Bounds: greater than 0, at most 1,000,000.00. Shown everywhere with `Intl.NumberFormat` in the reader's language.

### Limits (enforced by part B)

- **Features are fixed in code:** `users` (members plus pending invites), `workspaces`, `ai_credits` (monthly). Each has a number or **unlimited** (an explicit flag, never a magic number).
- **Monthly AI credits** and **rollover** (off, or on with a cap) are set per package. Rollover needs a monthly number: it is refused with unlimited credits.
- Every value is required to publish; a draft may leave a limit unset. There are no defaults invented here.

### Landing card

- Each package's card: the list of features (up to 12, edited one line at a time), the button text, and "most popular", which shows the section's badge. Edited in the Landing card section of the package's page (`packages_setCard`). Saved in place, live at once for an active package; the audit record keeps each change.

### Landing text

- The section's own words, around the cards: title, subtitle, badge, region and period names, the text after a price, the switches' names for screen readers, and the saving line (`{percent}` and `{amount}` are filled in). One row, edited at `/packages/landing-text`, one section at a time.
- **Live once saved,** so every field is filled in both languages (`validation_failed`, `required`). Not versioned; the audit record keeps each change's before and after.
- **Seeded** from the repo's copy in `@orvia/content` by `content:seed`, once, like the CMS entries. With no text, the landing shows no pricing section.

### VAT notes

- One note per region, in English and Arabic (for example "Prices include VAT"), edited on `/packages`. Stored in the packages module with the prices; shown under prices on the landing, and in part C at checkout and on receipts.
- Never a rate: the system does not calculate or split VAT.

## The landing

- **One read:** `packages_listPublic` answers the section's text, the active packages in order with their cards and prices, and the VAT notes. The landing caches it with the CMS content under one tag, so one refresh updates both.
- **Every active package gets a card,** in the packages' order. Drafts and archived packages never show. A card with no button text yet (published before cards existed) shows without a button.
- **Placeholder text and packages** in `@orvia/content` (`localPackages`) are used when the landing runs without the API. Nothing seeds packages into the database: staff create them.
- **Region:** the cards show one region's prices, with a switch to the other. The first one shown comes from the visitor's country: Cloudflare, in front of the server, sends it in the `CF-IPCountry` header on every request, and the Next server reads it while rendering (`EG` shows `egypt`, any other country `global`). No header (local, or Cloudflare unsure: `XX`, `T1`) shows `global`. It is display only and never sets what anyone pays; the header is read, never stored or logged.
- **Period:** a switch between the billing periods the shown cards offer; the shortest first. A card without the chosen period shows its shortest one, labelled.
- **The switches change only what is shown,** in the browser, with no new request: the page carries both regions' prices.

### Discount per period

- **Every package shows what each longer period saves,** as a percentage and an amount, worked out from its own prices in the same region: `saving = 1-month price × months − period price`, and the percentage `saving ÷ (1-month price × months)`. For example, a 12-month price against twelve 1-month prices.
- **Shown, never stored:** the discount is display only, computed where prices are shown (the landing, the admin's price grid, the dashboard's plan page) by one shared function in `@orvia/content`, so every place shows the same number. Prices stay typed by hand; nothing is derived from a discount.
- **Rounded down** to a whole percent, so a saving is never overstated. No 1-month price in that region, or a saving under 1%: no discount is shown for that period.
- Same region and currency only: EGP prices are never compared with USD ones.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/packages` (list, Landing text, VAT notes, New package) | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/packages/landing-text` (the section's words, one section at a time) | staff, `admin` | as above |
| admin | `/packages/{packageId}` (sections, prices, versions, Publish, Archive, Restore, Delete) | staff, `admin` | as above; unknown id: an error on the page |
| landing | `/`, `/ar` (pricing section) | anyone | — |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/packages` | `packages_list` | staff, any role |
| `GET /v1/admin/packages/{packageId}` | `packages_get` | staff, any role |
| `POST /v1/admin/packages` | `packages_create` | staff, `admin` |
| `PATCH /v1/admin/packages/{packageId}` | `packages_update` | staff, `admin` |
| `PUT /v1/admin/packages/{packageId}/card` | `packages_setCard` | staff, `admin` |
| `PUT /v1/admin/packages/{packageId}/prices` | `packages_setPrices` | staff, `admin` |
| `POST /v1/admin/packages/{packageId}/publish` | `packages_publish` | staff, `admin` |
| `POST /v1/admin/packages/{packageId}/archive` | `packages_archive` | staff, `admin` |
| `POST /v1/admin/packages/{packageId}/restore` | `packages_restore` | staff, `admin` |
| `DELETE /v1/admin/packages/{packageId}` | `packages_delete` | staff, `admin`, drafts only |
| `PUT /v1/admin/packages/order` | `packages_reorder` | staff, `admin` |
| `GET /v1/admin/vat-notes` | `vatNotes_get` | staff, any role |
| `PUT /v1/admin/vat-notes` | `vatNotes_update` | staff, `admin` |
| `GET /v1/admin/pricing-text` | `pricingText_get` | staff, any role |
| `PUT /v1/admin/pricing-text` | `pricingText_update` | staff, `admin` |
| `GET /v1/packages` | `packages_listPublic` | anyone (the section's text; active packages: their current version's prices and limits, and their cards; VAT notes) |

## Actions

```mermaid
flowchart LR
    list["/packages"] -- "New package: key, name" --> edit["/packages/{id}"]
    edit -- "Edit a section: Save / Cancel" --> edit
    edit -- "Prices: grid dialog" --> edit
    edit -- Publish --> live[active, on the landing]
    edit -- "Archive: replacement" --> archived
    list -- "Landing text" --> text["/packages/landing-text"]
    text -- "Edit a section: Save / Cancel" --> text
    list -- "VAT notes: dialog" --> list
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Create a package | `/packages`, New package dialog (key, name in both languages); `admin` | `packages_create` | waits; dialog cannot close | opens the new draft; `package_key_taken`, `validation_failed` under the fields |
| Edit details, limits, credits, rollover | `/packages/{id}`, one section at a time (Details; Limits and AI credits) from locked summaries, Save or Cancel; `admin` | `packages_update` | waits | saved (draft) or a new version (active); `package_version_conflict` (reload), `package_not_publishable` (active), `validation_failed`, `conflict` (archived) |
| Edit the landing card | `/packages/{id}`, Landing card section: features are summary rows (Add, Edit one line at a time with Done, Remove, move up or down), button text, Most popular; Save or Cancel; `admin` | `packages_setCard` | waits | saved in place, landing refreshed (active); `package_version_conflict` (reload), `package_not_publishable` (active: keeps a feature and the button text), `validation_failed`, `conflict` (archived) |
| Edit prices | `/packages/{id}`, Edit prices: grid of region × period, empty = not sold; `admin` | `packages_setPrices` | waits; dialog cannot close | saved or a new version, landing refreshed; each period's discount shows beside its cell as it is typed; `package_version_conflict`, `validation_failed` under the cells |
| Publish | `/packages/{id}`, confirm; `admin` | `packages_publish` | waits | active; `package_not_publishable` (lists what is missing) |
| Archive | `/packages/{id}`, dialog: replacement (an active package, optional); `admin` | `packages_archive` | waits | archived, left off the landing; `validation_failed` (replacement not active, or itself) |
| Restore | `/packages/{id}`; `admin` | `packages_restore` | waits | active again |
| Delete a draft | `/packages/{id}`, confirm; `admin` | `packages_delete` | waits | gone, back to `/packages`; `conflict` (not a draft) |
| Reorder | `/packages`, move up / down; `admin` | `packages_reorder` | optimistic: moves at once, goes back on refusal | order saved (the dashboard's plan page uses it) |
| Edit VAT notes | `/packages`, VAT notes dialog (each region, both languages); `admin` | `vatNotes_update` | waits; dialog cannot close | saved, landing refreshed |
| Edit the landing text | `/packages/landing-text`, one section at a time (Heading; Region and period switches; Billing periods; Saving), Save or Cancel; `admin` | `pricingText_update` | waits | saved, live, landing refreshed; `validation_failed` (an empty field) |

## Rules and edge cases

- **The database keeps the rules too,** not only the API: an amount above 0 and at most 1,000,000.00; a region's prices in its own currency; rollover on only with a cap, off only without one; a package never its own replacement; a package's current version exists (checked at commit); one row of landing text.

- **Editors** cannot open Packages (sent to `/cms`); the API refuses them on every package and pricing text write (`forbidden`).
- **A package key never changes**, so subscriptions keep pointing at it. A renamed package is a new name on the same key.
- **Versions are history, not undo.** To go back, staff save the old values again, which makes a new version.
- **The landing never shows half a section:** with no text it shows no pricing section; with no active packages, the section shows no cards.
- **Concurrent edits** of one package are caught by the revision check: the second save is refused and asks to reload. The landing text has no such check: the last save wins, and the audit record shows both.
- **Arabic:** package names, descriptions, cards, the landing text and VAT notes are entered in both languages; the landing shows the reader's. The admin is English only.

## Admin controls

- **No feature flag:** packages are staff-only, and nothing reaches customers until a package is published.
- **Monitoring:** `/packages` shows each package's status, versions and (from part C) subscribers per region.

## Audit and log events

- **Audit (staff):** `package.created`, `package.updated` (version, changed fields), `package.prices_changed` (version, the cells changed as `prices.<region>.<period>`), `package.card_updated` (the fields changed, such as `card.highlighted`), `package.published`, `package.archived` (replacement), `package.restored`, `package.deleted`, `package.reordered` (the keys in order), `vat_note.updated` (per region), `pricing_text.updated` (the fields changed, such as `badge.en`).
- **Log:** `packages.created`, `packages.saved` (draft), `packages.version_created` (active), `packages.card_saved`, `packages.status_changed`, `packages.deleted`, `packages.reordered`, `packages.vat_notes_saved`, `packages.pricing_text_saved`, `packages.landing_refresh_queued`. Ids and versions only.

## Decided

Agreed 2026-12-12:

1. Prices have one source, the packages module. Everything the landing's pricing shows is edited under Packages, not in the CMS: each package's card on its page, the section's words on Landing text (decided 2026-12-12, replacing the CMS pricing entry).
2. Prices are typed by staff as the final amount per region and period; VAT is a note, never calculated.
3. Two regions, Egypt (EGP) and global (USD); only prices differ.
4. Editing an active package makes a new version, live at once for new subscribers.
5. The landing picks the first region from Cloudflare's `CF-IPCountry` header, with a switch to the other region and to each billing period, the shortest first.
6. Every package shows the discount of each longer period against its 1-month price, as a percentage and an amount, computed for display, never stored.

## Open questions

None.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Part C, which charges these prices: [subscriptions-and-payments.md](subscriptions-and-payments.md)
- The CMS and landing refresh: [landing-cms.md](../landing-cms.md); content shapes in `packages/content/`
- Swagger operations: `packages_*`, `vatNotes_*`, `pricingText_*`
- Code: `apps/api/src/modules/core/packages/` (rules, jobs), `apps/api/src/modules/admin/packages/` (routes), `apps/api/src/modules/public/packages/`, `apps/admin/src/modules/packages/`, `apps/landing/components/pricing-*.tsx`, `packages/content/src/billing.ts`
