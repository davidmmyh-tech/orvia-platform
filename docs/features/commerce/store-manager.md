# The Store manager

**Status:** built 2026-12-19 (plan 10, stage 12): the API and its worker job, the role in the team room, the asking and review screens on the products pages, and staff's numbers. The landing names the role in its team (`apps/landing/copy/`). Approving by itself was added with plan 15 ([team-roles.md](../team-roles.md)).
**Apps:** api (and its worker), dashboard, admin
**Flag:** `sites` (existing). Off: every call is refused (`sites_closed`). The AI switch and the daily cap stop a run like any other AI work ([ai-and-chat.md](../ai-and-chat.md)).

## What it is

A role of the team ([team-roles.md](../team-roles.md)) that turns what a person says about a product into a product ready for the store, so nobody fills a long form. The person writes a few words, adds photos if they have them, and gets a draft to review. Nothing in the catalog ([catalog.md](catalog.md)) changes until the draft is approved (by them, or by itself where they switched that on for the role), and approving never publishes.

## Flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API
    participant W as worker
    participant M as text model
    D->>A: catalog_askDrafts (up to 5 products)
    A-->>D: one draft per product, queued
    A->>W: one job per draft
    W->>M: the brief, the person's words, the store's categories and specs, the first 4 pictures
    M-->>W: one JSON object
    W->>W: read by rules that trust none of it
    D->>A: catalog_listDrafts (asked again while any runs)
    A-->>D: the draft, what is still missing, the credits it took
    D->>A: catalog_redoDraft (one part, with a note)
    D->>A: catalog_approveDraft
    A-->>D: the product, as a draft product
