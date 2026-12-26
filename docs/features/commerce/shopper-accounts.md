# Shopper accounts

**Status:** built (plan 10, stage 18).

Depends on [cart and checkout](checkout.md) and [running a store's orders](orders.md).

## What it is

A shopper's account in one store: they sign in with a code sent to their email, see every order the store took with that email, keep their addresses for the next checkout, and can take their data away or delete the account. Checking out as a guest stays.

## Flow

```mermaid
sequenceDiagram
    participant V as shopper
    participant S as sites app
    participant A as API
    V->>S: POST /api/account (an email)
    S->>A: POST /v1/storefront/account/code
    Note over A: counted per store and email, per address, per store
    A-->>V: a code by email, as the store's message
    V->>S: POST /api/account (the code)
    S->>A: POST /v1/storefront/account/session (with the guest cart)
    Note over A: once, 10 minutes, 5 tries; the account made the first time; the guest cart joined
    A-->>S: the session's token
    S-->>V: the account's cookie on the store's host
    V->>S: the account, the cart, the checkout
    S->>A: each call with the session
    Note over A: a session of another store's account is nobody here
```

## Rules

**A third identity.** Shoppers are neither staff nor dashboard users: their own sessions (in the sessions Redis, the staff rules: 12 hours unused, 7 days at most), their own cookie on the store's host (`orvistra_shopper`, HttpOnly), forwarded by the sites app in a header the proxy strips from visitors. The API finds the shopper after it has found the store, and only an account of that store counts.

**Per store** (plan). An account belongs to one store and is the merchant's store's: the same email in two stores is two accounts that know nothing of each other.

**Signing in.** A code of 6 digits, sent to the email as the store's message (its name, sent through Orvistra), works once, for 10 minutes and 5 tries; a new code replaces the last. Asking is answered the same whether an account exists or not. Codes are counted by the hour: 5 per store and email, 20 per shopper's address in all stores, 300 per store. The account is made the first time a code is used. There are no passwords, and the email never changes (owner, 2026-12-20): the shopper deletes the account and signs in with the other one.

**The orders.** Signing in proves the email, so the account shows every order the store took with it, as a guest too, the newest 50, each linked to its own page. Orders are found by the email, never tied to the account.

**The cart.** Signed in, the shopper's cart is the account's, found by it rather than a cookie. Signing in joins the guest cart to it: the same product with the same answers adds up as far as its stock goes, and the guest cart is gone.

**Addresses.** Saved at the checkout ("save this address to your account") and checked as the checkout checks one; up to 10. The checkout offers them and fills in the account's email.

**Their data** (owner, 2026-12-20). The shopper downloads what the store keeps about them (the account, its addresses, and the orders placed with the email, as placed) and deletes the account, from its page. Deleting takes the account, its addresses, its cart and every session at once; the orders stay with the store under their own rule. A request made to Orvistra instead is answered by staff in the admin: they find the account by store and email, download it, or delete it, each audited. Merchants do not delete shoppers.

**A store deleted** (owner, 2026-12-20). Its shoppers' accounts and addresses go with it at once; a session left over opens nothing.

**Orvistra's words.** `/account/privacy` says what the account keeps and who answers for it, the same in every store and apart from the store's own privacy policy. Its legal facts stay in brackets until legal 7.4 and 7.5 are answered.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| sites | `/account` (and under the other language's code, as `/ar/account`) | anyone on a public store; signed out, it is the sign-in form | a template that uses no accounts: the store's "not found" page. A preview and a sample store have no such page. The account could not be read: a line saying so, with Try again |
| sites | `/account?step=code&email=` | signed out | signed in: the account |
| sites | `/account?step=delete` | signed in | signed out: the sign-in form |
| sites | `/account/privacy` (as `/ar/account/privacy`) | anyone on a public store | the same as `/account` |
| sites | `GET /api/account?page=` (the download) | signed in | signed out, or a session that ended: back to `/account` |
| admin | `/stores` ("Shopper request" on a store's row) | staff admins | signed out: `/login`. An editor: `/cms` |

The store's pages are reached from "Your account" in the footer, which the platform draws. They have no script: plain forms posted to `/api/account`, which answers by sending the browser back to the page.

### API

| Method and path | Operation | Who | What |
| --- | --- | --- | --- |
| `POST /v1/storefront/account/code` | `storefront_askSignInCode` | the sites app | send a code |
| `POST /v1/storefront/account/session` | `storefront_signIn` | the sites app | sign in with it, joining the guest cart |
| `DELETE /v1/storefront/account/session` | `storefront_signOut` | the sites app | sign out |
| `GET /v1/storefront/account` | `storefront_account` | the sites app | the email, addresses and orders |
| `POST /v1/storefront/account/addresses` | `storefront_saveAddress` | the sites app | save an address |
| `DELETE /v1/storefront/account/addresses/{addressId}` | `storefront_removeAddress` | the sites app | remove one |
| `GET /v1/storefront/account/export` | `storefront_exportAccount` | the sites app | what the store keeps |
| `DELETE /v1/storefront/account` | `storefront_deleteAccount` | the sites app | delete the account |
| `GET /v1/admin/stores/{storeId}/shoppers?email=` | `shoppers_find` | staff admin | find an account |
| `GET /v1/admin/stores/{storeId}/shoppers/{shopperId}/export` | `shoppers_export` | staff admin | download it |
| `DELETE /v1/admin/stores/{storeId}/shoppers/{shopperId}` | `shoppers_delete` | staff admin | delete it |

## Actions

On a store every action is a form the browser posts: the browser waits for the page to come back, and nothing is optimistic. What went wrong is said on the page it comes back to (`?problem=`): `code` (`shopper_code_invalid`), `email` (`validation_failed`), `tooMany` (`rate_limited`), `signedOut` (`shopper_signed_out`; the cookie is dropped), `closed` (`store_not_open`), and `failed` for anything else.

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Ask for a code | `/account`, the email form | `storefront_askSignInCode` | the browser's own loading | the code step, saying where the code was sent. `email`, `tooMany`, `closed`, `failed` |
| Sign in | the code step's form | `storefront_signIn`, with the guest cart | the same | the account, its cookie set and the guest cart's dropped. `code` on the same step, `tooMany`, `closed`, `failed` |
| Ask for another code | "Send a new code" on the code step | `storefront_askSignInCode` | the same | the code step again; the last code no longer works |
| Use another email | the link on the code step | none | none | the email form |
| Open an order | an order's reference in the account | none: a link to `/order?ref=&token=` | none | the order's page ([orders.md](orders.md)) |
| Save an address | the checkout's "save this address to your account", signed in, for a delivery | `storefront_saveAddress`, after the order is placed | the checkout's own sending | the address is offered at the next checkout. A refusal (`validation_failed`, `address` `too_many` at 10) is not said: the order is placed either way |
| Remove an address | "Remove" beside it; one press, no confirmation | `storefront_removeAddress` | the browser's own loading | the account without it. `signedOut`, `failed` |
| Download the data | the link in the account | `storefront_exportAccount` | the browser's download | a file, `account.json`. A failure: back to the page with `failed` |
| Delete the account | the link in the account, then a page that asks | `storefront_deleteAccount` | the browser's own loading | the sign-in form saying the account is deleted, the cookie dropped. `signedOut`, `failed` |
| Sign out | the button in the account | `storefront_signOut` | the same | the sign-in form |
| Find a shopper | the admin's dialog, the email and "Find"; staff admins | `shoppers_find` | "Find" loads | the account's facts, or "No account with that email in this store" (`not_found`). Another failure under the form |
| Download for a shopper | "Download data" in the dialog | `shoppers_export` | the button loads | a file saved by the browser, and a line saying to send it. A failure above the buttons |
| Delete for a shopper | "Delete account…", then a confirmation in the dialog | `shoppers_delete` | "Delete account" loads; the dialog cannot be closed | a line saying the account is deleted and its orders stay. A failure above the buttons |

```mermaid
flowchart TD
    A["/account, signed out"] -- an email --> C["/account?step=code"]
    C -- the code --> S["/account, signed in"]
    C -- another code --> C
    C -- another email --> A
    S -- an order --> O["/order"]
    S -- remove an address --> S
    S -- download --> F[account.json]
    S -- delete --> D["/account?step=delete"]
    D -- confirm --> A
    D -- keep it --> S
    S -- sign out --> A
```

## Data

`shopper_accounts`, `shopper_addresses` and the cart's `shopper_id` (`apps/api/prisma/schema/orders.prisma`). Codes and sessions are in the sessions Redis only.

## Tests

- API unit: `shopper-rules.spec.ts`.
- API integration: `shopper-accounts.int-spec.ts` (signing in, guest orders seen, an address saved, a code once, its time and tries, the limits, the cart joined, deleting leaves the orders, one store's shopper nobody in another, staff on request with audit).
- Sites: `account-rules.test.ts`, `store-routes.test.ts`; e2e `account.spec.ts` (English and Arabic).
- Admin: `shopper-request.schema.test.ts`, `shopper-request.dialog.test.tsx`.

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/shopper-accounts.ts
files:
  apps/api/src/modules/core/commerce/domain/shopper-*
  apps/api/src/modules/storefront/account/**
  apps/api/src/modules/admin/catalog/features/shoppers/**
  apps/api/test/integration/shopper-accounts.int-spec.ts
  apps/sites/app/[store]/[lang]/account/**
  apps/sites/app/[store]/api/account/**
  apps/sites/lib/account-rules.ts
  apps/sites/e2e/account.spec.ts
  apps/admin/src/modules/sites/features/shopper-request/**
uses:
  core/sites: the store a request acts for, and whether it is public
  core/brief: the store's name on the code's email
  core/notifications: sending the code's email
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/shopper-accounts.ts`. A shopper's account in one store (docs/features/commerce/shopper-accounts.md): a code sent to their email signs them in, so the email is proven and every order the store took with it is theirs to see; their saved addresses; joining the cart they had as a guest; and deleting the account, by themselves or by Orvistra's staff on their request.

**`apps/admin/src/modules/sites/features/`**

| File | What it is for |
| --- | --- |
| `shopper-request/shopper-request.dialog.tsx` | A shopper's request about their data in one store, answered by staff (shopper-accounts.md): find their account by the email they gave, download what is kept to send them, or delete it. |
| `shopper-request/shopper-request.schema.ts` | Pure rules, the same as the API's `FindShopperDto`: an email, up to 254 characters. |
| `shopper-request/use-shopper-request.ts` | A shopper's request about their data, answered by staff (shopper-accounts.md): find the account by email in this store, then hand over what is kept or delete it. Each waits for the API. |

**`apps/api/src/modules/admin/catalog/features/`**

| File | What it is for |
| --- | --- |
| `shoppers/shoppers.controller.ts` | A shopper's request about their data, answered by Orvistra's staff (owner, 2026-12-20; docs/features/commerce/shopper-accounts.md): find the account by store and email, hand over what is kept, delete it. Audited. |

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `shopper-accounts.dto.ts` | What the API takes and answers for a shopper's account in a store (docs/features/commerce/shopper-accounts.md). |  |
| `shopper-accounts.ts` | A shopper's account in one store (docs/features/commerce/shopper-accounts.md): a code sent to their email signs them in, so the email is proven and every order the store took with it is theirs to see; their saved addresses; joining the cart they had as a guest; and deleting the account, by themselves or by Orvistra's staff on their request. | `ShopperAccount`, `ShopperAddress` |
| `shopper-rules.ts` | The rules of a shopper's account in a store (docs/features/commerce/shopper-accounts.md): its sign-in code, how many may be asked for, and how many addresses it keeps. Pure. |  |
| `shopper-sessions.ts` | Shoppers' sessions (`session:shopper:*`, docs/features/commerce/shopper-accounts.md): the staff rules, in their own keys. The owner is the shopper's account. |  |

**`apps/api/src/modules/storefront/account/`**

| File | What it is for |
| --- | --- |
| `account.module.ts` | A shopper's account in a store, for its pages (docs/features/commerce/shopper-accounts.md). |

**`apps/api/src/modules/storefront/account/domain/`**

| File | What it is for |
| --- | --- |
| `shopper.interceptor.ts` | Finds the signed-in shopper of a storefront request (docs/features/commerce/shopper-accounts.md), once the guard has resolved the store: the session must be an account of that very store, so a shopper of one store is nobody in another. |

**`apps/api/src/modules/storefront/account/features/`**

| File | What it is for |
| --- | --- |
| `account/account.controller.ts` | A shopper's account in a store, for the sites app (docs/features/commerce/shopper-accounts.md). |

**`apps/sites/app/[store]/[lang]/account/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | A shopper's account in this store (docs/features/commerce/shopper-accounts.md). Signed out: an email, then the code sent to it. |

**`apps/sites/app/[store]/[lang]/account/privacy/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | What a shopper's account keeps and who answers for it (docs/features/commerce/shopper-accounts.md): Orvistra's words, the same in every store (owner, 2026-12-20), apart from the store's own privacy policy, which is the merchant's. |

**`apps/sites/app/[store]/api/account/`**

| File | What it is for |
| --- | --- |
| `route.ts` | Everything the store keeps about the signed-in shopper, as a file (docs/features/commerce/shopper-accounts.md). Signed out: the account page. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `account-rules.ts` | A shopper's account on a store's pages (docs/features/commerce/shopper-accounts.md): its cookie, the forms its pages post, and what went wrong said back. Pure. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/brief` | the store's name on the code's email | `Briefs` |
| `core/notifications` | sending the code's email | `Notifications` |
| `core/sites` | the store a request acts for, and whether it is public | `StoreScope`, `Stores` |

**Tests**

- `apps/admin/src/modules/sites/features/shopper-request/shopper-request.dialog.test.tsx`
- `apps/admin/src/modules/sites/features/shopper-request/shopper-request.schema.test.ts`
- `apps/api/src/modules/core/commerce/domain/shopper-rules.spec.ts`
- `apps/api/test/integration/shopper-accounts.int-spec.ts`
- `apps/sites/e2e/account.spec.ts`
<!-- /code-map -->
