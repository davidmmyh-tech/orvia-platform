# The preview

**Status:** built 2026-12-19 (plan 10, stage 3). The preview shows the store's site as its template draws it ([templates.md](templates.md)).
**Apps:** api, sites, dashboard
**Flag:** `sites` (existing). Off: the dashboard gives no link and resets none. A link already given keeps working; resetting it is what ends it.

## What it is

A store that is set up has one preview link. It shows the store as it is now, published or not, to whoever holds the link, and lets them do nothing. A store that shows no product yet shows its template's sample products there, and says so ([editor.md](editor.md), "Every page").

## Flow

```mermaid
sequenceDiagram
  participant M as Member (dashboard)
  participant A as API
  participant V as Anyone with the link
  participant P as sites: proxy.ts
  participant N as sites: preview page
  M->>A: GET store/preview
  A->>A: make the token if the store has none
  A-->>M: https://preview.<stores domain>/<token>
  M-->>V: opens it in a new tab, or shares it
  V->>P: GET /<token>/…
  P->>P: preview host? looking only? a token's shape?
  P->>A: stores/by-preview-token/<token> (key, the visitor's address)
  A-->>P: the store, or store_not_found
  P->>N: rewrite to /preview/<token>/…, the store in a header only the proxy writes
  N->>A: store (key, store id), asked now, never kept
  N-->>V: the draft, marked as a preview
```

## Rules

**One link, no time limit** (owner, 2026-12-19).

- The link does not expire and needs no sign-in: whoever has it can look. This replaced the plan's one-time token and preview cookie.
- **Nothing can be done through it.** On the preview host every request that is not a GET or a HEAD is refused (403) before anything is looked up. The cart and the checkout are shown in a preview with a sample cart, to look at only; nothing is added, placed or sent from one, and in the footer "Report this store" is words with no link and the account link is left out.
- **Because it never ends, it can be reset.** The owner and admins reset it; the old address answers 404 at once, for everyone, and the next ask makes a new one. A member who was removed from the workspace keeps a link they copied until it is reset.
- The token is made the first time the link is asked for and is the same for everyone in the workspace, so a shared link and the Preview button are one address.
- Anyone who can open the workspace gets the link, on any plan, on the free account, with no plan and in a locked workspace. A store that is not set up has none (`store_not_set_up`).
- A suspended store's preview link does not work: the lookup answers `store_not_found` and the dashboard does not offer the card ([abuse-controls.md](abuse-controls.md)).

**The token is in the address, on one fixed host.**

- `preview.<stores domain>/<token>/…`: never a store's own host, and `preview` is a reserved slug so no store can take the name. A store's host does not serve previews, and the preview host serves no store by its slug.
- No cookie. Two stores can be previewed side by side, and the same address works inside a frame in every browser, which the editor needs ([editor.md](editor.md)).
- **Only the editor may frame it.** Every answer on the preview host carries `frame-ancestors` with the origins in the sites app's `EDITOR_ORIGINS`, or `'none'` when it is unset. Opened in a tab of its own it works for whoever holds the link, as before.
- A preview's page redraws from settings the editor sends it while its owner edits. That changes one open page for the person looking at it and nothing that is stored.
- The token is 32 random bytes. It is stored as it is, not hashed: the dashboard must be able to show the same link again. It opens a draft for looking and nothing else.
- Every answer on the preview host says `noindex`, `no-store` and `Referrer-Policy: no-referrer`, so the address is not indexed, not cached and not told to a site the page links to.

**The lookup.**