```

## Rules

Decided with the owner, 2026-12-19:

- **Up to 5 products per request.** Each is its own run and its own charge, so a wrong request costs at most five.
- **A proposed new category or spec is approved with the product.** The draft marks it as new; approving creates it, unless the person leaves it out (`withoutNewCategory`, `withoutNewSpecs`). There is no second queue.
- **It looks at the first 4 pictures** when the model in use reads pictures. Nothing is estimated beforehand; the real credits are on the draft after each run.
- **Its line** on the team page: "Turns what you tell it into a product ready for your store: its name, details, options and what is still missing." Pictures, a product's shots included, are the Designer's (decided 2026-12-24); a 3D model is the Product designer's; a campaign's posts are the Social manager's.
- **Its colour and shape are new** (a green, a price tag): the identity file has six roles' colours and this is the seventh. It is in `@orvistra/brand` and not drawn in the identity file yet.

How it works:

- **Asked directly**, never through a campaign's plan: a new product from words and pictures, or "Prepare" on one of the store's products. A new product needs words or a picture.
- **One draft at a time per product.** A second asking is refused (`product_draft_open`) while one runs or waits for its answer.
- **What it drafts:** the name and description in each language the store serves, a category (one of the store's, or a new one), specs (the store's, or up to 5 new ones that are a text or a number), options with their values, an address for a new product, and the pictures' order and descriptions.
- **A price or a stock number is the person's or nothing.** It is kept only when that very number is in what the person wrote, in Latin, Arabic or Persian digits; anything else is dropped, so a number worked out, rounded, converted or guessed never reaches the draft. A price takes no more decimals than the store's currency has (EGP: 2). What it does to a product that exists is under The price and the stock.
- **It never sets** shipping, a discount, a cost, a SKU or whether the product is on the store, whatever the answer says: the reader has no place for them.
- **The answer is trusted for nothing.** Every part is rebuilt within the catalog's own bounds; an id it names must be one it was given; a text too long for its place is left out, never cut. A new category or spec the store already has by name is that one.
- **What is missing** (`price`, `stock`, `picture`, `description`) is worked out by the API, counting what the product already has, and shown before the person decides.
- **Asking for one part again** (`texts`, `details`, `variants`, `pictures`) is its own run and charge, with a note. Only that part of the draft changes; a number in the note counts as one the person wrote. If the run fails the draft stays as it was.
- **Approving goes through the catalog's own services**, so every rule of the catalog holds and its audit trail is written. On a product that exists, the draft's texts, pictures, category and specs go over what it has; options are set only where it has none, its price and stock as below, and its address stays. If a step is refused the draft is open again, and what was applied stays on the product the draft now names.
- **Anyone in the workspace** asks, approves and discards, as with every product. Only publishing stays a separate act.
- **Approved by itself where the role is set to** (plan 15, [team-roles.md](../team-roles.md)): when a run ends with a draft and the workspace has automatic approval on for the Store manager (`AutoApprovals.approver`), the worker approves it at once through the same `ProductDrafts.approve`, in the name of who switched it on, and marks the row `approvedAutomatically`. The product is made as a draft product, never published. An approval that is refused leaves the draft open for a person. The draft then leaves `catalog_listDrafts` like any decided one; the dashboard is not told it was approved by itself (not built yet: no toast and no mark on the product).
- **The brief must be complete** to ask or to ask a part again (`brief_incomplete`): the role writes in the business's voice.
- **A run that failed** says why with a key (`credits_exhausted`, `plan_required`, `ai_unavailable`, `workspace_locked`, `nothing_usable`, `failed`). One nobody is working on after 10 minutes reads as failed. A failed one is put away by discarding it.
- **Never logged:** what the person wrote and what was drafted. Logs carry ids, the credits and whether a price or stock was found.
- **It fills every part the facts support** (decided 2026-12-23, the owner: a draft that left categories, specs and options empty was too thin). A category is always proposed (an existing one, or a new one: where a product belongs is its call, not a fact), a spec for every fact the person stated or a picture plainly shows (up to `DRAFT_NEW_SPECS` new ones), and options whenever their values were named, never from a count alone. A price and a stock number stay the person's own numbers only. A product's formatted sections and its questions for the shopper are not part of a draft: the person adds those on the product's page.

## The price and the stock

Plan 18, stage 1: "make it 300" for a product in the store was approved and not applied, since a number was only ever set where there was none. One pure function, `numbersPlan`, says what approving does, for the draft shown and for the approval alike:

| The product | Its price | How many are in stock |
| --- | --- | --- |
| one variant, or every variant with the same price | the new one takes its place (`set`) | one variant: takes its place (`set`) |
| variants with none yet | they get it (`fills`) | they get it (`fills`) |
| variants with numbers of their own | they stay (`kept`): changed on the product's page | they stay (`kept`) |

- **The draft shows the old and the new number**, and says when nothing of it is used. What does not change is not shown as "None".
- **A sale price that is not under the new price comes off**, and the draft says so.
- **A number that replaces another always waits for a person**, also where the role approves by itself: shoppers may see it at once.
- **Stock is the whole number there is.** "10 more came in" is not a stock number and is left out.
- **An answer that changes nothing is a failed run** (`nothing_usable`), never an empty draft.
- **Asked for again in the chat** (`changes` on the item, [ai-and-chat.md](../ai-and-chat.md), When a card is outdated): an undecided draft is made again in place, starting from what it says; one approved since is changed as the product it became. A run overtaken by a newer asking has its result dropped and its credits counted (`product_draft.superseded`). An item that names only the product means the draft this chat has waiting for it; the words it was asked with before go along.

## Routes

### API

Under `/v1/workspaces/{workspaceId}/catalog`:

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /drafts` | `catalog_listDrafts` | member |
| `GET /drafts/{draftId}` | `catalog_getDraft` | member |
| `POST /drafts` | `catalog_askDrafts` | member |
| `POST /drafts/{draftId}/redo` | `catalog_redoDraft` | member |
| `POST /drafts/{draftId}/approve` | `catalog_approveDraft` | member |
| `POST /drafts/{draftId}/discard` | `catalog_discardDraft` | member |
| `GET /v1/admin/catalog/drafts/numbers` | `catalog_draftNumbers` | staff, `admin` |

### Pages

| App | Path | What is there |
| --- | --- | --- |
| dashboard | `/w/{workspaceId}/team` | the Store manager in the room: its window leads to the products page and to a talk |
| dashboard | `/w/{workspaceId}/products` | the Store manager's card: "Add products with your team", and every draft being prepared, ready to review or failed |
| dashboard | `/w/{workspaceId}/products/{productId}` | the same card for that product alone: "Prepare this product" (not offered while it has a draft, never on an archived product) |
| admin | Stores | the Store manager's numbers: drafts made and runs that made none in 30 days, running now, waiting for an answer |
| admin | AI, team tasks | credits by role, with a column for work on products |

## States

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> working
    working --> done: a draft to decide on (open)
    working --> failed
    done --> queued: one part asked again
    failed --> queued: one part asked again, when a draft exists
    done --> applied: approved
    done --> discarded
    failed --> discarded
