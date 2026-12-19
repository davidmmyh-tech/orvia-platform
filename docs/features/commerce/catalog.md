# A store's catalog

**Status:** the API is built 2026-12-19 (plan 10, stage 11a), behind the `sites` flag. The dashboard's pages (11c), specs and buyer fields (11b) and formatted sections (11b, 11d) are not built. No product is shown on a store yet (stage 13) and nothing can be bought (stage 14).

Depends on [a workspace's store](../sites/store.md), [files and storage](../files-and-storage.md) and [the workspace brief](../workspace-brief.md).

## What it is

What a store sells: products, the combinations of each that can be bought (variants), their prices, stock and pictures, and the categories they are in. Everyone in the workspace manages products; the owner and admins set the store's currency. The API says whether a product is ready and what is missing; the apps show it.

## Flow

```mermaid
stateDiagram-v2
  [*] --> draft: add a product (one variant, no price, no stock number)
  draft --> ready: nothing is missing
  ready --> draft: something is missing again
  ready --> published: publish
  published --> ready: unpublish
  draft --> archived: archive
  ready --> archived: archive
  published --> archived: archive (taken off the store)
  archived --> draft: restore
  archived --> ready: restore
```

`draft` and `ready` are not stored: a product is ready when nothing is missing, worked out each time it is read.

## Rules

**The model** (owner, 2026-12-19; settled before any table was written).

- **A product's price, stock and SKU live on its variants, never on the product.** A product with no options has exactly one variant with no option values, so they always have one home, and an order will always point at a variant.
- **Options are the merchant's own, per product:** any name, any values, up to 3 options. A variant is a row per combination, with its value for each option as rows of their own: never a column per option, never a text to read back.
- **Only the combinations the merchant keeps exist**, up to 100 per product. "XL, red" can be removed if it is not sold; every combination can be made at once when asked.
- **A variant is known by its id for good.** Renaming "Red" to "Crimson", translating it or reordering the values changes no variant, no stock and (later) no past order.
- **Changing options keeps what can be kept:**

| Change | What happens |
| --- | --- |
| A new option | every variant gets its first value; stock, price and SKU stay where they are |
| A value removed | its variants go with it; refused while one of them has stock (`in_stock`) |
| An option removed | refused when two variants would then be the same combination (`would_collide`) |
| A new name, label, language or order | nothing happens to any variant |
| All options removed | the one variant left is the product's one variant again |

- A product always has something to buy: its last variant cannot be removed, and a variant with stock cannot be.

**Money.**

- One currency per store (ISO 4217), chosen by the owner or an admin; the store's country only suggests one. **Fixed once any product has a price**: the numbers would mean something else.
- An amount is whole minor units of that currency (10000 is 100.00 where it has two digits). No tax is worked out: a price is typed as the total.
- Each variant has three amounts (owner, 2026-12-19): its **price**, an optional lower **sale price** it sells at now (the price is then shown crossed out), and an optional **cost** of making it.
- **The cost is the merchant's own.** It is never sent to the store's pages. With it the API answers what is kept from one unit (the price it sells at minus the cost); with no cost, or no price, it answers nothing: never a guess.
- A change of price, sale price or cost writes an audit event.

**Stock.**

- **Always counted.** A variant's stock is a number a person gave; until then it is "not counted", and the product is not ready.
- The number is a stored total. Every change is a movement (by how much, the total after, who, why) written in the same transaction, under the variant's lock, so two changes at once stay correct. The only reason today is "set by hand"; orders add reserving and returning (stage 14).
- A store's low-stock number marks variants at or under it. None set: nothing is low.

**States.**

- **Ready** needs: the store's currency, a title (in one of the store's languages, or in every one where the store says so), and a price and a stock number on every variant. `missing` names what is not there, in that order.
- **Publishing** needs a ready product. A product on the store keeps what it needs: its title cannot be emptied and a price cannot be cleared (`product_published`), and a combination added to it starts with none to sell, never an unknown number.
- **Archive, never delete, once orders name a product** (owner, 2026-12-19). Today nothing names one, so deleting removes it for good; archiving is offered beside it, and an archived product is changed only by restoring it.
- A copy of a product is a draft on its own address with the same texts, options, prices and pictures, no SKU and no stock number.

**Texts and languages.** A title, description, option name, value label, category name and a picture's words are each `{ en, ar }`. Sending one language leaves the other as it was. Whether a product needs both languages is the store's own setting (`textInAll`); by default one is enough, and a page in the other language shows the one it has.

**Pictures** are files of the workspace, in order: the first is the cover, up to 12. A variant's own picture is one of its product's. A file deleted since is left out when the product is read.

**Categories** are one flat list in the merchant's order (owner, 2026-12-19); a product can be in several, and deleting a category takes no product with it.

**Specs** are facts a store's products can state (material, weight): defined once per store, each a text, a number or a choice from a list, and valued per product. A spec never makes a variant and never touches stock; what a shopper chooses between is an option. A spec keeps its type for good. Only a choice can be marked as one shoppers narrow by; the narrowing itself is drawn with the store's product list (stage 13). A product's values are stored with the product by the spec's id; a spec or a choice deleted since deletes no product: it is simply no longer stated.