- Asked on every preview request and never remembered, so a reset takes effect at once. A preview is rendered for each visit and never cached.
- The visitor's address goes with the question: the API limits one visitor's asks (the storefront limit), and the proxy answers 429. Tokens no store has are remembered in the process for a short while, like unknown hosts.
- The page takes the store from a header only the proxy writes (a visitor's copy of it is removed first), never from the token in the path.
- The API cannot be asked: 503 with `Retry-After`, never 404.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/website` (card "Preview") | anyone who can open the workspace; reset: owner and admins | shown once the store is set up |
| sites | `https://preview.<stores domain>/<token>/` | whoever holds the link | 404: no token, or no store has it. 403: a request that would change something. 429: too many asks. 503: the lookup is down |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/store/preview` | `store_previewLink` | a member of the workspace |
| `DELETE /v1/workspaces/{workspaceId}/store/preview` | `store_resetPreviewLink` | the account's owner and admins |
| `GET /v1/storefront/stores/by-preview-token/{token}` | `storefront_findStoreByPreviewToken` | the sites app (internal key) |

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Open the preview | dashboard, Your website | `store_previewLink` when the card shows | the button is there and loads | a link that opens a new tab; a failure says why, with Try again |
| Copy the link | the same card | nothing (the browser's clipboard) | — | "Link copied.", or what to do when the browser refuses |
| Reset the link | the same card, owner and admins | `store_resetPreviewLink` | the dialog's button loads; it cannot close | the new link shows when the dialog closes; a refusal stays in the dialog |

## Settings

| Where | Setting | For |
| --- | --- | --- |
| sites | `EDITOR_ORIGINS` | who may frame a preview and send it settings ([editor.md](editor.md)) |
| api | `STORES_PREVIEW_URL` | the preview host with its scheme and port, to write the link. Unset: `preview_unavailable`. It must name the host the sites app serves: `preview.` + its `STORES_DOMAIN` |

## Addresses in logs

- The path holds the token, so nothing on the server may log request addresses: the tunnel does so only at `debug` and stays at `info` (`deploy/README.md`), and the sites app logs none. Cloudflare's own edge sees every address, as for any site behind it.

## Tests

- API unit: `preview-rules.spec.ts`. API integration (`store.int-spec.ts`, "the preview link"): one link per store, who gets it and who resets it, a locked workspace, the flag, another account, the lookup's key and its limit per visitor.
- Sites unit: `preview-rules.test.ts`, `preview-lookup.test.ts`, `request-path.test.ts` (the preview host's branch).
- Sites e2e (`preview.spec.ts`): a draft shown to a signed-out visitor with its headers; no token, a wrong token and a store's host; changing requests refused; a reset link stops at once.
- Dashboard: `preview.card.test.tsx` (loading, link, copy, failure, reset, refusal, Arabic); e2e in `website.spec.ts`.

## Code map

<!-- code-map
start: apps/sites/lib/preview-rules.ts
files:
  apps/sites/lib/preview-rules.ts
  apps/sites/lib/preview-rules.test.ts
  apps/sites/lib/preview-lookup.ts
  apps/sites/lib/preview-lookup.test.ts
  apps/sites/lib/previews.ts
  apps/sites/app/preview/**
  !apps/sites/app/preview/[token]/[lang]/-/catalog/**
  apps/sites/e2e/preview.spec.ts
  apps/api/src/modules/core/sites/domain/preview-rules.ts
  apps/api/src/modules/core/sites/domain/preview-rules.spec.ts
  apps/api/src/modules/customer/site/features/preview/**
  apps/api/src/modules/storefront/store/features/find-by-preview/**
  apps/dashboard/src/modules/site/features/preview/**
uses:
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is, for the log
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/sites/lib/preview-rules.ts`. The preview host and the address of a preview (docs/features/sites/preview.md). Pure: no settings, no lookups.

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `preview-rules.ts` | A store's preview link (docs/features/sites/preview.md): the token and the address it makes. The token is the whole secret: 32 random bytes, written as 43 URL-safe characters. |

**`apps/api/src/modules/customer/site/features/`**

| File | What it is for |
| --- | --- |
| `preview/preview.controller.ts` | A store's preview link in the dashboard (docs/features/sites/preview.md). Anyone who can open the workspace gets it, on any plan and in a locked workspace; the owner and admins reset it. |

**`apps/api/src/modules/storefront/store/features/`**

| File | What it is for |
| --- | --- |
| `find-by-preview/find-by-preview.controller.ts` | Which store a preview link leads to (docs/features/sites/preview.md). The sites app asks on every preview page, so a reset link stops at once; called before a store is known, so it carries no store id. |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `preview/preview.card.tsx` | The store's preview (sites/preview.md): a link that opens the draft in a new tab and can be shared. `canReset`: the owner and admins, who can end the link. |
| `preview/reset-preview.dialog.tsx` | Ends the preview link after a confirmation: everyone who has it loses it. UI only; see useResetPreviewLink. |
| `preview/use-preview.ts` | The preview card's data and actions. No markup. |

**`apps/sites/app/preview/[token]/[lang]/`**

| File | What it is for |
| --- | --- |
| `layout.tsx` | A preview's document (docs/features/sites/preview.md), in the page's language and direction. The store comes from the header the proxy wrote; the token in the path is never used to find it. |

**`apps/sites/app/preview/[token]/[lang]/[[...path]]/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | Every page of a store in its preview (docs/features/sites/preview.md): the same markup a visitor gets, whether or not the store is published, marked as a preview. |

**`apps/sites/app/preview/[token]/[lang]/cart/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | The cart in a store's preview (docs/features/sites/editor.md, "Every page"): drawn as a visitor's is, inside the store's header and footer, so it can be seen while the look is edited. |

**`apps/sites/app/preview/[token]/[lang]/checkout/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | The checkout in a store's preview (docs/features/sites/editor.md, "Every page"): drawn as a visitor's is, inside the store's header and footer, so it can be seen while the look is edited. |

**`apps/sites/app/preview/[token]/media/[fileId]/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A picture in a preview (docs/features/sites/preview.md): the store is the one the proxy found for the token, and nothing is kept. |

**`apps/sites/app/preview/[token]/media/[fileId]/[version]/[name]/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A sample picture in a preview (docs/features/sites/editor.md, "Every page"): a store with no products shows its template's sample ones, and the sample cart always does. |

**`apps/sites/app/preview/[token]/media/[fileId]/video/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A video in a preview (docs/features/sites/preview.md): the store is the one the proxy found for the token, the video is asked of the API, which serves only one the store's settings or pages name, and nothing is kept. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `preview-lookup.ts` | Which store a preview token leads to (docs/features/sites/preview.md). Asked on every preview request and never remembered, so a reset link stops at once. |
| `preview-rules.ts` | The preview host and the address of a preview (docs/features/sites/preview.md). Pure: no settings, no lookups. |
| `previews.ts` | Which store a preview token leads to, for the proxy (docs/features/sites/preview.md). The visitor's address goes with the question, so the API limits one visitor's guesses. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | who the acting person is, for the log | `AuthenticatedUser`, `CurrentUser` |

**Tests**

- `apps/api/src/modules/core/sites/domain/preview-rules.spec.ts`
- `apps/dashboard/src/modules/site/features/preview/preview.card.test.tsx`
- `apps/sites/e2e/preview.spec.ts`
- `apps/sites/lib/preview-lookup.test.ts`
- `apps/sites/lib/preview-rules.test.ts`
<!-- /code-map -->