```

## Data

- `product_drafts`: the asking (words, pictures, the product if it exists), the run's state, the draft as it stands, the decision and the credits of all its runs. The draft is cleared once decided.
- Kept 90 days, and deleted with its store or its product ([data-retention.md](../data-retention.md)).
- Counters: `product_drafts_made`, `product_drafts_failed`.

## Notices

Decided 2026-12-24, with the team's ([plan-and-tasks.md](../plan-and-tasks.md), Notices). On any page of the workspace a toast says when the Store manager started on a product, when a draft is ready ("A product is ready for your review") and when one failed, with **View**, **Review** or **See why** leading to the products page, where drafts are answered; a draft asked for in a chat leads to its card there, and is not told to a person looking at that chat ([ai-and-chat.md](../ai-and-chat.md), Reviewing in the chat). Several at once are one toast with their count. A "ready" toast goes once its draft is answered or a part of it is asked again. Not told: what was already there, and a part the person asked again. The dashboard reads the drafts (`catalog_listDrafts`) every 3 seconds while one is being made and every 30 otherwise, and compares two readings (`draft-notice-rules.ts`). Behind `sites` and `agents`.

## Actions

All on the Store manager's card of the products pages; anyone in the workspace. Nothing is optimistic: each waits for the API, and the list is read again every few seconds while a draft is being prepared.

| Action | Where | Endpoint | Result, and what can be refused |
| --- | --- | --- | --- |
| Ask for products | "Add products with your team": up to 5 entries, each a row edited one at a time (words, pictures from the files) | `catalog_askDrafts` | a draft per entry, shown as being prepared; `validation_failed` (neither words nor a picture, not a picture), `product_archived`, `brief_incomplete` (the role writes from the brief, so asking is refused until it is complete: said at once, never as a failed run) |
| Prepare one product | "Prepare this product" on its page: one entry | `catalog_askDrafts` | the same; `product_draft_open` when it has a draft already |
| Review | "Review" on a ready draft | none (the list holds the draft) | price and stock first, what would still be missing, then each part |
| Ask for a part again | "Ask again" beside a part, with an optional note | `catalog_redoDraft` | the dialog waits while it is made; a failure leaves the draft as it was and says why |
| Leave out what is new | a box beside a proposed new category or spec | sent with the approval | the product is approved without it |
| Approve | "Approve and add the product" / "Approve these changes" | `catalog_approveDraft` | a new product opens on its own page as a draft; never published. A toast says what happened next (2026-12-25): "Added to your products", not published yet, or "Saved to the product" |
| Discard, or put a failed one away | "Discard" in the review, "Put away" on a failed row | `catalog_discardDraft` | the draft leaves the list; the catalog is untouched |

## Later

- What a product tells a search engine (its own title and description) is not built ([storefront-catalog.md](storefront-catalog.md), Later); the Store manager drafts them once those fields exist.
- A product's formatted sections are not drafted: they are the merchant's own.

## Tests

- `product-draft-rules.spec.ts`: numbers in any digits, a price or stock only as written, the answer read within bounds, one part changed, what is missing, the request.
- `drafts.schema.test.ts` and `drafts.card.test.tsx` (dashboard): the entry rules, loading, failed and empty, each draft's state, asking one entry at a time, a refusal that keeps what was written, the review with what is left out, a part asked again, Arabic. The admin's numbers are tested with its stores page.
- `store-manager.spec.ts` (dashboard e2e): refused without a brief, then asked, reviewed with the written price and stock, approved as a draft product; the card in Arabic.
- `product-drafts.int-spec.ts`: a new product with exact numbers approved and never published, no price given, a part asked again, an existing product prepared, five at once and the refusals, another workspace, failures, the flag and staff's numbers.

## Code map

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/product-drafts.ts
files:
  apps/api/src/modules/core/commerce/domain/product-drafts.ts
  apps/api/src/modules/core/commerce/domain/product-draft-rules.ts
  apps/api/src/modules/core/commerce/domain/product-draft-rules.spec.ts
  apps/api/src/modules/core/commerce/domain/product-draft.dto.ts
  apps/api/src/modules/core/commerce/jobs/draft-product.processor.ts
  apps/api/src/modules/core/commerce/commerce.jobs.module.ts
  apps/api/src/modules/customer/catalog/features/drafts/**
  apps/api/test/integration/product-drafts.int-spec.ts
  apps/dashboard/src/modules/catalog/features/drafts/**
  apps/dashboard/e2e/store-manager.spec.ts
uses:
  core/ai: the text call, its credits and its refusals
  core/team: the role as the model is told it
  core/brief: the brief as the team reads it
  core/files: which pictures are the workspace's, and their bytes for the model
  core/sites: the `sites` flag that closes the area
  core/accounts: who is a member of the workspace
  core/auth: who the acting person is
  providers/ai: the shape of a turn sent to the text model
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/product-drafts.ts`. The Store manager's work (docs/features/commerce/store-manager.md): a person says what a product is, with pictures if they have them, and the role drafts it for the store.

