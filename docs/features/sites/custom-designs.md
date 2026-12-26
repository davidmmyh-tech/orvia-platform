# Custom designs

**Apps:** dashboard, admin, api, sites, templates
**Status:** built (2026-12-23). New requests are behind the `custom_designs` flag; requests already sent go on with it off.

## Purpose

A merchant who wants a store that looks like no other asks Orvistra's team for one. They say what they like, with links and pictures, and the team builds it as a template like Essential, Showcase and Horizon, which only that account can choose. Being a template, it gets everything a template gets: the editor, the Web designer's fill, both languages, the platform's pages and the checks of `every-template.test.tsx`.

A design is paid. An account can also have free designs to spend: one staff gave as a gift, or one its package includes.

## Main flow

```mermaid
flowchart TD
    R[Merchant: Website, Custom design: references, pages, notes] --> S[submitted]
    S --> V{Staff review}
    V -- an existing template does it --> D[declined, with the reason]
    V -- accepted --> F{A free design to spend?}
    F -- yes --> P[in_progress, the free design spent]
    F -- no --> Q[awaiting_payment, at the price staff set]
    Q -- paid on xPay --> P
    Q -- not paid in time --> X[cancelled]
    P --> B[Staff build the template, release it, grant it to the account]
    B --> RD[ready: the merchant sees their store in it]
    RD -- asks for changes, once --> C[changes_requested]
    C -- staff release the changes --> RD2[ready again: no more changes]
    RD -- switches, or 14 days pass --> DL[delivered]
    RD2 -- switches, or 14 days pass --> DL
```

- **The template is code.** Staff write it in `@orvistra/templates` and release it like any other. Its definition says `private: true`. Nothing in the code names an account.
- **Who may choose it is data.** A grant (template key, account) is saved by staff in the admin and audited, so it is given on staging to look at it first and then in production, and it can be taken back or moved without a release. `choosableTemplates` stays the one answer: the public templates and those granted to the store's account. Every store of the account can choose it.
- **A private template is never shown to others.** No card on the landing, no thumbnail, and its sample store at `demo.<stores domain>/<template>` answers "not found". The owner still sees their own store in it before switching, as with any template.
- **Private means no one else can choose it**, not that its code is secret: it ships in every release of the sites app, like every template.
- **The conversation** is the account's support chat, so there is no second chat. Naming the request in it is not built yet: nothing in the design pages or the support chat links one to the other.

## The request

- **Asked by** the account's owner or an admin, from the website page of one workspace (the store it is for). One request per store that has not ended, held by the database (`design_requests_one_open`).
- **Not asked again:** the business brief, the brand kit and the store's products are sent with it as they are.
- **References** are summary rows, one edited at a time (the frontend rule for lists): a link, or a picture dropped in, and what they like about it (layout, colours, feel, a section). From 1 to 10.
- **Also:** which pages matter most (home, products list, product, about, contact, cart) and notes, up to 2,000 characters.
- **Pictures are kept apart from the account's files** (decided 2026-12-23): a hidden kind of file (`design_reference`), never listed in its files and never counted against its storage. They are uploaded first and named by the request within a day, or deleted (`files.made_unsaved`). They are read only through the API, by the account's owner and admins and by staff. Up to 10 MB each: JPEG, PNG or WebP.

## Price and free designs