**Buyer fields** are up to 5 short questions a product asks the shopper when it is added to the cart (an engraving, a note), each required or not, with a longest answer. They are the product's own, in order. The answers belong to the order line (stage 14).

**Formatted sections** (owner, 2026-12-19: free formatting, several per product, structure only). A product has up to 10 sections, in the merchant's order, each with a title and a document per language. A document is a checked tree, never HTML: paragraphs, headings (two levels), bullet and numbered lists, tables, pictures, bold, italic and links. There is no colour, size or font of the merchant's own: the store's page draws the tree with the store's look. One reader decides what a document is (`readRichText` in `@orvia/templates`), used by the API before storing, by the editor and by the page:

- What is stored is what the reader built, key by key: an attribute it does not name is never kept, and a node or mark it does not know refuses the save.
- A link is `https`, `mailto`, `tel` or a path of the store. A picture is a ready picture of the workspace, by its id, never an address.
- Bounds: 20,000 letters, 600 nodes, 12 pictures, tables of 8 columns and 40 rows.
- A stored document is read again each time it is shown; one nobody can read shows as not written, never as an error.

**From the brief.** A product can be started from a product of the brief: its name and description are copied once into the store's default language. After that each is edited on its own; the brief's list stays the team's marketing notes.

**One store never reads another's.** Every query names the store of the workspace in the path; another store's product, variant or category id answers `not_found`.

## Routes

All under `/v1/workspaces/{workspaceId}/catalog`, cookie session. Reads and product changes: any member. The catalog's settings: owner and admins. A store with no address answers `store_not_set_up`; the flag off answers `sites_closed`; a locked workspace is read and not changed.

| Method and path | Operation | What |
| --- | --- | --- |
| `GET` / `PUT` (none) | `catalog_get`, `catalog_save` | currency, low-stock number, language rule |
| `GET` / `POST /products` | `catalog_listProducts`, `catalog_createProduct` | the list (state, category, low stock, words; 30 a page), a new draft |
| `GET` / `PATCH` / `DELETE /products/{id}` | `catalog_getProduct`, `catalog_updateProduct`, `catalog_deleteProduct` | one product; its texts, address, pictures, categories |
| `POST /products/{id}/publish`, `unpublish`, `archive`, `restore`, `duplicate` | `catalog_publishProduct` … | its states, and a copy |
| `PUT /products/{id}/options` | `catalog_saveOptions` | the whole set of options |
| `POST /products/{id}/variants`, `PATCH` / `DELETE …/variants/{variantId}` | `catalog_addVariant`, `catalog_updateVariant`, `catalog_removeVariant` | a combination; its price, cost, stock, SKU, picture |
| `PUT /products/{id}/specs`, `buyer-fields`, `sections` | `catalog_saveSpecValues`, `catalog_saveBuyerFields`, `catalog_saveSections` | each the whole list; answers the product |
| `GET` / `POST /specs`, `PATCH` / `DELETE /specs/{id}`, `PUT /specs/order` | `catalog_listSpecs` … | the store's specs |
| `GET` / `POST /categories`, `PATCH` / `DELETE /categories/{id}`, `PUT /categories/order` | `catalog_listCategories` … | categories |

Staff admins read counts across every store at `GET /v1/admin/catalog/numbers` (`catalog_numbers`): no product is read there.

## Data

`SpecDefinition`, `ProductBuyerField`, `ProductSection`, `Product.specs`, `Product`, `ProductOption`, `ProductOptionValue`, `ProductVariant`, `ProductVariantValue`, `StockMovement`, `Category`, `ProductCategory`, `ProductPicture`; on `Store`: `currency`, `lowStock`, `productTextInAll`. Rules `commerce.*` in the retention list: everything goes with its product or store; stock movements are kept two years.

## Later

- Not built yet in stage 11: the dashboard's pages (11c), the formatted sections' editor (11d), and the admin's page for the catalog's numbers.
- A buyer field is a short text today; a choice or a file as an answer is not built.
- Entries in [later-decisions.md](../../later-decisions.md): barcodes, changing many prices or stock numbers at once, an email at low stock, a most-per-order number, importing and exporting products.
- With orders (stage 14): a product or variant an order names is archived where it is deleted today, and each order line keeps its own copy of the price and the cost.
- Clearing a store's cached pages after a product changes comes with the product page (stage 13).

## Tests