**`apps/api/src/modules/core/commerce/`**

| File | What it is for |
| --- | --- |
| `commerce.jobs.module.ts` | The commerce job processors: the Store manager's drafts, the stores' visits, the discounts' sweep and online payments' rounds. Only the worker imports this. |

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `product-draft-rules.ts` | The rules of the Store manager's work (docs/features/commerce/store-manager.md): what it is asked, how its answer is read, and what a draft still lacks. Pure: no database, no clock. |  |
| `product-draft.dto.ts` | The Store manager's drafts (docs/features/commerce/store-manager.md). |  |
| `product-drafts.ts` | The Store manager's work (docs/features/commerce/store-manager.md): a person says what a product is, with pictures if they have them, and the role drafts it for the store. | `ProductDraft` |

**`apps/api/src/modules/core/commerce/jobs/`**

| File | What it is for |
| --- | --- |
| `draft-product.processor.ts` | Runs the Store manager's work (docs/features/commerce/store-manager.md): one job, one product's draft. Never retried: a run records its own failure, and the person asks again. |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `drafts/drafts.controller.ts` | The Store manager in the dashboard (docs/features/commerce/store-manager.md): anyone in the workspace says what a product is and gets a draft to review; nothing in the catalog changes until they approve it, and approving never publishes. |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `drafts/ask.dialog.tsx` | Asking the Store manager (commerce/store-manager.md): for new products, up to five entries, each a summary row edited one at a time; for a product that exists, one entry. Each entry is the person's words and pictures. |
| `drafts/draft-numbers.tsx` | A draft's price and stock as rows of a summary (commerce/store-manager.md, The price and the stock), the same on the chat's card and in the review dialog. For a new product, the number, or that none was written. |
| `drafts/draft-review-card.tsx` | A product the Store manager drafted, as a card in the chat (ai-and-chat.md, Reviewing in the chat; commerce/store-manager.md): its name, price, stock and pictures (for a product that exists, what each number becomes), what approving does and what it would still lack, and the same answers as on the products page. |
| `drafts/drafts.card.tsx` | The Store manager on the products pages (commerce/store-manager.md): the way to ask, and what it is working on or has ready for the person's answer. With a product, only that product's draft. |
| `drafts/drafts.schema.ts` | The rules of asking the Store manager (commerce/store-manager.md). The bounds mirror the API's `DRAFTS_PER_REQUEST`, `DRAFT_WORDS_MAX`, `DRAFT_NOTE_MAX`, `MAX_PICTURES` and `DRAFT_PICTURES_READ`; the API checks again. |
| `drafts/review.dialog.tsx` | A draft the Store manager made, for the person's answer (commerce/store-manager.md): the price and stock first, then what would still be missing, then each part, which can be asked for again with a note. |
| `drafts/use-drafts.ts` | The Store manager's drafts: what is read and what can be done with one. No markup. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/ai` | the text call, its credits and its refusals | `AiRunner`, `AutoApprovals`, `Proposals`, `madeBy` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | the brief as the team reads it | `Briefs`, `briefIncomplete`, `firstJsonObject` |
| `core/files` | which pictures are the workspace's, and their bytes for the model | `Files` |
| `core/sites` | the `sites` flag that closes the area | `Stores` |
| `core/team` | the role as the model is told it | `ROLES`, `RoleId` |
| `providers/ai` | the shape of a turn sent to the text model | `TextTurn` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/product-draft-rules.spec.ts`
- `apps/api/test/integration/product-drafts.int-spec.ts`
- `apps/dashboard/e2e/store-manager.spec.ts`
- `apps/dashboard/src/modules/catalog/features/drafts/draft-review-card.test.tsx`
- `apps/dashboard/src/modules/catalog/features/drafts/drafts.card.test.tsx`
- `apps/dashboard/src/modules/catalog/features/drafts/drafts.schema.test.ts`
<!-- /code-map -->
