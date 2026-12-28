# A store's catalog

**Status:** built 2026-12-19 (plan 10, stage 11), behind the `sites` flag: the API (11a), specs, buyer fields and formatted sections (11b, 11d) and the dashboard's pages (11c). Products are shown on a store ([storefront-catalog.md](storefront-catalog.md)) and bought ([checkout.md](checkout.md)). Not built yet: archiving, in place of deleting, a product or a variant that an order names (see States).

Depends on [a workspace's store](../sites/store.md), [files and storage](../files-and-storage.md) and [the workspace brief](../workspace-brief.md).

## What it is

What a store sells: products, the combinations of each that can be bought (variants), their prices, stock and pictures, and the categories they are in. Everyone in the workspace manages products, categories and specs; the owner and admins set the store's stock rule and its language rule. The currency is EGP in every store and is not set. The API says whether a product is ready and what is missing; the apps show it.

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
- **A variant is known by its id for good.** Renaming "Red" to "Crimson", translating it or reordering the values changes no variant, no stock and no past order (an order line keeps its own copy of the title, options, price and cost).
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

- Every store sells in EGP, in Egypt (decided 2026-12-20, plans/14): neither is asked nor stored. The API's `STORE_CURRENCY`, `STORE_COUNTRY` and `STORE_MINOR_UNITS` (`commerce/domain/catalog-rules.ts`, from `@orvistra/content`) are the one answer, and every answer that carries money says the currency.
- An amount is whole minor units of that currency (10000 is 100.00 where it has two digits). No tax is worked out: a price is typed as the total.
- Each variant has three amounts (owner, 2026-12-19): its **price**, an optional lower **sale price** it sells at now (the price is then shown crossed out), and an optional **cost** of making it.
- **The cost is the merchant's own.** It is never sent to the store's pages. With it the API answers what is kept from one unit (the price it sells at minus the cost); with no cost, or no price, it answers nothing: never a guess.
- A change of price, sale price or cost writes an audit event.

**Stock.**

- **Always counted.** A variant's stock is a number a person gave; until then it is "not counted", and the product is not ready.
- The number is a stored total. Every change is a movement (by how much, the total after, who, why) written in the same transaction, under the variant's lock, so two changes at once stay correct. Its reason is `set` (typed by a person), `order_reserved` (taken by an approved order, an edit that raised it, or an online order held while it is paid) or `order_released` (given back): the last two are written by orders ([orders.md](orders.md)).
- A store's low-stock number marks variants at or under it. None set: nothing is low.

**States.**

- **Ready** needs: a title (in one of the store's languages, or in every one where the store says so), and a price and a stock number on every variant. `missing` names what is not there, in that order.
- **Publishing** needs a ready product. A product on the store keeps what it needs: its title cannot be emptied and a price cannot be cleared (`product_published`), and a combination added to it starts with none to sell, never an unknown number.
- **Archive, never delete, once orders name a product** (owner, 2026-12-19). A product no order names is deleted for good; archiving is offered beside it, and an archived product is changed only by restoring it. **Not built yet:** for a product or a variant that an order line names, the API does not archive in place of deleting. The database refuses the delete (`OrderLine.variant` is `onDelete: Restrict`), and `catalog_deleteProduct`, `catalog_removeVariant` and a `catalog_saveOptions` that removes such a variant fail with no `errorCode` of their own; no variant is ever archived (`ProductVariant.archivedAt` is read everywhere and set nowhere). The person can archive such a product by hand.
- **Deleting is one step from the list** (decided 2026-12-23, the owner): each row of the products list ends with a delete button, which asks first in the same words as the product's own page (`delete-product.dialog.tsx`, `catalog_deleteProduct`). A refusal is said in the dialog and the product stays.
- **The product page's layout** (decided 2026-12-23, the owner found it messy): the header holds the name, the state, one line on where the product stands (what it still needs as short labels) and one button for the step forward (Publish, Take off the store, Restore); making a copy, archiving and deleting are in a **More actions** menu. Below, two columns on a wide screen: what a shopper sees and buys in the order they meet it (details, pictures, options, price and stock, formatted sections, questions), and beside it how the product is filed and what the team can do (the Store manager, categories, specs). A card's reason for a refused change takes no room until there is one.
- A copy of a product is a draft on its own address with the same texts, options, prices and pictures, no SKU and no stock number.
- **Shown first.** A product may be marked `featured` (a box in its details): featured products come first in the store's default order ([storefront-catalog.md](storefront-catalog.md)).

**Texts and languages.** A title, description, option name, value label, category name and a picture's words are each `{ en, ar }`. Sending one language leaves the other as it was. Whether a product needs both languages is the store's own setting (`textInAll`); by default one is enough, and a page in the other language shows the one it has.

**Pictures** are files of the workspace, in order: the first is the cover, up to 12. A variant's own picture is one of its product's. A file deleted since is left out when the product is read.

**Categories** are one flat list in the merchant's order (owner, 2026-12-19); a product can be in several, and deleting a category takes no product with it.

**Specs** are facts a store's products can state (material, weight): defined once per store, each a text, a number or a choice from a list, and valued per product. A spec never makes a variant and never touches stock; what a shopper chooses between is an option. A spec keeps its type for good. Only a choice can be marked as one shoppers narrow by; the narrowing itself is drawn with the store's product list ([storefront-catalog.md](storefront-catalog.md)). A product's values are stored with the product by the spec's id; a spec or a choice deleted since deletes no product: it is simply no longer stated.

**Buyer fields** are up to 5 short questions a product asks the shopper when it is added to the cart (an engraving, a note), each required or not, with a longest answer. They are the product's own, in order. The answers are kept on the cart line and copied to the order line ([checkout.md](checkout.md)).

**Formatted sections** (owner, 2026-12-19: free formatting, several per product, structure only). A product has up to 10 sections, in the merchant's order, each with a title and a document per language. A document is a checked tree, never HTML: paragraphs, headings (two levels), bullet and numbered lists, tables, pictures, bold, italic and links. There is no colour, size or font of the merchant's own: the store's page draws the tree with the store's look. One reader decides what a document is (`readRichText` in `@orvistra/templates`), used by the API before storing, by the editor and by the page:

- What is stored is what the reader built, key by key: an attribute it does not name is never kept, and a node or mark it does not know refuses the save.
- A link is `https`, `mailto`, `tel` or a path of the store. A picture is a ready picture of the workspace, by its id, never an address.
- Bounds: 20,000 letters, 600 nodes, 12 pictures, tables of 8 columns and 40 rows.
- A stored document is read again each time it is shown; one nobody can read shows as not written, never as an error.
- The dashboard's editor is Tiptap (owner, 2026-12-19), set up to offer exactly what the format takes and nothing else; its document already has the format's shape, so there is no converter. One editor per language, right to left for Arabic. A picture is put in from the workspace's files; one pasted from elsewhere has no file and is not taken. The empty line the editor keeps at the end is not sent.

**From the brief.** A product can be started from a product of the brief: its name and description are copied once into the store's default language. After that each is edited on its own; the brief's list stays the team's marketing notes.

**One store never reads another's.** Every query names the store of the workspace in the path; another store's product, variant or category id answers `not_found`.

## Routes

All under `/v1/workspaces/{workspaceId}/catalog`, cookie session. Reads, and changes to products, categories and specs: any member. The catalog's settings (`catalog_save`): owner and admins. A store with no address answers `store_not_set_up`; the flag off answers `sites_closed`; a locked workspace is read and not changed.

| Method and path | Operation | What |
| --- | --- | --- |
| `GET` / `PUT` (none) | `catalog_get`, `catalog_save` | the currency (always EGP, read only), and the low-stock number and language rule that are saved |
| `GET` / `POST /products` | `catalog_listProducts`, `catalog_createProduct` | the list (state, category, low stock, words; 30 a page), a new draft |
| `GET /products/export` | `catalog_exportProducts` | every product as a CSV file (Exporting products) |
| `POST /import/check` | `catalog_checkImport` | what importing a file's rows would do, writing nothing (Importing products) |
| `POST /import` | `catalog_importProducts` | adds one batch of them |
| `GET` / `PATCH` / `DELETE /products/{id}` | `catalog_getProduct`, `catalog_updateProduct`, `catalog_deleteProduct` | one product; its texts, address, pictures, categories |
| `POST /products/{id}/publish`, `unpublish`, `archive`, `restore`, `duplicate` | `catalog_publishProduct` … | its states, and a copy |
| `PUT /products/{id}/options` | `catalog_saveOptions` | the whole set of options |
| `POST /products/{id}/variants`, `PATCH` / `DELETE …/variants/{variantId}` | `catalog_addVariant`, `catalog_updateVariant`, `catalog_removeVariant` | a combination; its price, cost, stock, SKU, picture |
| `PUT /products/{id}/specs`, `buyer-fields`, `sections` | `catalog_saveSpecValues`, `catalog_saveBuyerFields`, `catalog_saveSections` | each the whole list; answers the product |
| `GET` / `POST /specs`, `PATCH` / `DELETE /specs/{id}`, `PUT /specs/order` | `catalog_listSpecs` … | the store's specs |
| `GET` / `POST /categories`, `PATCH` / `DELETE /categories/{id}`, `PUT /categories/order` | `catalog_listCategories` … | categories |

### Pages

In the dashboard. Each needs a signed-in person who can open the workspace:

| Page | Who can open it | What |
| --- | --- | --- |
| `/w/{workspaceId}/products` | anyone in the workspace | the list, narrowed by state, category, low stock or words; a new product starts from its name |
| `/w/{workspaceId}/products/import` | anyone in the workspace | products from the merchant's own file: the file, its columns, the check, the import as it goes |
| `/w/{workspaceId}/products/{productId}` | anyone in the workspace | one product: its state and what it still needs, then a card per part (details, pictures, options, price and stock, formatted sections, questions for the shopper; beside them the Store manager, categories, specs) |
| `/w/{workspaceId}/products/settings` | anyone in the workspace; the stock rule's Edit is the owner's and admins' (`canManage`), and a member is told so under it | the store's stock rule (the currency is shown, not chosen), its categories and its specs |

Otherwise:

- Signed out: `/sign-in`, which comes back to the page after.
- A workspace the person cannot open: home (`/`).
- An account still being set up: its onboarding.
- `sites` off: the page says the area is closed (`sites_closed`), in its place.
- A store with no address yet (`store_not_set_up`): the page says to choose one first, with the way to `/w/{workspaceId}/website`.
- A product that is not there, or another store's: "not found" with the way back to the list.
- A read that failed: what happened and Try again.
- A locked workspace opens every page; each change is refused (`workspace_locked`) and said where it was tried.

- A list inside a product (options, variants, questions) is rows opened one at a time; saving one sends the whole list, and the API's answer is what the page then shows.
- Pictures and categories are saved the moment they change. Nothing on these pages is optimistic: each waits for the API, since a change can be refused (stock, a taken SKU, a product on the store).
- Money is typed as an amount and sent in minor units, by the `minorUnits` the API gives for the store's currency; the page never works a currency's digits out itself.
- A refusal the person can act on has its own text, by the field and rule the API names (`shared/problems.ts`).
- The admin shows the catalog's numbers on its Stores page.

Staff admins read counts across every store at `GET /v1/admin/catalog/numbers` (`catalog_numbers`): no product is read there.

## Actions

Anyone in the workspace, except the stock rule (owner and admins). Nothing is optimistic: each waits for the API, the pressed button shows it is working, the card's other buttons are off meanwhile, and what the API answers is what is then shown.

A refusal is one line: in the open dialog, or as the last line of the card for a change made on the card itself. `validation_failed` names a field and a rule; those in `shared/problems.ts` have their own words (written below as `field.rule`), the rest the error's general text. Every change can also meet `workspace_locked`, `sites_closed` and `product_archived` (a product archived meanwhile in another tab).

**The products list** (`/w/{workspaceId}/products`)

| Action | Where | Endpoint | Result, and what can be refused |
| --- | --- | --- | --- |
| Narrow the list | the search (asked 300 ms after typing stops), state, category and low-stock inputs above the table; shown once the store has a product | `catalog_listProducts` | the rows of the last list stay until the next are in; none found offers "Clear filters"; a failure takes the table's place with Try again |
| Show more | "Show more" under the table, while there is another page | `catalog_listProducts` | 30 more rows |
| Import products | "Import products", always shown | `catalog_checkImport`, then `catalog_importProducts` per batch | a page of its own: a bar with how many are added, the product being added and the time left; Stop and Go on |
| Export the products | "Export products", shown once the store has a product | `catalog_exportProducts` | the button loads, then the browser saves `products-<day>.csv`; a failure under the page's heading with Try again |
| Add a product | "Add a product" (also on the empty list), a dialog: its title per language | `catalog_createProduct` | the new draft's own page opens; a missing or too long title under its input, anything else on the form's line |
| Delete a product | the bin at the end of a row, then a confirmation | `catalog_deleteProduct` | the row is gone once the list is read again; a refusal is said in the dialog and the product stays (one an order names fails with the general text: see States) |

**One product** (`/w/{workspaceId}/products/{productId}`). An archived product shows no Edit, Add or Remove: only Restore, a copy and Delete.

| Action | Where | Endpoint | Result, and what can be refused |
| --- | --- | --- | --- |
| Publish | the header's button; off while something is missing | `catalog_publishProduct` | the state is `published`; `product_not_ready` under the header |
| Take off the store | the header's button, on a published product | `catalog_unpublishProduct` | the state is `ready` |
| Restore | the header's button, on an archived product | `catalog_restoreProduct` | `draft` or `ready`, and the cards can be changed again |
| Make a copy | "More actions" | `catalog_duplicateProduct` | the copy's page opens |
| Archive | "More actions"; one press, no confirmation | `catalog_archiveProduct` | archived, and taken off the store |
| Delete | "More actions", then a confirmation | `catalog_deleteProduct` | back to the list; a refusal is said in the dialog |
| Edit the details | "Edit" on the details card: title and description per language, the address, shown first; one form in the card | `catalog_updateProduct` | the summary as saved; `validation_failed` under its field, `product_published` (a title a product on the store needs) |
| Add pictures | "Add pictures": the workspace's files, or an upload there; off at 12 | `catalog_updateProduct` | saved at once on "Add"; `pictures.not_a_picture` |
| Move or remove a picture | the arrows under a picture, the cross on it; one press | `catalog_updateProduct` | the new order, the first being the cover |
| Describe a picture | the captions button under it, a dialog: its words per language | `catalog_updateProduct` | saved; a refusal in the dialog |
| Add or edit an option | "Add an option" (off at 3) or "Edit" on a row, a dialog: its name and values, and whether to make every combination | `catalog_saveOptions` (the whole set) | the options and the variants the API kept; `options.in_stock`, `options.would_collide`, `options.too_many_variants`, `options.too_many`, `values.too_many`, `values.empty` |
| Remove an option | "Remove" on its row; one press | `catalog_saveOptions` | the same refusals, as the card's last line |
| Edit a variant | "Edit" on its row, a dialog: price, sale price, cost, stock, SKU, and its own picture where the product has options | `catalog_updateVariant` | the row as saved; `sku.taken`, `salePrice.under_price`, `pictureFileId.not_a_picture`, `product_published` (a price cleared on the store) |
| Add a combination | the selects under the table, one per option, then "Add this combination"; only with options | `catalog_addVariant` | a new row with no price and no stock number; `valueIds.exists`, `valueIds.too_many_variants` |
| Remove a variant | "Remove" on its row; one press; off on the last one | `catalog_removeVariant` | the row is gone; `variant.in_stock`, `variant.last` |
| Add or edit a section | "Add a section" (off at 10) or "Edit", a dialog: a title and an editor per language | `catalog_saveSections` (the whole list) | the row with its languages; an empty or too large document is said before sending; `document.too_long`, `document.too_many_nodes`, `document.too_many_pictures`, `document.bad_link`, `document.bad_table`, `content.not_a_picture` |
| Move or remove a section | the arrows and "Remove" on its row; one press | `catalog_saveSections` | the new order |
| Add, edit or remove a question | "Add a question" (off at 5), "Edit" (a dialog: label, longest answer, required) or "Remove" (one press) | `catalog_saveBuyerFields` (the whole list) | the rows as saved |
| Put it in a category, or take it out | a box per category on the categories card | `catalog_updateProduct` | saved at once; the boxes are off while it is sent |
| State its specs | "Edit" on the specs card: one input per spec, saved together | `catalog_saveSpecValues` | the summary as saved; a number that is not one, or a text too long, is said under its input before sending |

The Store manager's card on both pages is in [store-manager.md](store-manager.md).

**The catalog's settings** (`/w/{workspaceId}/products/settings`)

| Action | Where | Endpoint | Result, and what can be refused |
| --- | --- | --- | --- |
| Change the stock rule | "Edit" on the store card (owner and admins only): the low-stock number, and in a store with two languages whether a product needs both | `catalog_save` | the summary as saved; `validation_failed` under the number; `forbidden` for a member who reaches the call |
| Add or rename a category | "Add a category" or "Edit" on a row, a dialog: its name per language | `catalog_createCategory`, `catalog_updateCategory` | the list read again; `name.too_many` |
| Move or delete a category | the arrows and "Remove" on its row; one press, no confirmation | `catalog_orderCategories`, `catalog_deleteCategory` | the new order; a deleted category takes no product with it |
| Add or edit a spec | "Add a spec" or "Edit", a dialog: name, type (fixed once made), its choices, and whether shoppers narrow by it | `catalog_createSpec`, `catalog_updateSpec` | the list read again; `name.too_many` |
| Move or delete a spec | the arrows and "Remove" on its row; one press, no confirmation | `catalog_orderSpecs`, `catalog_deleteSpec` | the new order; products simply no longer state a deleted spec |

```mermaid
flowchart TD
  L["/w/id/products"] -->|Add a product| N[new product dialog]
  N -->|catalog_createProduct| P["/w/id/products/productId"]
  L -->|a row's name| P
  L -->|a row's bin| D[delete dialog]
  D -->|catalog_deleteProduct| L
  P -->|Publish, Take off the store, Restore, Archive| P
  P -->|Make a copy| C[the copy's page]
  P -->|Delete, confirmed| L
  P -->|Edit on a card, or a row's dialog| S[saved: the product as the API answers it]
  S --> P
  P -->|Manage categories, Manage specs| T["/w/id/products/settings"]
  L -->|Catalog settings| T
  T -->|back| L
```

## Importing products

Built 2026-12-27 (the owner: a dynamic import, with a default for a missing field and the person's own column names; shown as it goes). Anyone in the workspace brings products from an Excel (`.xlsx`) or CSV file, up to 5,000 rows.

```mermaid
sequenceDiagram
    participant P as person
    participant D as dashboard
    participant A as API (ProductImport)
    P->>D: a file
    D->>D: read it in the browser, match the columns it knows
    P->>D: change a match, give a default
    D->>A: import/check (the used cells of every row, the fields)
    A-->>D: what would be added, what is left out and why, the batches
    P->>D: Add the products
    loop each batch (25 products or 150 rows at most)
        D->>A: import (its rows, the same fields)
        A->>A: each product in its own transaction
        A-->>D: added, left out
        D->>P: the bar, the next product's name, the time left
    end
```

- **Any column names.** Each field has a column of the file, a default, or both: a default fills the empty cells, or every product where no column is chosen. The dashboard proposes a match for the names it knows (our own export, other shops' exports, common English and Arabic words; `import-fields.ts`) and the person changes any. The SKU, the address and the column that tells which rows are one product take no default.
- **The file is read in the browser** and is not uploaded: only the cells a field uses are sent. CSV in UTF-8, UTF-16 or the older Arabic encoding, with a comma, semicolon or tab; a workbook's sheets with rows can be chosen. The header is the first line with two cells or more.
- **Rows into products.** With a column chosen for it, rows with the same value are one product. Otherwise, when the file has an option column (size, colour), rows with the same name are; else each row is one. A row under them with no name continues the one above. A product's texts come from the first of its rows that has them. A description kept as HTML is brought as its words.
- **Nothing is guessed.** Arabic digits, thousands marks and "EGP" are read; an amount in another currency, with a third decimal, or that could be two numbers, is a problem. A product with a problem is left out whole and listed with its row, field and reason (`IMPORT_RULES`); the rest go in.
- **An import only adds.** A product already in the store is never changed. Each has an id made from the store and what it is known by (its code in the file, else its name and SKU), so a batch sent again, or the same file corrected and imported again, adds nothing twice. A product whose SKU another variant has is left out (`taken`).
- **What comes with it:** categories (several in a cell; a new one is made), the store's specs that exist, stock written as a movement. Products are drafts or ready; the person may ask for the ready ones to go on the store at once, each with its audit event.
- **As it goes.** Batches are sent one after the other from the page. A batch that does not get through is tried twice more, then the person is asked; Stop lets the one on its way finish. Closing the page stops it: the same file goes on from there.
- **Not brought in:** pictures. Fetching them from the addresses in a file would have our server open any address a person writes; they are added on each product.
- The two routes take a body of 6 MB (`configure-app.ts`), and the import 600 calls a minute. Logged as `product.imported` with counts only. The rules are `product-import-rules.ts`, the writing `product-import.ts`.

## Exporting products

Built 2026-12-27 (the owner: the user can export their products' data). Anyone in the workspace downloads the store's products as one CSV file, whatever the plan, and from a locked workspace too: it is a read.

- **A row per variant**, the product's own columns repeated on each. Columns have fixed English names: the ids, address, state, archived and featured; title and description in both languages; categories; up to 3 options with their value; SKU, currency, price, sale price, cost (decimal amounts) and stock; the pictures' file ids; the sections as plain words in both languages; what is asked from the buyer; the dates. Each of the store's specs adds a column, `spec: <name>`. What was never given is an empty cell.
- **Every product is in it**, the archived ones too (`archived`), whatever the list is narrowed to. Names of options, categories and specs are in the store's default language, or the one they have.
- It opens in Excel with Arabic readable (UTF-8 with its mark). A text that a spreadsheet would run as a formula gets a leading apostrophe.
- **The pictures themselves** are in the account's export, which holds the same CSV at `products/<workspaceId>.csv` beside `files/<workspaceId>/<file id>` ([deleting-accounts-and-users.md](../customer-accounts/deleting-accounts-and-users.md), Export).
- Written as it is read (100 products at a time), logged as `product.exported` with ids only. The columns are `product-export-rules.ts`, the reading `product-export.ts`.

## Data

`SpecDefinition`, `ProductBuyerField`, `ProductSection`, `Product.specs`, `Product`, `ProductOption`, `ProductOptionValue`, `ProductVariant`, `ProductVariantValue`, `StockMovement`, `Category`, `ProductCategory`, `ProductPicture`; on `Store`: `lowStock`, `productTextInAll` (no currency is stored). Rules `commerce.*` in the retention list: everything goes with its product or store; stock movements are kept two years.

## Later

- Starting a product from the brief has its API and no button yet.
- A buyer field is a short text today; a choice or a file as an answer is not built.
- Entries in [later-decisions.md](../../later-decisions.md): barcodes, changing many prices or stock numbers at once, an email at low stock, a most-per-order number. Changing products that exist from a file belongs with changing many at once: an import only adds.
- Archiving a product or a variant that an order names where it is deleted today (not built, see States). Each order line already keeps its own copy of the price and the cost.

## Tests

- API unit: `catalog-rules.spec.ts` (texts, addresses, currencies, what is kept per unit, a product's state, and every case of changing options).
- Dashboard: `catalog-rules.test.ts`, `problems.test.ts`, `product.schema.test.ts`, `settings.schema.test.ts` (money as typed, the forms' rules and what each sends); `products.page.test.tsx`, `product.page.test.tsx`, `settings.page.test.tsx` (loading, failed, no address yet, not found, empty, filled, refused, archived, and Arabic).
- Dashboard: `sections.test.tsx` (the sections' rules, the editor in the dialog, moving and removing, a refusal). End to end: `e2e/catalog.spec.ts` (currency, a category, a product priced and published with a section written in the editor; Arabic).
- Admin: `stores.page.test.tsx` (the catalog's numbers and their own failure).
- Templates unit: `rich-text.test.ts` (what a document keeps, what it drops, what it refuses, links, bounds).
- API unit: `spec-rules.spec.ts` (a product's values by the spec's type, and what is read back after a spec changes).
- API integration: `catalog-details.int-spec.ts` (specs and their order; values per product; buyer fields; sections per language and what they refuse; another store's; staff numbers).
- API integration: `catalog.int-spec.ts` (settings and who changes them; a product from draft to ready; sale price and audit; stock movements; SKU per store; pictures and categories; from the brief; options added, renamed, removed and bounded; publishing and what a published product keeps; archive, delete, copy; the list's filters and pages; categories; one store never reaching another's; a locked workspace).

## Code map

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/products.ts
files:
  !apps/api/src/modules/core/commerce/domain/draft-proposals.ts
  !apps/api/src/modules/core/commerce/domain/store-readers.ts
  apps/api/src/modules/core/commerce/**
  !apps/api/src/modules/core/commerce/domain/product-draft*
  !apps/api/src/modules/core/commerce/jobs/**
  !apps/api/src/modules/core/commerce/commerce.jobs.module.ts
  apps/api/src/modules/customer/catalog/**
  !apps/api/src/modules/customer/catalog/features/drafts/**
  !apps/api/src/modules/customer/catalog/shared/catalog-changed.interceptor.ts
  !apps/api/src/modules/core/commerce/domain/store-catalog*
  !apps/api/src/modules/core/commerce/domain/orders.ts
  !apps/api/src/modules/core/commerce/domain/carts.ts
  !apps/api/src/modules/core/commerce/domain/shipping.ts
  !apps/api/src/modules/core/commerce/domain/order-limits.ts
  !apps/api/src/modules/core/commerce/domain/secrets.ts
  !apps/api/src/modules/core/commerce/domain/checkout*
  !apps/api/src/modules/customer/catalog/features/shipping/**
  !apps/api/src/modules/core/commerce/domain/order-*
  !apps/api/src/modules/core/commerce/domain/merchant-orders.ts
  !apps/api/src/modules/core/commerce/domain/orders.dto.ts
  !apps/api/src/modules/core/commerce/domain/sales*
  !apps/api/src/modules/core/commerce/domain/store-visits.ts
  !apps/api/src/modules/core/commerce/domain/missed-search*
  !apps/api/src/modules/customer/catalog/features/orders/**
  !apps/api/src/modules/customer/catalog/features/sales/**
  !apps/api/src/modules/core/commerce/domain/tracked-link*
  !apps/api/src/modules/customer/catalog/features/links/**
  !apps/api/src/modules/core/commerce/domain/revenue*
  !apps/api/src/modules/customer/catalog/features/revenue/**
  !apps/api/src/modules/core/commerce/domain/discount*
  !apps/api/src/modules/core/commerce/domain/shopper-*
  !apps/api/src/modules/core/commerce/domain/online-payment*
  !apps/api/src/modules/core/commerce/domain/gateway-accounts.ts
  !apps/api/src/modules/customer/catalog/features/discounts/**
  !apps/api/src/modules/customer/catalog/features/payments/**
  apps/api/test/integration/catalog.int-spec.ts
  apps/api/test/integration/catalog-details.int-spec.ts
  apps/api/src/modules/admin/catalog/**
  !apps/api/src/modules/admin/catalog/features/shoppers/**
  apps/dashboard/src/modules/catalog/**
  !apps/dashboard/src/modules/catalog/features/home/**
  !apps/dashboard/src/modules/catalog/features/drafts/**
  !apps/dashboard/src/modules/catalog/features/shipping/**
  !apps/dashboard/src/modules/catalog/features/orders/**
  !apps/dashboard/src/modules/catalog/features/order/**
  !apps/dashboard/src/modules/catalog/features/shoppers/**
  !apps/dashboard/src/modules/catalog/features/sales/**
  !apps/dashboard/src/modules/catalog/features/revenue/**
  !apps/dashboard/src/modules/catalog/revenue-messages.ts
  !apps/dashboard/src/modules/catalog/shared/numbers.tsx
  !apps/dashboard/src/modules/catalog/shared/period-view*
  !apps/dashboard/src/modules/catalog/shared/use-period.ts
  !apps/dashboard/src/modules/catalog/features/discounts/**
  !apps/dashboard/src/modules/catalog/features/payments/**
  !apps/dashboard/src/modules/catalog/discounts-messages.ts
  !apps/dashboard/src/modules/catalog/shared/discounts.service.ts
  !apps/dashboard/src/modules/catalog/orders-messages.ts
  !apps/dashboard/src/modules/catalog/shared/order*
  !apps/dashboard/src/modules/catalog/shared/address-fields.tsx
  apps/dashboard/e2e/catalog.spec.ts
uses:
  core/ai: product drafts that wait for the person are told to the chat's "What's waiting for me"
  core/brief: a brief product's name and description, copied once into a new product
  core/files: which of a product's pictures are still ready pictures of the workspace
  core/sites: the `sites` flag that closes the area, and the list's cursor
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is
  core/team: the catalog tells the team what a picture or a video may carry of it: a product's name and price, a discount's offer
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/products.ts`. A store's products (docs/features/commerce/catalog.md): making one, its texts, pictures and categories, and the states it moves through. Its options, variants, prices and stock are `ProductVariants`'.

**`apps/api/src/modules/admin/catalog/`**

| File | What it is for |
| --- | --- |
| `catalog.module.ts` | Staff routes for the catalog (docs/features/commerce/catalog.md), and for a shopper's request about their data (shopper-accounts.md). |

**`apps/api/src/modules/admin/catalog/features/`**

| File | What it is for |
| --- | --- |
| `numbers/numbers.controller.ts` | The catalog across every store, for staff (docs/features/commerce/catalog.md). Counts only: no product is read here. |

**`apps/api/src/modules/core/commerce/`**

| File | What it is for |
| --- | --- |
| `commerce.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | How long the catalog's and checkout's data is kept (docs/features/commerce/catalog.md, commerce/checkout.md, docs/features/data-retention.md). |

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `catalog-on-facts.ts` | What the store's catalog gives to be written on a picture or a video (docs/features/ai-media.md, What goes on): a product's name and the price its page shows (the lowest variant's, with the price crossed out beside it where the store's own rule shows one: `listPrice`), and a discount worded from its own facts (`offerLine`). |  |
| `catalog-rules.ts` | A stored text as `{ en, ar }`, whatever the column holds: a missing or odd value is an empty text. |  |
| `catalog.dto.ts` | What the API takes and answers for a store's catalog (docs/features/commerce/catalog.md). |  |
| `catalogs.ts` | A store's catalog as a whole (docs/features/commerce/catalog.md): which store a workspace's catalog is, and the two settings every product reads: the low-stock number and whether a product is written in every language of the store. | `Store` |
| `categories.ts` | A store's categories (docs/features/commerce/catalog.md): one flat list in the merchant's order (owner, 2026-12-19). A product can be in several; deleting one takes no product with it. | `Category` |
| `commerce.events.ts` | Log event names for the catalog and checkout (backend-logging skill). Ids only: never a title, a price, a SKU, or a shopper's name, phone or email. |  |
| `drafts-waiting.ts` | The Store manager's drafts that wait for a person (docs/features/ai-and-chat.md, What's waiting for me): among those the products page lists, the ones that are not running. |  |
| `errors.ts` | The catalog's refusals, each with its `errorCode` (docs/features/commerce/catalog.md). |  |
| `first-product-photos.ts` | Tells the fill action which product a store's home page is about, and its photos (docs/features/sites/fill.md, "The film"): the first of the store's own list, in the order its pages show (featured, then newest), as a store that sells one product shows it (storefront-catalog.md). |  |
| `product-details.ts` | What a product says beyond its variants (docs/features/commerce/catalog.md): its values for the store's specs, what it asks the shopper, and its formatted sections. | `Product`, `ProductBuyerField`, `ProductSection` |
| `product-export-rules.ts` | A store's products as one CSV file (docs/features/commerce/catalog.md, Exporting products): a row per variant, the product's own columns repeated on each, so a spreadsheet can sort and filter it. |  |
| `product-export.ts` | A store's products as a CSV file (docs/features/commerce/catalog.md, Exporting products): every product, the archived ones too, with everything the merchant typed about it. |  |
| `product-import-rules.ts` | The words of a description kept as HTML in another shop. Only ever shown as text. |  |
| `product-import.dto.ts` | Checked in one pass: a class per cell would take longer than the import. |  |
| `product-import.ts` | Products from a merchant's own file (docs/features/commerce/catalog.md, Importing products). The browser reads the file and sends its rows; here they are checked, writing nothing, and then added a batch at a time. | `Product`, `ProductCategory`, `ProductOption`, `ProductVariant`, `ProductVariantValue`, `StockMovement` |
| `product-rules.ts` | What a product still needs before it can be published. Empty: it is ready. |  |
| `product-search-rules.ts` | Finding a product by the words a person used for it (docs/features/ai-and-chat.md, Reading): a question seldom has a product's whole name ("tote bag" for "Real leather tote"), so each word is looked for by itself and what has the most of them comes first. |  |
| `product-variants.ts` | A product's options and its variants (docs/features/commerce/catalog.md): the combinations that exist, each with its own price, cost, stock and SKU. | `Product`, `ProductOption`, `ProductOptionValue`, `ProductVariant`, `ProductVariantValue`, `StockMovement` |
| `product-view.ts` | `pictures`: the files that are still ready pictures of the workspace. One that is gone is left out, as if it was never there. |  |
| `products.ts` | A store's products (docs/features/commerce/catalog.md): making one, its texts, pictures and categories, and the states it moves through. Its options, variants, prices and stock are `ProductVariants`'. | `Product`, `ProductBuyerField`, `ProductCategory`, `ProductOption`, `ProductPicture`, `ProductSection`, `ProductVariant` |
| `spec-rules.ts` | A spec's choices as stored, whatever the column holds. |  |
| `specs.ts` | A store's specs (docs/features/commerce/catalog.md): the facts its products can state (material, weight), defined once and valued per product. | `SpecDefinition` |
| `store-suggestions.ts` | What the store gives the chat to suggest (docs/features/ai-and-chat.md, Suggestions): a discount about to end or start, and a new product, that no campaign names yet. |  |

**`apps/api/src/modules/customer/catalog/`**

| File | What it is for |
| --- | --- |
| `catalog.module.ts` | Dashboard routes for a store's catalog (docs/features/commerce/catalog.md), its shipping (commerce/checkout.md), its orders (commerce/orders.md) and its sales (commerce/sales.md). |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `catalog/catalog.controller.ts` | A store's catalog as a whole (docs/features/commerce/catalog.md): its currency, its low-stock number and its language rule for products. Anyone in the workspace reads them; the owner and admins change them. |
| `categories/categories.controller.ts` | A store's categories in the dashboard (docs/features/commerce/catalog.md): one flat list, in the merchant's order. |
| `details/details.controller.ts` | What a product says beyond its variants, in the dashboard (docs/features/commerce/catalog.md): its values for the store's specs, what it asks the shopper, and its formatted sections. |
| `import/import.controller.ts` | Products from a merchant's own file (docs/features/commerce/catalog.md, Importing products). Everyone in the workspace may, as with adding one by hand. |
| `products/products.controller.ts` | A store's products in the dashboard (docs/features/commerce/catalog.md). Everyone in the workspace manages them. |
| `specs/specs.controller.ts` | A store's specs in the dashboard (docs/features/commerce/catalog.md): the facts its products can state, defined once per store. They never make a variant and never touch stock. |
| `variants/variants.controller.ts` | A product's options and variants in the dashboard (docs/features/commerce/catalog.md): the combinations that exist, and each one's price, cost, stock and SKU. |

**`apps/api/src/modules/customer/catalog/shared/`**

| File | What it is for |
| --- | --- |
| `refusals.ts` | The refusals every catalog route shares, for its documentation (docs/features/commerce/catalog.md). |

**`apps/dashboard/src/modules/catalog/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the catalog module. Other code imports only from here. |
| `messages.ts` | Catalog module strings (`catalog.*`): a store's products. Arabic copy needs native review before launch. |
| `routes.tsx` | The dashboard's catalog pages, under `/w/$workspaceId/products` (commerce/catalog.md, Routes), the store's orders, shoppers and sales (commerce/orders.md, sales.md), and its discounts (commerce/discounts.md). |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `couriers/couriers.page.tsx` | Handing a store's orders to a courier from the dashboard (the owner's decision, 2026-12-24): not built yet, and no courier is chosen. |
| `import/check-step.tsx` | What importing would do, before anything is added: how many, what is new, and what is left out and why. UI only. |
| `import/import-fields.ts` | A field given another column. An option with no name yet takes its values' column's. |
| `import/import.page.tsx` | Products from a merchant's own file (commerce/catalog.md, Importing products): the file, which column is what, what would be added, then the import as it goes. Everyone in the workspace may. |
| `import/match-step.tsx` | Which column fills each field, with an example of what is in it, and what an empty cell takes. UI only. |
| `import/read-table.ts` | A person's file as a table (commerce/catalog.md, Importing products): its columns with an example of what is in them, and its rows with the line each has in the file. |
| `import/read-xlsx.ts` | Reads an Excel workbook's cells as text, sheet by sheet. Loaded only when one is chosen. |
| `import/run-step.tsx` | The import as it goes: how far it is, which products are being added, how long is left; then what came of it. UI only. |
| `import/use-field-label.ts` | A field's name as the person reads it: ours, an option's with its number, or their own spec's. |
| `import/use-import.ts` | An import from the file to the last product: reading it, matching its columns, the check, then the batches. No markup. |
| `marketplaces/marketplaces.page.tsx` | Selling the store's products on marketplaces too, and on an online store the merchant already has (plans/16-marketplaces.md): not built yet. The page says what is coming and that nothing can be connected today. |
| `notices/draft-notice-rules.ts` | What to tell a person about the Store manager's drafts as they move (commerce/store-manager.md, Notices): one it started on, one ready to look at, one that failed. |
| `notices/draft-toasts.tsx` | Tells the person, on any page of the workspace, when the Store manager's drafts move (commerce/store-manager.md, Notices): one started, one ready to look at, one that failed, each as a toast with the way to the products page, where drafts are answered; a "ready" one goes once its draft is answered, and leads to its card in the chat that asked for it (not told to a person looking at that chat). |
| `online-payment/online-payment.page.tsx` | Paying online on the store (the owner's decision, 2026-12-26), while staff have not opened it (`store_payments`): what is coming, and that shoppers pay in cash today. |
| `product/buyer-fields.card.tsx` | What a product asks the shopper when it is added to the cart (an engraving, a note): a row per question, one opened at a time; saving one sends the whole list. UI only; see useBuyerFields. |
| `product/categories.card.tsx` | The store's categories a product is in: ticked or cleared, saved at once. UI only; see useProductPatch. |
| `product/details.card.tsx` | A product's title, description, address and whether it is shown first: a locked summary until Edit, then one form. UI only; see useDetailsForm. |
| `product/options.card.tsx` | A product's options (colour, size): what a shopper chooses between. A row per option, one opened at a time; saving one sends the whole set, and the API keeps every variant and stock number it can. |
| `product/pictures.card.tsx` | A product's pictures, in order: the first is its cover. Chosen from the workspace's files or uploaded there; each change is saved at once. |
| `product/product.page.tsx` | One product (commerce/catalog.md): its state and what it still needs, then its parts, each a card of its own. The two parts that are forms (details, specs) are locked summaries, one open at a time. |
| `product/product.schema.ts` | The product page's forms: their rules, what each opens with and what each sends. |
| `product/section-editor.tsx` | The editor of one formatted section, in one language (commerce/catalog.md, Formatted sections). |
| `product/sections.card.tsx` | A product's formatted sections (what makes it special, its details): a row per section in the order its page shows them, one opened at a time in the editor; saving one sends the whole list. UI only; see useSections. |
| `product/specs.card.tsx` | What a product states for the store's specs (material, weight): a locked summary until Edit, then one input per spec, saved together. A spec left empty is simply not stated. |
| `product/use-product.ts` | The product page's data and its forms. Every change answers the whole product, which is shown at once. |
| `product/variants.card.tsx` | What is sold: a row per variant with its price, cost, what is kept per unit, and how many are left. A product with no options has one. |
| `products/delete-product.dialog.tsx` | Deleting a product from its row in the list, after a confirmation. A product the API will not delete (orders name it) says why here, and stays. |
| `products/new-product.dialog.tsx` | A new product: its title in the store's languages (one is enough), then its own page, where the rest is added. It starts as a draft. |
| `products/new-product.schema.ts` | The new product form's rules. Mirrors the API's `CreateProductDto`: a title of up to 120 characters (`TITLE_MAX`), in at least one language; the API checks again. |
| `products/products.page.tsx` | A store's products (commerce/catalog.md): each with its state, price and what is left to sell, narrowed by state, category, low stock or words. |
| `products/use-products.ts` | The product list's data: the store's settings, its categories, the list under the chosen filter. No markup. |
| `settings/settings.page.tsx` | The catalog's settings (commerce/catalog.md): the store's stock rule (the account's owner and admins), then its categories and its specs (anyone in the workspace). The links come from the route. |
| `settings/settings.schema.ts` | The catalog settings page's forms: the store's stock rule, a category, a spec. They mirror the API's bounds in `core/commerce/domain/catalog-rules.ts` (named beside each); the API checks again. |
| `settings/use-settings.ts` | The catalog settings page's data and forms. No markup. |

**`apps/dashboard/src/modules/catalog/shared/`**

| File | What it is for |
| --- | --- |
| `catalog-queries.ts` | The catalog module's reads with their cache keys. |
| `catalog-rules.ts` | Pure helpers the catalog's pages share: money as a person types and reads it, and a text that exists in two languages. No React, no API. |
| `catalog.service.ts` | API calls of the catalog module (commerce/catalog.md). Hooks and queries call these, never `api` directly. |
| `discounts-queries.ts` | The store's discounts, with their cache key. |
| `load-failed.tsx` | A catalog page that could not be read. A store with no address yet is not a failure: it says what to do first, with the way to the website page. |
| `parts.tsx` | One part of the product page: a titled card, with its action at the end of the title's row. UI only. |
| `problems.ts` | Which text says why the API refused a catalog change. A refusal names a field and a rule (commerce/catalog.md); the ones a person can act on have their own text, by the field's last name and the rule. |
| `product-state.tsx` | A product's state as a badge: archived first, since an archived product is shown nowhere whatever else it is. UI only. |
| `test-fixtures.ts` | Test data for the catalog's page tests: obvious placeholders, never real products or prices. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/ai` | product drafts that wait for the person are told to the chat's "What's waiting for me" | `NEW_PRODUCT_DAYS`, `SUGGEST_AHEAD_DAYS`, `Suggestion`, `Suggestions`, `WaitingItem`, `WaitingWork`, `isNamed` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | a brief product's name and description, copied once into a new product | `Briefs` |
| `core/files` | which of a product's pictures are still ready pictures of the workspace | `Files` |
| `core/sites` | the `sites` flag that closes the area, and the list's cursor | `StoreProductPhotos`, `Stores`, `decodeCursor`, `encodeCursor` |
| `core/team` | the catalog tells the team what a picture or a video may carry of it: a product's name and price, a discount's offer | `CatalogOnSource`, `OnDiscountFacts`, `OnProductFacts`, `PutOn` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/catalog-rules.spec.ts`
- `apps/api/src/modules/core/commerce/domain/product-export-rules.spec.ts`
- `apps/api/src/modules/core/commerce/domain/product-import-rules.spec.ts`
- `apps/api/src/modules/core/commerce/domain/product-search-rules.spec.ts`
- `apps/api/src/modules/core/commerce/domain/spec-rules.spec.ts`
- `apps/api/test/integration/catalog-details.int-spec.ts`
- `apps/api/test/integration/catalog.int-spec.ts`
- `apps/dashboard/e2e/catalog.spec.ts`
- `apps/dashboard/src/modules/catalog/features/couriers/couriers.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/import/import-fields.test.ts`
- `apps/dashboard/src/modules/catalog/features/import/import.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/import/read-table.test.ts`
- `apps/dashboard/src/modules/catalog/features/marketplaces/marketplaces.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/notices/draft-notice-rules.test.ts`
- `apps/dashboard/src/modules/catalog/features/notices/draft-toasts.test.tsx`
- `apps/dashboard/src/modules/catalog/features/online-payment/online-payment.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/product/product.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/product/product.schema.test.ts`
- `apps/dashboard/src/modules/catalog/features/product/sections.test.tsx`
- `apps/dashboard/src/modules/catalog/features/products/products.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/settings/settings.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/settings/settings.schema.test.ts`
- `apps/dashboard/src/modules/catalog/shared/catalog-rules.test.ts`
- `apps/dashboard/src/modules/catalog/shared/problems.test.ts`
<!-- /code-map -->