- **The price** is one default in EGP that staff set in the admin. When accepting a request, staff may set another price for it, with a reason. Every price is EGP, tax included if any.
- **Paying** is a one-time purchase through the payments port, like a credit pack: no renewal and no line, a purchase key per attempt. The merchant has 7 days from acceptance (`PAY_DAYS`); a payment still waiting on the provider's page keeps the request from being cancelled meanwhile. Billing settles it and hands it back through `PaidPurposes` (billing never imports designs). Its receipt says "A custom design for your store", and the provider's page returns to it. A refund cancels a request not delivered yet; a grant already given stays for staff to take back.
- **Free designs** are a count per account, from two sources:
  - a **gift**: the gift feature `customDesigns`, given and taken back like the others ([gifts.md](../billing/gifts.md)); it is never a plan's limit and cannot be overridden;
  - a **package**: a package version may include free designs (`customDesigns`, 0 to 10, set in the admin's package editor). They are given once per account (decided 2026-12-23): the first paid period, not refunded, of a package version that includes any counts; not a renewal, and not another package after it. A package's card says it on the landing and on the dashboard's plans page (`packageFacts` in `@orvistra/content`; the landing's words are the pricing text's `includes.customDesigns`, edited under Packages).
- **Spending:** accepting a request spends one free design when the account has one; the merchant pays nothing and is told so. The count is worked out each time (`FreeDesigns.left`), never stored: what was given, less the requests paid with one that were not declined or cancelled, so cancelling gives it back.

## Changes

- **One round, and no more** (decided 2026-12-23). From `ready`, the merchant may ask for changes once, in one message of up to 2,000 characters, with references like the request's. After the team releases them the design is final: no second round, paid or not. A new look is a new request.
- Asking for changes is offered only while the request is `ready` for the first time; the 14 days start again when the changes are ready.

## Statuses

`submitted` → `in_review` (staff may accept or decline without it) → `awaiting_payment` (skipped with a free design) → `in_progress` → `ready` → (`changes_requested` → `ready`, once) → `delivered`; or `declined` (staff, with a reason), `cancelled` (the merchant before work starts, 7 days unpaid, or its payment refunded before delivery).

## Notices

Decided 2026-12-24, with the team's ([plan-and-tasks.md](../plan-and-tasks.md), Notices). The owner and admins are told by a toast, on any page of the workspace, what our designers did with their request: accepted with its price (**See the price**), accepted and started with a free design, ready (**See it**), or declined (**See why**); each leads to the design page. Not told: what the person did (sending, paying, asking for changes, cancelling) and steps that ask nothing of them (in review, delivered). The dashboard reads the requests again every minute while one has not ended, and compares two readings (`design-notice-rules.ts`); with none open it reads once.

## Routes

**Pages**

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/website/design`: the request that has not ended (or the form), and earlier ones | owner, admins | a workspace the user cannot open goes home; a member reads that the owner and admins ask; `sites` off says so |
| admin | `/designs` (`?status=`): the requests, counts, stuck ones and the default price | staff `admin` | others go home |
| admin | `/designs/$requestId` | staff `admin` | a request gone says so |
| admin | `/accounts/$accountId`, its Private templates section | staff `admin` | |

**API**

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/design-requests` | `designRequests_list` | owner, admins |
| `POST /v1/workspaces/{workspaceId}/design-requests` | `designRequests_create` | owner, admins |
| `POST …/design-requests/pictures` | `designRequests_uploadPicture` | owner, admins |
| `GET …/design-requests/{requestId}` | `designRequests_get` | owner, admins |
| `POST …/{requestId}/pay` | `designRequests_pay` | owner, admins |
| `POST …/{requestId}/cancel` | `designRequests_cancel` | owner, admins |
| `POST …/{requestId}/changes` | `designRequests_requestChanges` | owner, admins |
| `GET …/{requestId}/pictures/{fileId}` | `designRequests_picture` | owner, admins |
| `GET /v1/admin/design-requests`, `…/{requestId}` | `staffDesignRequests_list`, `staffDesignRequests_get` | staff `admin` |
| `POST /v1/admin/design-requests/{requestId}/review` | `staffDesignRequests_review` | staff `admin` |
| `POST …/{requestId}/accept` (price, reason) | `staffDesignRequests_accept` | staff `admin` |
| `POST …/{requestId}/decline` (reason) | `staffDesignRequests_decline` | staff `admin` |
| `POST …/{requestId}/release` (template) | `staffDesignRequests_release` | staff `admin` |
| `GET …/{requestId}/pictures/{fileId}` | `staffDesignRequests_picture` | staff `admin` |
| `GET /v1/admin/designs/settings`, `PUT …/settings/price` | `staffDesigns_settings`, `staffDesigns_setPrice` | staff `admin` |
| `GET /v1/admin/customer-accounts/{accountId}/template-grants` | `staffTemplateGrants_list` | staff `admin` |
| `PUT`, `DELETE …/template-grants/{templateKey}` | `staffTemplateGrants_give`, `staffTemplateGrants_revoke` | staff `admin` |

## Actions

| Where, who | Action | Endpoint | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Website page, owner and admins | Ask for a design | (link) | | the design page |
| Design page, form | Add a reference: a link, a picture or both, and what they like; Done or Cancel | none until sent | | one summary row each, one open at a time |
| Design page, form | Send the request | `designRequests_uploadPicture` per picture, then `designRequests_create` | waits | the request, `submitted`; `design_request_open`, `designs_closed`, `validation_failed`, `file_too_large`, `file_type_unsupported`, `storage_unavailable` |
| Design page, awaiting payment | Pay | `designRequests_pay` | waits | in progress, or the provider's page (it returns to the payment's receipt, a page of the owner alone); a payment that failed says so and can be tried again; one waiting on the provider's page shows a way back to it in place of Pay; `payments_unavailable`, `design_request_moved` |
| Design page, before work starts | Cancel the request, confirmed in a dialog | `designRequests_cancel` | waits | cancelled, a free design given back; `design_request_moved` (also while a payment of it waits on the provider's page) |
| Design page, ready the first time | Ask for changes, in a dialog | `designRequests_requestChanges` | waits | `changes_requested`; `design_changes_used`, `design_request_moved`, `validation_failed` |
| Design page, ready or delivered | Open your templates | (link) | | the templates, the design among them |
| Admin `/designs` | Change the default price | `staffDesigns_setPrice` | waits | saved; `conflict` when changed meanwhile |
| Admin request | Take into review | `staffDesignRequests_review` | waits | `in_review`; `design_request_moved` |
| Admin request | Accept, at the default or another price with a reason | `staffDesignRequests_accept` | waits | `in_progress` with a free design, else `awaiting_payment`; the owner emailed; `validation_failed` (`price`: `required` with no default, `reason`: `required` with another price), `design_request_moved` |
| Admin request | Decline with a reason the merchant reads | `staffDesignRequests_decline` | waits | `declined`; the owner emailed; `design_request_moved` |
| Admin request | Release the design (a private template) | `staffDesignRequests_release` | waits | `ready`, the template granted; the owner emailed; `validation_failed` (`templateKey`: `not_private`), `design_request_moved` |
| Admin account | Grant a private template; take one back with a reason | `staffTemplateGrants_give`, `staffTemplateGrants_revoke` | waits | the grants; a store using one keeps it until it changes |

Which staff action a request allows is the API's answer (`canReview`, `canAccept`, `canDecline`, `canRelease`), as the merchant's are (`canCancel`, `canAskChanges`).

## Admin controls

- **Flag** `custom_designs`: off, no new request can be sent; requests already sent go on, and staff still work them.
- **Timers:** an hourly worker job (`design-timers`) cancels a request unpaid for 7 days and delivers a ready one after 14 days. A ready design also counts as delivered as soon as the store it was asked for uses it (checked by the job and whenever that store's requests are read).
- **Numbers:** requests per status, and those in a status for too long (sent or in review over 3 days, in progress or changes requested over 21: `STUCK_DAYS`).
- **Every staff action** (accept with a price, decline, grants, the default price) writes an audit event.

## Data retention

- Requests and their references are kept while the workspace exists and go with it (`designs.requests`, `designs.references`); their payments are money records, under billing's rules.
- Reference pictures are deleted regularly (decided 2026-12-23): 30 days after the request ends (delivered, declined, cancelled), by the retention job (`designs.reference_pictures`), and at once with the workspace. The request keeps each reference's link and note, and says that the picture was removed.
- Grants go with the account (`designs.grants`); the default price is kept (`designs.settings`).

## Decided

2026-12-23, with the owner: every design is paid, at a default price staff set and may change per request; free designs come from a gift or a package, once per account; one round of changes, no more; a grant per account, kept as data; reference pictures stored apart from the account's files, not counted, deleted 30 days after the request ends.

## Tests

- API unit: `design-rules.spec.ts` (free designs counted, work or payment after accepting, one round of changes, cancelled unpaid after 7 days and delivered after 14, stuck requests).
- API integration: `custom-designs.int-spec.ts` (a request with references, one per store, owner and admins only; the flag off; accepted, paid, released, changed once and delivered; a gift's free design spent and given back; a package's; cancelled unpaid and its pictures deleted; a private template granted and taken back by staff).
- Dashboard: `design.page.test.tsx`, `design-request.schema.test.ts`, `design-notice-rules.test.ts`, `design-toasts.test.tsx`; e2e `design.spec.ts` (an owner asks with a reference and cancels before work starts, in English and Arabic).
- Admin: `designs.test.tsx` (the list with counts and stuck ones, the default price, accepting at another price with a reason, releasing a private template, taking a grant back with a reason).

## Code map

<!-- code-map
start: apps/api/src/modules/core/designs/domain/design-requests.ts
files:
  apps/api/src/modules/core/designs/**
  apps/api/src/modules/customer/designs/**
  apps/api/src/modules/admin/designs/**
  apps/api/src/modules/core/sites/domain/template-grants.ts
  apps/api/test/integration/custom-designs.int-spec.ts
  apps/dashboard/src/modules/site/features/design/**
  apps/dashboard/src/modules/site/shared/designs.service.ts
  apps/dashboard/src/modules/site/shared/designs-queries.ts
  apps/dashboard/src/modules/site/design-messages.ts
  apps/dashboard/e2e/design.spec.ts
  apps/admin/src/modules/designs/**
uses:
  core/billing: a design is paid through billing's charges, settled and refunded there (`PaidPurposes`), and the owner is emailed through billing's mail
  core/files: reference pictures are a hidden kind of file
  core/flags: `custom_designs` closes new requests
  providers/payments: what the payment provider answered for a design's checkout
  core/accounts: who may ask, the account's owner and admins
  core/auth: who the acting person is, and the links in the emails
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/designs/domain/design-requests.ts`. A store's custom design requests as its owner and admins see them (docs/features/sites/custom-designs.md): sending one with its references, following it, cancelling it before work starts, and the one round of changes.

**`apps/admin/src/modules/designs/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the admin's custom designs module. Other code imports only from here. |
| `routes.tsx` | The admin's custom design pages (sites/custom-designs.md): the requests and one request. Staff admins only. |

**`apps/admin/src/modules/designs/features/`**

| File | What it is for |
| --- | --- |
| `account-grants/account-grants.section.tsx` | An account's private templates on its admin page (sites/custom-designs.md): those released for its requests and those granted by hand, each with how many of its stores use it; granting one and taking one back with a reason. |
| `request/design-actions.tsx` | An action on a request: what it changes is read again, the request and the lists. |
| `request/design-request.page.tsx` | One design request (sites/custom-designs.md): what the merchant asked for and sent, where it stands, and the action its status allows (the API says which). Staff admins only. |
| `requests/design-price.section.tsx` | The default price of a custom design: what a request is accepted at unless staff type another, with a reason. Empty: none, so each request gets a price typed for it. |
| `requests/design-requests.page.tsx` | Custom design requests (sites/custom-designs.md): those that have not ended, oldest in their status first, or one status; the count in each status and how many are stuck; and the default price. Staff admins only. |

**`apps/admin/src/modules/designs/shared/`**

| File | What it is for |
| --- | --- |
| `design-labels.ts` | The admin's words for a design request's status, and its badge tone (sites/custom-designs.md). English only. |
| `designs.service.ts` | API calls of the admin's custom design views (sites/custom-designs.md), with their reads' cache keys. |

**`apps/api/src/modules/admin/designs/`**

| File | What it is for |
| --- | --- |
| `designs.module.ts` | Custom design requests and private template grants, for staff (docs/features/sites/custom-designs.md). |

**`apps/api/src/modules/admin/designs/features/`**

| File | What it is for |
| --- | --- |
| `design-requests/design-requests.controller.ts` | Staff work custom design requests (docs/features/sites/custom-designs.md): review, accept at a price, decline, release the design with its grant; set the default price; grant or take back a private template by hand. |

**`apps/api/src/modules/core/designs/`**

| File | What it is for |
| --- | --- |
| `designs.jobs.module.ts` | Custom designs' job: the hourly timers. Only the worker imports this. |
| `designs.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | How long custom design requests are kept (docs/features/sites/custom-designs.md). |

**`apps/api/src/modules/core/designs/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `design-payments.ts` | Paying for a custom design (docs/features/sites/custom-designs.md): one charge bought once, taken through billing like an add-on, so its receipt, refund and provider events are billing's. | `DesignRequest` |
| `design-requests.ts` | A store's custom design requests as its owner and admins see them (docs/features/sites/custom-designs.md): sending one with its references, following it, cancelling it before work starts, and the one round of changes. | `DesignReference`, `DesignRequest` |
| `design-reviews.ts` | Custom design requests as staff work them (docs/features/sites/custom-designs.md): the list with its numbers, review, accepting at a price (or with a free design), declining, releasing the design with its grant, and the default price. | `DesignRequest`, `DesignSetting` |
| `design-rules.ts` | Rules of custom design requests (docs/features/sites/custom-designs.md). Pure: no database, no clock of their own. |  |
| `design-upkeep.ts` | What moves custom design requests with nobody asking (docs/features/sites/custom-designs.md): an accepted request unpaid for 7 days is cancelled, a ready design counts as delivered once the store switched to it or 14 days passed, and reference pictures go 30 days after a request ends. | `DesignReference`, `DesignRequest` |
| `design-views.ts` | A request as its store and staff see it: dates as text, and what can be done with it now. |  |
| `designs.dto.ts` | The shapes of custom design requests (docs/features/sites/custom-designs.md). |  |
| `designs.events.ts` | Log event names of custom design requests (docs/features/sites/custom-designs.md): ids, statuses and amounts only, never what anyone wrote. |  |
| `errors.ts` | The refusals of custom design requests, each with its `errorCode` (docs/features/sites/custom-designs.md). |  |
| `free-designs.ts` | An account's free custom designs (docs/features/sites/custom-designs.md), worked out each time from what gave and spent them, never stored: gifts staff gave and did not take back, what the first paid package that includes any gave (once per account), less the requests a free design paid for that were not declined or cancelled. |  |

**`apps/api/src/modules/core/designs/jobs/`**

| File | What it is for |
| --- | --- |
| `design-timers.processor.ts` | Every hour: accepted requests unpaid for 7 days are cancelled, and ready designs the store switched to, or that waited 14 days, are delivered. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `template-grants.ts` | Which accounts may choose a private template (docs/features/sites/custom-designs.md): data, never code, so staff give it on staging and production apart and take it back without a release. | `TemplateGrant` |

**`apps/api/src/modules/customer/designs/`**

| File | What it is for |
| --- | --- |
| `designs.module.ts` | A store's custom design requests (docs/features/sites/custom-designs.md). |

**`apps/api/src/modules/customer/designs/features/`**

| File | What it is for |
| --- | --- |
| `design-requests/design-requests.controller.ts` | A store's custom design requests, for the account's owner and admins (docs/features/sites/custom-designs.md). |

**`apps/dashboard/src/modules/site/`**

| File | What it is for |
| --- | --- |
| `design-messages.ts` | Strings of a store's custom design (`design.*`, sites/custom-designs.md). Arabic copy needs native review before launch. |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `design/design-dialogs.tsx` | Confirms cancelling a request before work starts. Cannot close while it is sent. |
| `design/design-notice-rules.ts` | What to tell the owner or an admin about a custom design request as our designers move it (sites/custom-designs.md, Notices): accepted with its price, accepted and started (a free design), ready, or declined. |
| `design/design-request.card.tsx` | A design request with what it says now and what the merchant can do: pay, cancel, ask for the one round of changes, open the templates. `receiptLink` and `templatesLink` are the app's links. |
| `design/design-request.schema.ts` | The design request form and the changes form (sites/custom-designs.md). Their bounds mirror the API's `design-rules.ts` (references, notes, links), which checks them again. |
| `design/design-toasts.tsx` | Tells the account's owner or an admin, on any page of the workspace, when our designers move their custom design request (sites/custom-designs.md, Notices): accepted with its price, accepted and started, ready, or declined, each as a toast with the way to the design page. |
| `design/design.page.tsx` | A store's custom design (sites/custom-designs.md): the request that has not ended with what the merchant can do now, or the form to send one; earlier requests below. UI only; see use-design. |
| `design/new-design.form.tsx` | The request: the pages that matter most, notes and references. UI only; see useNewDesignRequest. |
| `design/reference-list.tsx` | A form's references (sites/custom-designs.md): a summary row each, opened one at a time with Done and Cancel. Cancel puts a reference back as it was, and takes a just-added one away; one with an error opens by itself. |
| `design/use-design.ts` | A store's design requests: reading them, sending one, paying, cancelling and the one round of changes. No markup. |

**`apps/dashboard/src/modules/site/shared/`**

| File | What it is for |
| --- | --- |
| `designs-queries.ts` | A store's custom design requests: the read with its cache key (sites/custom-designs.md). |
| `designs.service.ts` | API calls of a store's custom design requests (sites/custom-designs.md). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who may ask, the account's owner and admins | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | who the acting person is, and the links in the emails | `AuthenticatedUser`, `CurrentUser` |
| `core/billing` | a design is paid through billing's charges, settled and refunded there (`PaidPurposes`), and the owner is emailed through billing's mail | `BillingMail`, `PaidPurpose`, `PaidPurposes`, `Payments`, `Subscriptions`, `failureOf` |
| `core/files` | reference pictures are a hidden kind of file | `Files`, `OpenedFile`, `UploadInterceptor`, `UploadedBytes` |
| `core/flags` | `custom_designs` closes new requests | `FeatureFlags` |
| `providers/payments` | what the payment provider answered for a design's checkout | `PaymentOutcome` |

**Tests**

- `apps/admin/src/modules/designs/designs.test.tsx`
- `apps/api/src/modules/core/designs/domain/design-rules.spec.ts`
- `apps/api/test/integration/custom-designs.int-spec.ts`
- `apps/dashboard/e2e/design.spec.ts`
- `apps/dashboard/src/modules/site/features/design/design-notice-rules.test.ts`
- `apps/dashboard/src/modules/site/features/design/design-request.schema.test.ts`
- `apps/dashboard/src/modules/site/features/design/design-toasts.test.tsx`
- `apps/dashboard/src/modules/site/features/design/design.page.test.tsx`
<!-- /code-map -->