- API unit: `catalog-rules.spec.ts` (texts, addresses, currencies, what is kept per unit, a product's state, and every case of changing options).
- Templates unit: `rich-text.test.ts` (what a document keeps, what it drops, what it refuses, links, bounds).
- API unit: `spec-rules.spec.ts` (a product's values by the spec's type, and what is read back after a spec changes).
- API integration: `catalog-details.int-spec.ts` (specs and their order; values per product; buyer fields; sections per language and what they refuse; another store's; staff numbers).
- API integration: `catalog.int-spec.ts` (settings and who changes them; a product from draft to ready; sale price and audit; stock movements; SKU per store; pictures and categories; from the brief; options added, renamed, removed and bounded; publishing and what a published product keeps; archive, delete, copy; the list's filters and pages; categories; one store never reaching another's; a locked workspace).

## Code map

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/products.ts
files:
  apps/api/src/modules/core/commerce/**
  apps/api/src/modules/customer/catalog/**
  apps/api/test/integration/catalog.int-spec.ts
uses:
  core/brief: a brief product's name and description, copied once into a new product
  core/files: which of a product's pictures are still ready pictures of the workspace
  core/sites: the `sites` flag that closes the area, and the list's cursor
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/products.ts`. A store's products (docs/features/commerce/catalog.md): making one, its texts, pictures and categories, and the states it moves through. Its options, variants, prices and stock are `ProductVariants`'.

**`apps/api/src/modules/core/commerce/`**

| File | What it is for |
| --- | --- |
| `commerce.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | How long the catalog's data is kept (docs/features/commerce/catalog.md, docs/features/data-retention.md). |

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `catalog-rules.ts` | The catalog's bounds and small rules (docs/features/commerce/catalog.md): texts in the store's languages, money, currencies and addresses. Pure: no database, no clock. |  |
| `catalog.dto.ts` | What the API takes and answers for a store's catalog (docs/features/commerce/catalog.md). |  |
| `catalogs.ts` | A store's catalog as a whole (docs/features/commerce/catalog.md): which store a workspace's catalog is, and the three settings every product reads: the one currency, the low-stock number and whether a product is written in every language of the store. | `Store` |
| `categories.ts` | A store's categories (docs/features/commerce/catalog.md): one flat list in the merchant's order (owner, 2026-12-19). A product can be in several; deleting one takes no product with it. | `Category` |
| `commerce.events.ts` | Log event names for the catalog (backend-logging skill). Ids only: never a title, a price or a SKU. |  |
| `errors.ts` | The catalog's refusals, each with its `errorCode` (docs/features/commerce/catalog.md). |  |
| `product-details.ts` | What a product says beyond its variants (docs/features/commerce/catalog.md): its values for the store's specs, what it asks the shopper, and its formatted sections. | `Product`, `ProductBuyerField`, `ProductSection` |
| `product-rules.ts` | What a product still needs before it can be published. Empty: it is ready. |  |
| `product-variants.ts` | A product's options and its variants (docs/features/commerce/catalog.md): the combinations that exist, each with its own price, cost, stock and SKU. | `Product`, `ProductOption`, `ProductOptionValue`, `ProductVariant`, `ProductVariantValue`, `StockMovement` |
| `product-view.ts` | `pictures`: the files that are still ready pictures of the workspace. One that is gone is left out, as if it was never there. |  |
| `products.ts` | A store's products (docs/features/commerce/catalog.md): making one, its texts, pictures and categories, and the states it moves through. Its options, variants, prices and stock are `ProductVariants`'. | `Product`, `ProductBuyerField`, `ProductCategory`, `ProductOption`, `ProductPicture`, `ProductSection`, `ProductVariant` |
| `spec-rules.ts` | A spec's choices as stored, whatever the column holds. |  |
| `specs.ts` | A store's specs (docs/features/commerce/catalog.md): the facts its products can state (material, weight), defined once and valued per product. | `SpecDefinition` |

**`apps/api/src/modules/customer/catalog/`**

| File | What it is for |
| --- | --- |
| `catalog.module.ts` | Dashboard routes for a store's catalog (docs/features/commerce/catalog.md). |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `catalog/catalog.controller.ts` | A store's catalog as a whole (docs/features/commerce/catalog.md): its currency, its low-stock number and its language rule for products. Anyone in the workspace reads them; the owner and admins change them. |
| `categories/categories.controller.ts` | A store's categories in the dashboard (docs/features/commerce/catalog.md): one flat list, in the merchant's order. |
| `details/details.controller.ts` | What a product says beyond its variants, in the dashboard (docs/features/commerce/catalog.md): its values for the store's specs, what it asks the shopper, and its formatted sections. |
| `products/products.controller.ts` | A store's products in the dashboard (docs/features/commerce/catalog.md). Everyone in the workspace manages them. |
| `specs/specs.controller.ts` | A store's specs in the dashboard (docs/features/commerce/catalog.md): the facts its products can state, defined once per store. They never make a variant and never touch stock. |
| `variants/variants.controller.ts` | A product's options and variants in the dashboard (docs/features/commerce/catalog.md): the combinations that exist, and each one's price, cost, stock and SKU. |

**`apps/api/src/modules/customer/catalog/shared/`**

| File | What it is for |
| --- | --- |
| `refusals.ts` | The refusals every catalog route shares, for its documentation (docs/features/commerce/catalog.md). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | a brief product's name and description, copied once into a new product | `Briefs` |
| `core/files` | which of a product's pictures are still ready pictures of the workspace | `Files` |
| `core/sites` | the `sites` flag that closes the area, and the list's cursor | `Stores`, `decodeCursor`, `encodeCursor` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/catalog-rules.spec.ts`
- `apps/api/src/modules/core/commerce/domain/spec-rules.spec.ts`
- `apps/api/test/integration/catalog.int-spec.ts`
<!-- /code-map -->
