# The Store manager

**Status:** in progress (plan 10, stage 12). Built 2026-12-19: the API and its worker job (12a), the role in the team room and staff's numbers. Not built yet: the dashboard's asking and review screens (12b), and the role in `@orvistra/content` and the landing's copy.
**Apps:** api (and its worker), dashboard, admin
**Flag:** `sites` (existing). Off: every call is refused (`sites_closed`). The AI switch and the daily cap stop a run like any other AI work ([ai-and-chat.md](../ai-and-chat.md)).

## What it is

A role of the team ([team-roles.md](../team-roles.md)) that turns what a person says about a product into a product ready for the store, so nobody fills a long form. The person writes a few words, adds photos if they have them, and gets a draft to review. Nothing in the catalog ([catalog.md](catalog.md)) changes until they approve it, and approving never publishes.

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
- **Its line** on the team page: "Turns what you tell it into a product ready for your store: its name, details, options and what is still missing." Pictures are the Product designer's; campaign copy is the Copywriter's.
- **Its colour and shape are new** (a green, a price tag): the identity file has six roles' colours and this is the seventh. It is in `@orvistra/brand` and not drawn in the identity file yet.

How it works:

- **Asked directly**, never through a campaign's plan: a new product from words and pictures, or "Prepare" on one of the store's products. A new product needs words or a picture.
- **One draft at a time per product.** A second asking is refused (`product_draft_open`) while one runs or waits for its answer.
- **What it drafts:** the name and description in each language the store serves, a category (one of the store's, or a new one), specs (the store's, or up to 5 new ones that are a text or a number), options with their values, an address for a new product, and the pictures' order and descriptions.
- **A price or a stock number is the person's or nothing.** It is kept only when that very number is in what the person wrote, in Latin, Arabic or Persian digits; anything else is dropped, so a number worked out, rounded, converted or guessed never reaches the draft. A price needs the store's currency and no more decimals than the currency has. The number goes on every variant.
- **It never sets** shipping, a discount, a cost, a SKU or whether the product is on the store, whatever the answer says: the reader has no place for them.
- **The answer is trusted for nothing.** Every part is rebuilt within the catalog's own bounds; an id it names must be one it was given; a text too long for its place is left out, never cut. A new category or spec the store already has by name is that one.
- **What is missing** (`price`, `stock`, `picture`, `description`) is worked out by the API, counting what the product already has, and shown before the person decides.
- **Asking for one part again** (`texts`, `details`, `variants`, `pictures`) is its own run and charge, with a note. Only that part of the draft changes; a number in the note counts as one the person wrote. If the run fails the draft stays as it was.
- **Approving goes through the catalog's own services**, so every rule of the catalog holds and its audit trail is written. On a product that exists, the draft's texts, pictures, category and specs go over what it has; a price, a stock number and options are set only where it has none, and its address stays. If a step is refused the draft is open again, and what was applied stays on the product the draft now names.
- **Anyone in the workspace** asks, approves and discards, as with every product. Only publishing stays a separate act.
- **A run that failed** says why with a key (`credits_exhausted`, `plan_required`, `ai_unavailable`, `workspace_locked`, `nothing_usable`, `failed`). One nobody is working on after 10 minutes reads as failed. A failed one is put away by discarding it.
- **Never logged:** what the person wrote and what was drafted. Logs carry ids, the credits and whether a price or stock was found.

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

## Later

- What a product tells a search engine (its own title and description) comes with the catalog on the store (stage 13); the Store manager drafts them once those fields exist.
- A product's formatted sections are not drafted: they are the merchant's own.

## Tests

- `product-draft-rules.spec.ts`: numbers in any digits, a price or stock only as written, the answer read within bounds, one part changed, what is missing, the request.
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
| `commerce.jobs.module.ts` | The catalog's job processors: the Store manager's drafts. Only the worker imports this. |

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

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/ai` | the text call, its credits and its refusals | `AiRunner` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | the brief as the team reads it | `Briefs`, `firstJsonObject` |
| `core/files` | which pictures are the workspace's, and their bytes for the model | `Files` |
| `core/sites` | the `sites` flag that closes the area | `Stores` |
| `core/team` | the role as the model is told it | `ROLES`, `RoleId` |
| `providers/ai` | the shape of a turn sent to the text model | `TextTurn` |

**Tests**

- `apps/api/src/modules/core/commerce/domain/product-draft-rules.spec.ts`
- `apps/api/test/integration/product-drafts.int-spec.ts`
<!-- /code-map -->
