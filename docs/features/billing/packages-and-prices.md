# Packages and prices (billing, part A)

**Apps:** api, admin, landing
**Status:** built (2026-12-12)

## Purpose

Staff define the packages Orvistra sells: their names, prices per billing period (in EGP), limits, and the card each one gets on the landing. Everything the landing's pricing section shows is edited under Packages in the admin, not in the CMS: each package's own page holds its card, and a Landing text page holds the section's own words. The landing reads it all from one API read, so the page can never show a price that differs from what checkout charges (part C).

Nothing customer-facing changes until a package is published. Every active package shows on the landing, in the packages' order. Limits are stored here and enforced by part B ([free-account.md](free-account.md)). The pricing section opens with the free start's card, before the packages: its numbers come from the same read (`free`), its words from the landing's code (free-account.md).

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
    draft --> active: packages_publish (complete: names, limits, card, a price)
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
- **Publish needs** a name and description in both languages, every limit, a landing card (the button text, and every extra line it has, in both languages) and at least one billing period with a price (`package_not_publishable`; `details` lists what is missing, and the admin shows it on the package's page).

### Prices

- **One row per billing period:** `month_1`, `month_3`, `month_6`, `month_12`, in EGP, the one currency (decided 2026-12-20, plan 14). An empty cell means that period is not sold.
- **Typed by staff as the final amount**, in the currency's main unit with up to 2 decimals; stored as an integer in the smallest unit. No VAT added, nothing derived from a discount.
- Bounds: greater than 0, at most 1,000,000.00. Shown everywhere with `Intl.NumberFormat` in the reader's language.

### Limits (enforced by part B)

- **Features are fixed in code:** `users` (members plus pending invites), `workspaces`, `aiCredits` (monthly) and `storageMb` (the plan's storage, in MB, on top of the base storage every account has). Each has a number or **unlimited** (an explicit flag, never a magic number).
- **Monthly AI credits** and **rollover** (off, or on with a cap) are set per package. Rollover needs a monthly number: it is refused with unlimited credits.
- Every value is required to publish; a draft may leave a limit unset. There are no defaults invented here.

### Kind: marketing, a website, or both

Decided 2026-12-20 (plan 12). A package can be sold for the marketing team, for a store's website, or both, each priced on its own.

- **Two facts decide it:** `includesMarketing` (going live on social: connecting accounts and posting; the AI team works on every package and with no plan since 2026-12-21) and `websitesCovered` (the websites it covers with no slot). The kind is worked out from them by `packageKind` (`marketing`, `website`, `bundle`, or `none`) and never stored; the API answers it and the apps only show it.
- **Publishing refuses a `none` package** (it sells nothing): `missing` names `kind`.
- **A store's own domain** is a switch of the package, `includesOwnDomain`, off by default (owner, 2026-12-20). It is copied to each paid period, and the free account has none ([own-domains.md](../sites/own-domains.md)).
- **Free custom designs**, `customDesigns`, 0 to 10, 0 by default (owner, 2026-12-23): given once per account, the first time it pays for a package version that includes any ([custom-designs.md](../sites/custom-designs.md)).
- **Every version and paid period carries `includesMarketing`**, copied like the limits. Every package and period before it had marketing.
- **The landing card lists what the package includes** from these facts (the marketing line, the websites line), in words staff edit under Landing text (`includes`); it is never typed into a card.
- **The marketing gate** is `Entitlements.requireMarketing`, asked only when going live on social (connecting an account; a post due checks the same): [free-account.md](free-account.md). The AI team works on every package and with no plan (decided 2026-12-21).

### Landing card

- **What a card lists** (decided 2026-12-24): first everything the package includes, written from its own options by `packageFacts` (`@orvistra/content/billing`) in the section's words: the marketing line, the websites it covers, its own domain, free custom designs, people, workspaces, monthly AI credits, rollover and storage. A switch that is off and a count of 0 are left out; every limit is listed. The dashboard's plans page lists the same facts in its own words, so an option staff set is never missing from one of them. Then the card's own extra lines, for what is not an option; none is needed.
- Each package's card: the extra lines (up to 12, edited one line at a time), the button text, and "most popular", which shows the section's badge. Edited in the Landing card section of the package's page (`packages_setCard`). Saved in place, live at once for an active package; the audit record keeps each change.

### Landing text

- **A card's storage line** (decided 2026-12-15) is written from the package's own storage limit, with the section's storage text (`{size}`, filled in as a size a person reads, 500 MB or 20 GB, since 2026-12-26, or the unlimited text). Since 2026-12-24 it is the last of the lines written from the package's options (`packageFacts`), no longer the card's first line. It is never typed into the card's features, so the card cannot say a different number from the limit.
- **No card sells a number of roles** (decided 2026-12-13): every package includes every role (team-roles.md).
- The section's own words, around the cards: title, subtitle, badge, period names, the text after a price, the switches' names for screen readers, and the saving line (`{percent}` and `{amount}` are filled in); and the words each card's facts are written in: what a package includes (`includes`: marketing, websites, its own domain, free custom designs; `{count}` is filled in), people, workspaces, AI credits and rollover (`limits`), and storage (`storage`, `{size}`). One row, edited at `/packages/landing-text`, one section at a time.
- **Live once saved,** so every field is filled in both languages (`validation_failed`, `required`). Not versioned; the audit record keeps each change's before and after.
- **Seeded** from the repo's copy in `@orvistra/content` by `content:seed`, once, like the CMS entries. With no text, the landing shows no pricing section.

### VAT note

- One note, in English and Arabic (for example "Prices include VAT"), edited on `/packages`. Stored in the packages module with the prices; shown under prices on the landing, and in part C at checkout and on receipts.
- Never a rate: the system does not calculate or split VAT.

## The landing

- **One read:** `packages_listPublic` answers the section's text, the active packages in order with their cards and prices, and the VAT note. The landing caches it with the CMS content under one tag, so one refresh updates both.
- **Whether a plan can be bought:** the same read answers `subscriptionsOpen`: payments are running (the provider is not `disabled`) and new subscriptions are open (the `customer_subscriptions` flag). The API works it out for each request, outside its one-minute cache. While it is false the landing still shows every package and price, but each package's button is off ("Opening soon") and a box under the cards offers "Contact us for a demo" (the contact page) and the phone number to call (`lib/contact.ts`); the free start stays open. Neither switch refreshes the landing, so the landing also reads the packages again once its copy is a minute old (`PACKAGES_MAX_AGE_SECONDS`).
- **Every active package gets a card,** in the packages' order. Drafts and archived packages never show. A card with no button text yet (published before cards existed) shows without a button.
- **Placeholder text and packages** in `@orvistra/content` (`localPackages`) are used when the landing runs without the API. Nothing seeds packages into the database: staff create them.
- **EGP for everyone,** in either language (decided 2026-12-20, plan 14): there is one price list, so the visitor's country decides nothing.
- **Period:** a switch between the billing periods the shown cards offer; the shortest first. A card without the chosen period shows its shortest one, labelled.
- **The period switch changes only what is shown,** in the browser, with no new request: the page carries every period's price.

### Adding to a package

Decided 2026-12-26 (plan 17, stages 8 and 11; the rules are in [renewing-lines.md](renewing-lines.md) and [customize-a-plan.md](customize-a-plan.md)). A card has one button; what is added is chosen on the page it opens, `/plan`.

- **Each package answers what can be added to it** (`extras`): extra workspaces, websites and blocks of monthly credits, each with its monthly price, or null where it is not offered (no price set, `add_ons` off, or the package has no bound on it). While no plan can be bought (`subscriptionsOpen` false) `/plan` says so and offers nothing to choose.
- **The total is the API's** (`packages_quote`), with its parts apart. The browser asks the landing's own server (`/api/quote`), which knows where the API is and keeps each answer a minute under the packages' tag; saving line prices refreshes both. A total that could not be read is said, with a way to try again. The quote also answers the package's name and a better deal, if there is one.
- **The page carries the choice** into sign-up or sign-in as numbers of things, never a price ([sign-up-and-sign-in.md](../customer-accounts/sign-up-and-sign-in.md), A plan chosen first).

### Discount per period

- **Every package shows what each longer period saves,** as a percentage and an amount, worked out from its own prices: `saving = 1-month price × months − period price`, and the percentage `saving ÷ (1-month price × months)`. For example, a 12-month price against twelve 1-month prices.
- **Shown, never stored:** the discount is display only, computed where prices are shown (the landing, the admin's price grid, the dashboard's plan page) by one shared function in `@orvistra/content`, so every place shows the same number. Prices stay typed by hand; nothing is derived from a discount.
- **Rounded down** to a whole percent, so a saving is never overstated. No 1-month price, or a saving under 1%: no discount is shown for that period.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/packages` (list, New package, the VAT note, and links to Landing text, Free account at `/packages/free` and Add-ons at `/packages/add-ons`: free-account.md, add-ons-and-credits.md) | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/packages/landing-text` (the section's words, one section at a time) | staff, `admin` | as above |
| admin | `/packages/{packageId}` (sections, prices, versions, Publish, Archive, Restore, Delete) | staff, `admin` | as above; unknown id: an error on the page |
| landing | `/`, `/ar` (pricing section) | anyone | — |
| landing | `/plan`, `/ar/plan` (customise a package before an account: [customize-a-plan.md](customize-a-plan.md)) | anyone; not indexed | — |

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
| `GET /v1/admin/vat-note` | `vatNote_get` | staff, any role |
| `PUT /v1/admin/vat-note` | `vatNote_update` | staff, `admin` |
| `GET /v1/admin/pricing-text` | `pricingText_get` | staff, any role |
| `PUT /v1/admin/pricing-text` | `pricingText_update` | staff, `admin` |
| `GET /v1/packages` | `packages_listPublic` | anyone (the section's text; active packages: their current version's prices and limits, and their cards and what can be added to each; VAT notes) |
| `GET /v1/packages/{key}/quote` | `packages_quote` | anyone, rate limited (a package with extras, priced for one period) |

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
| Edit the landing card | `/packages/{id}`, Landing card section: features are summary rows (Add, Edit one line at a time with Done, Remove, move up or down), button text, Most popular; Save or Cancel; `admin` | `packages_setCard` | waits | saved in place, landing refreshed (active); `package_version_conflict` (reload), `package_not_publishable` (active: keeps the button text), `validation_failed`, `conflict` (archived) |
| Edit prices | `/packages/{id}`, Edit prices: one row per period, empty = not sold; `admin` | `packages_setPrices` | waits; dialog cannot close | saved or a new version, landing refreshed; each period's discount shows beside its cell as it is typed; `package_version_conflict`, `validation_failed` under the cells |
| Publish | `/packages/{id}`, confirm; `admin` | `packages_publish` | waits | active; `package_not_publishable` (lists what is missing) |
| Archive | `/packages/{id}`, dialog: replacement (an active package, optional); `admin` | `packages_archive` | waits | archived, left off the landing; `validation_failed` (replacement not active, or itself) |
| Restore | `/packages/{id}`; `admin` | `packages_restore` | waits | active again |
| Delete a draft | `/packages/{id}`, confirm; `admin` | `packages_delete` | waits | gone, back to `/packages`; `conflict` (not a draft) |
| Reorder | `/packages`, move up / down; `admin` | `packages_reorder` | optimistic: moves at once, goes back on refusal | order saved (the landing and the dashboard's plan page use it); `conflict` (the list of packages changed: reload) |
| Edit the VAT note | `/packages`, VAT note dialog (both languages); `admin` | `vatNote_update` | waits; dialog cannot close | saved, landing refreshed |
| Edit the landing text | `/packages/landing-text`, one section at a time (Heading; Period switch; Billing periods; Saving; What a package includes; People, workspaces and AI credits; Storage), Save or Cancel; `admin` | `pricingText_update` | waits | saved, live, landing refreshed; `validation_failed` (an empty field) |

## Rules and edge cases

- **The database keeps the rules too,** not only the API: an amount above 0 and at most 1,000,000.00; every price in EGP; rollover on only with a cap, off only without one; a package never its own replacement; a package's current version exists (checked at commit); one row of landing text.

- **Editors** cannot open Packages (sent to `/cms`); the API refuses them on every package and pricing text write (`forbidden`).
- **A package key never changes**, so subscriptions keep pointing at it. A renamed package is a new name on the same key.
- **Versions are history, not undo.** To go back, staff save the old values again, which makes a new version.
- **The landing never shows half a section:** with no text it shows no pricing section; with no active packages, the section shows no cards.
- **Concurrent edits** of one package are caught by the revision check: the second save is refused and asks to reload. The landing text has no such check: the last save wins, and the audit record shows both.
- **Arabic:** package names, descriptions, cards, the landing text and VAT notes are entered in both languages; the landing shows the reader's. The admin is English only.

## Admin controls

- **No feature flag:** packages are staff-only, and nothing reaches customers until a package is published. Whether a plan can be bought is read from the `customer_subscriptions` flag and the payments provider (The landing).
- **Monitoring:** `/packages` shows each package's status, kind, lowest price and current version. A count of subscribers per package is not built yet: the list and `packages_list` carry none.

## Audit and log events

- **Audit (staff):** `package.created`, `package.updated` (version, changed fields), `package.prices_changed` (version, the prices before and after, the changed periods only), `package.card_updated` (the fields changed, such as `card.highlighted`), `package.published`, `package.archived` (replacement), `package.restored`, `package.deleted`, `package.reordered` (the keys in order), `vat_note.updated`, `pricing_text.updated` (the fields changed, such as `badge.en`).
- **Log:** `packages.created`, `packages.saved` (draft), `packages.version_created` (active), `packages.card_saved`, `packages.status_changed`, `packages.deleted`, `packages.reordered`, `packages.vat_note_saved`, `packages.pricing_text_saved`, `packages.landing_refresh_queued`. Ids and versions only.

## Decided

Agreed 2026-12-12:

1. Prices have one source, the packages module. Everything the landing's pricing shows is edited under Packages, not in the CMS: each package's card on its page, the section's words on Landing text (decided 2026-12-12, replacing the CMS pricing entry).
2. Prices are typed by staff as the final amount per period; VAT is a note, never calculated.
3. One price list in EGP; the two regions (Egypt EGP, global USD) went with plan 14 (2026-12-20).
4. Editing an active package makes a new version, live at once for new subscribers.
5. The landing shows EGP to everyone (2026-12-20), with a switch to each billing period, the shortest first.
6. Every package shows the discount of each longer period against its 1-month price, as a percentage and an amount, computed for display, never stored.
7. A package says what it includes (marketing, websites): a Website package does not go live on social (connecting accounts and posting need a package with marketing; 2026-12-20, plan 12). The AI team works on every package and with none (2026-12-21).
8. A card lists every option its package has, written from the package's own facts (`packageFacts`); the card's own lines are extra (2026-12-24).

## Open questions

None.

## Links

- Plan: `plans/05-packages-and-subscriptions.md` (local)
- Part C, which charges these prices: [subscriptions-and-payments.md](subscriptions-and-payments.md)
- The CMS and landing refresh: [landing-cms.md](../landing-cms.md); content shapes in `packages/content/`
- Swagger operations: `packages_*`, `vatNote_*`, `pricingText_*`
- Code: `apps/api/src/modules/core/packages/` (rules, jobs), `apps/api/src/modules/admin/packages/` (routes), `apps/api/src/modules/public/packages/`, `apps/admin/src/modules/packages/`, `apps/landing/components/pricing-*.tsx`, `packages/content/src/billing.ts`

## Code map

<!-- code-map
start: apps/api/src/modules/core/packages/domain/packages.ts
files:
  apps/api/prisma/schema/billing.prisma
  apps/api/src/modules/core/packages/**
  !apps/api/src/modules/core/packages/domain/add-on-prices*
  !apps/api/src/modules/core/packages/domain/free-account*
  apps/api/src/modules/admin/packages/**
  !apps/api/src/modules/admin/packages/features/add-on-prices/**
  !apps/api/src/modules/admin/packages/features/free-account/**
  apps/api/src/modules/public/packages/**
  apps/admin/src/modules/packages/**
  !apps/admin/src/modules/packages/features/add-on-prices/**
  !apps/admin/src/modules/packages/features/free-account/**
  apps/api/test/integration/packages-and-prices.int-spec.ts
uses:
  core/entitlements: the free account's numbers and the base storage, which the landing's free card shows; the add-on features
  core/content: a price change refreshes the landing, which shows the packages
  core/flags: whether new subscriptions are open, which the public list answers
  core/billing: what can be added to a package and what it comes to, by the renewing lines' own rules
  providers/payments: whether payments are running, which the public list answers
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/packages/domain/packages.ts`. Packages, their prices and landing cards, and the pricing section's text (docs/features/billing/packages-and-prices.md): everything the landing's pricing shows.

**`apps/admin/src/modules/packages/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the packages module. Other code imports only from here. |
| `routes.tsx` | The admin's packages pages: the list, one package, the pricing text, the free account and add-on prices (packages-and-prices.md). Admins only. |

**`apps/admin/src/modules/packages/features/`**

| File | What it is for |
| --- | --- |
| `create-package/create-package.dialog.tsx` | A new draft package: its key and name. UI only; see useCreatePackage. |
| `create-package/create-package.schema.ts` | Pure rules, the same as the API's: a key that never changes, and a name in both languages. |
| `create-package/use-create-package.ts` | Creating a draft: waits for the API, then opens it. No markup. |
| `package-detail/package-detail.page.tsx` | One package: its details, limits, landing card, prices and versions. Staff admins only (the route and the API check). |
| `package-detail/package-detail.schema.ts` | The package page's sections: details, limits with AI credits, and the landing card. Pure; the same rules as the API's. |
| `package-detail/use-package-detail.ts` | The package page: its data, and one section open at a time. No markup. |
| `package-list/package-list.page.tsx` | Every package in the order customers see them. Staff admins only (the route and the API check). |
| `package-list/use-package-list.ts` | The packages in order. Moving one is optimistic: it moves at once and goes back on refusal. |
| `package-status/package-status.dialogs.tsx` | The dialogs that publish, hide, delete and restore a package, and what a refusal says (packages-and-prices.md). UI only. |
| `package-status/use-package-status.ts` | Publish, archive, restore and delete. Each changes what customers can buy, so each waits for the API. |
| `pricing-text/pricing-text.page.tsx` | The landing pricing section's own words, around the packages' cards. Staff admins only (the route and the API check). |
| `pricing-text/pricing-text.schema.ts` | The landing pricing section's own text. Pure. |
| `pricing-text/use-pricing-text.ts` | The pricing section's text: one form, one section open at a time. Save sends the whole text; it is live at once, so it waits for the API. |
| `vat-note/use-vat-note.ts` | The VAT note: waits for the API (the landing and receipts show it). No markup. |
| `vat-note/vat-note.dialog.tsx` | The note on what prices include. UI only; see useVatNote. |
| `vat-note/vat-note.schema.ts` | The VAT note form's rules: the note in both languages, or none; never a rate (packages-and-prices.md). Pure. |

**`apps/admin/src/modules/packages/shared/`**

| File | What it is for |
| --- | --- |
| `edit-prices.dialog.tsx` | Every price of a package, one per period, typed as the final amount in EGP. The same dialog on the package's page. |
| `edit-prices.schema.ts` | The price list's rules: one text per period, typed as the final amount in EGP. Empty: that period is not sold. |
| `money.ts` | Prices as staff type them, in the currency's main unit with up to 2 decimals ("1,500" or "49.90"), and as the API stores them: integers in the smallest unit. Pure. |
| `package-labels.ts` | Words and badge tones for packages: statuses, periods, limits, and what publishing still needs. English only: the admin has no catalogs. |
| `packages-queries.ts` | The packages module's reads with their cache keys, and what is read again after a save. |
| `packages.service.ts` | API calls of the packages module. Hooks and queries call these, never `api` directly. |
| `price-table.tsx` | A package's prices, read-only: one per period (EGP), with each longer period's discount. |
| `section.tsx` | A section: a locked summary until Edit; one section is open at a time. |
| `test-data.ts` | A complete active package, version 2. Placeholder data. |
| `use-edit-prices.ts` | The price editor. Waits for the API: a price change reaches the landing. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `billing.prisma` | Billing (docs/features/billing/). Prices have one source: these tables. |

**`apps/api/src/modules/admin/packages/`**

| File | What it is for |
| --- | --- |
| `packages.module.ts` | Staff routes for packages, prices and the free account. |

**`apps/api/src/modules/admin/packages/features/`**

| File | What it is for |
| --- | --- |
| `manage-packages/manage-packages.controller.ts` | Packages, prices and landing cards (billing/packages-and-prices.md). Any staff member reads them; only staff admins change them. |
| `pricing-text/pricing-text.controller.ts` | The landing pricing section's own text: its title, switches, period names and saving line. |
| `vat-note/vat-note.controller.ts` | What prices include. A note shown with prices and on receipts; the system never calculates VAT. |

**`apps/api/src/modules/core/packages/`**

| File | What it is for |
| --- | --- |
| `packages.module.ts` | Packages, their prices, add-on prices and the free account's setting (docs/features/billing/packages-and-prices.md), read by the public list, by billing and by entitlements. |
| `retention.ts` | Packages, prices and the settings sold with them: configuration, with no personal data. |

**`apps/api/src/modules/core/packages/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `errors.ts` | The refusals of packages and prices, each with its `errorCode`. |  |
| `package-rules.ts` | The packages module's rules (billing/packages-and-prices.md). Pure: no database. |  |
| `package.dto.ts` | The package's landing card: the copy around its name and prices. |  |
| `packages.events.ts` | Log event names (backend-logging skill). Ids and versions only. |  |
| `packages.ts` | Packages, their prices and landing cards, and the pricing section's text (docs/features/billing/packages-and-prices.md): everything the landing's pricing shows. | `Package`, `PackagePrice`, `PackageVersion`, `PricingText`, `VatNote` |

**`apps/api/src/modules/public/packages/`**

| File | What it is for |
| --- | --- |
| `packages.module.ts` | The packages on sale, read by the landing (docs/features/billing/packages-and-prices.md). No sign-in. |

**`apps/api/src/modules/public/packages/features/`**

| File | What it is for |
| --- | --- |
| `list-packages/list-packages.controller.ts` | The packages on sale with their prices, for the landing and the dashboard (packages-and-prices.md). Public. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/billing` | what can be added to a package and what it comes to, by the renewing lines' own rules | `ADD_ON_SETTING_ID`, `BetterDealDto`, `DealContents`, `LINE_TERMS_SELECT`, `MAX_CREDIT_BLOCKS`, `MAX_FIRST_SLOTS`, `betterDeal`, `firstLineRefusal`, `lineTerms`, `lineTotal`, `lineUnavailable`, `packageUnavailable`, `renewalTotal`, `toBetterDealDto`, `withExtras` |
| `core/content` | a price change refreshes the landing, which shows the packages | `LandingRefreshes` |
| `core/entitlements` | the free account's numbers and the base storage, which the landing's free card shows; the add-on features | `DEFAULT_BASE_STORAGE_MB`, `FREE_ACCOUNT_SETTING_ID`, `FREE_USERS`, `NO_PLAN_WORKSPACES`, `STORAGE_SETTING_ID` |
| `core/flags` | whether new subscriptions are open, which the public list answers | `FeatureFlags` |
| `providers/payments` | whether payments are running, which the public list answers | `PAYMENT_ADAPTERS`, `PaymentAdapters` |

**Tests**

- `apps/admin/src/modules/packages/features/create-package/create-package.dialog.test.tsx`
- `apps/admin/src/modules/packages/features/package-detail/package-detail.page.test.tsx`
- `apps/admin/src/modules/packages/features/package-list/package-list.page.test.tsx`
- `apps/admin/src/modules/packages/features/pricing-text/pricing-text.page.test.tsx`
- `apps/admin/src/modules/packages/shared/edit-prices.dialog.test.tsx`
- `apps/admin/src/modules/packages/shared/money.test.ts`
- `apps/api/src/modules/core/packages/domain/package-rules.spec.ts`
- `apps/api/test/integration/packages-and-prices.int-spec.ts`
<!-- /code-map -->
