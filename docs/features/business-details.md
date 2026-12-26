# Business details

**Apps:** api, dashboard, sites
**Status:** built (decided 2026-12-26; plan 17, stage 7). Built: the details, their readers (what is put on a piece, the store's order number, the store's pages, the brief the team reads, the order emails' reply address) and the dashboard's section. Not built: more than one address (branches).

## Purpose

How people reach a business, typed once and read from one place: its phone, its WhatsApp number, an email for customers, one address and its opening hours. Before this each reader had its own piece or none: the store kept a number for orders, the brief a free list of channels, and nothing knew where the business is. The owner decides what the public sees: the phone, the WhatsApp number and the email are public once typed, and the address stays private until the owner switches it on.

## Main flow

```mermaid
flowchart TD
    owner[Owner or admin: Business details on the brief page] --> save["PUT business-details<br/>BusinessDetails.save"]
    save --> row[(business_details: one row per workspace)]
    row --> public{"BusinessDetails.public<br/>publicContact"}
    public -- "phone, WhatsApp, email, hours" --> readers
    public -- "address: only while showAddress" --> readers
    readers["Readers, each time they are asked"] --> on["PutOn: phone, address items"]
    readers --> number["StoreOrderNumbers: the store's own number, else the WhatsApp"]
    readers --> store["StoreSites: facts.contact for the template"]
    readers --> brief["Briefs.compiled: the Contact block"]
    readers --> mail["OrderEmails: reply-to"]
```

- **One service answers.** `BusinessDetails` (`modules/core/brief`) holds the details; `public()` is the one answer to "what may the public know", and every reader asks it each time. Nothing is copied into a store, a template's settings or a brief, so a change shows everywhere with the save.
- **Private means absent.** While `showAddress` is off, `publicContact` hands readers `address: null`: not the street, not the area, not the map link. A reader cannot leak what it was never handed. The people of the workspace still read it on the brief page.
- **The store's pages forget at once.** The sites app keeps a store's pages for minutes. A save tells `StoreContactChanges` (registered by the sites module at start; the brief module knows no store), which writes a `store.changed` row in the save's own transaction ([outbox.md](outbox.md)), sent as soon as it commits: an address made private is gone from the store with the save, and a crash or a failed send is tried again.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/brief` (the "Business details" section, under the brief's sections) | everyone in the workspace; the owner and admins edit | as the brief page ([workspace-brief.md](workspace-brief.md)) |
| dashboard | `/onboarding` (the brief step shows the same page, so the section is there too; never required) | the owner | as onboarding |
| sites | `/contact`, `/ar/contact`, and the footer of every page | anyone | a store with no details shows what it showed before |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/business-details` | `businessDetails_get` | everyone in the workspace |
| `PUT /v1/workspaces/{workspaceId}/business-details` | `businessDetails_save` | the account's owner and admins |

The store's pages get the public part inside `storefront_storeSite` (`facts.contact`); what can be put on a piece inside `team_putOnOptions` (`phone`, `address`); the store's order number inside the shipping settings (`orderChatDefault`).

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Read the details | the section's locked summary, everyone | `businessDetails_get` | a loader in the card | each value or "Not added"; the address with "Private" or "Shown to shoppers"; a failure says so with "Try again"; nothing typed says what to add (a member: who can) |
| Edit | "Edit" on the section, owner and admins; not while another part of the page is open | none | none | one form: phone, WhatsApp, email, the address, the switch, the hours a day at a time |
| Remove the address | "Remove the address" in the form | none | none | the address fields empty and the switch off; saved with the form |
| Show the address to shoppers | the switch in the form | none (saved with the form) | none | its line says what on and off mean; on with no address is refused under the switch |
| Save | "Save", owner and admins | `businessDetails_save` | waits; the button loads | the summary as saved; `validation_failed` under its field, or under the address or the hours as a whole, anything else on the form's line; what was typed is kept |

## Rules and edge cases

- **The phone** is an Egyptian mobile or, since 2026-12-26, a landline with its area code (`businessPhoneOf` in `@orvistra/templates`; the lengths and their source are beside it), written with 0 or +20 first and kept as `+20…`. A landline with no area code is refused, never guessed: a Giza number without its 02 reads as an Alexandria one. **WhatsApp** is a mobile only, read as the store's order number is (`phoneOf`), as a shopper's phone at checkout is. Both are shown in groups (`readableNumber`: `+20 2 2735 4433`) on the store's pages, the dashboard and a piece; links, search data, the brief and the export have the kept form. A short hotline (19xxx) is not taken: it has no `+20` form.
- **One WhatsApp on the contact page** (since 2026-12-26): while the details have a WhatsApp number, a channel of the brief that is WhatsApp too is left out beside it; with none, the channel's shows (`channelsBeside`).
- **The store's own order number** clears the store's kept pages when it changes, as a change of the details does (`StoreChanges`, written in the save and sent after it).
- **Email** is the one customers write to. It never defaults to the owner's sign-in email, and the sign-in email is never shown in its place.
- **The address is one, whole or absent**: a governorate and an area from the list the checkout uses (`placesOf`, `readAddress`; "Other" typed), a street, an optional landmark and an optional map link. Stored as the places' keys, named in each language when read, so a renamed place follows. A place that left the list makes the address unreadable for the public (shown as none) until it is picked again.
- **The map link** is an `https` link to a known map service (`mapsLinkOf`: Google Maps, its Egyptian address and its short links, Apple Maps, OpenStreetMap). The list is on purpose: the link is shown on a store's page under the platform's own words, so it may lead only where a map is; Google's own site also forwards anywhere, so only its `/maps` is taken. It is never fetched.
- **Hours** have the shape and the rules of a store's chat hours (`chatHoursSchema`, the `WeekHours` component): per weekday, up to two spans. A week with no day open is kept as none. They are public once a day has hours.
- **`showAddress` is off until the owner turns it on**, and cannot be on with no address (`showAddress: needs_address`).
- **Saving replaces the details whole**; a value left out or empty is cleared. Saving the same again writes nothing.
- **What each reader does:**

  | Reader | With the address shown | With the address private |
  | --- | --- | --- |
  | Put on a piece (`PutOn`, [ai-media.md](ai-media.md)) | `phone`: the number; `address`: one short line, the area and the governorate, in the piece's language. Never the street | `phone` as before; `address` is not offered and, asked for, is left off (`no_place`) |
  | The store's order number (`StoreOrderNumbers`, [checkout.md](commerce/checkout.md)) | the store's own number, else the business's WhatsApp | the same: the number is not part of the address |
  | The store's pages ([templates.md](sites/templates.md)) | the contact page: phone, WhatsApp, email, the whole address with "Open the map", the hours; the footer: phone, email, area and governorate | the same without anything of the address |
  | The home page's data for a search engine ([seo.md](sites/seo.md)) | `telephone`, `email`, `address` (a `PostalAddress`) on the `Organization` | `telephone`, `email`; no `address` |
  | The brief the team reads ([workspace-brief.md](workspace-brief.md)) | a "Contact" block: phone, WhatsApp, email, the address line, the map link, the hours | the block without the address and the map |
  | Order emails to a shopper ([orders.md](commerce/orders.md)) | replies go to the business's email, else to the owner as before | the same |

- **The Team chat states no contact detail that is not in the brief's Contact block**, given in the chat or read in the workspace (`CHAT_INSTRUCTIONS`). A private address is in none of them.
- **Permissions**: everyone in the workspace reads everything typed, the private address included (they work there); only the owner and admins change it. Another workspace, another account and a signed-out caller get `404` or `401` like any workspace route.
- **No flag.** The details are settings of the workspace, not a key feature: staff have no switch for them. Each reader keeps its own flag (`storefront`, `ai_media`, `workspace_brief` for the page).
- **Audit and logs**: `workspace.business_details_changed` on the workspace, with the names of what changed (`phone`, `whatsapp`, `email`, `address`, `hours`, `showAddress`) and the switch before and after. Never a number, an email or an address, in the audit or in a log (`business_details.saved`).
- **Retention**: `brief.business_details`, deleted with its workspace. The account's export has each workspace's details as typed (`businessDetails`, export version 6), the address included while private: it is the account's own data.
- **Arabic**: the dashboard's section and the store's fixed words are Egyptian Arabic; places are named in Arabic; the street and the landmark are shown as typed in both languages (one text, not two).
- **Sample stores** ([demo.md](sites/demo.md)) carry made-up details in the real shape (`demoContact`): one number that is no one's, an email on a domain kept for examples, an address shown, no map link.
- **Not built**: several addresses (branches); a short hotline; an "open now" mark on the store; anything for staff in the admin (nothing to monitor or control: staff see a change in the audit trail).

## Links

- Swagger operations: `businessDetails_get`, `businessDetails_save`
- Rules: `apps/api/src/modules/core/brief/domain/business-details-rules.ts`; what is shown: `packages/templates/src/kit/business.ts`
- Audit event `workspace.business_details_changed`; log event `business_details.saved`

## Code map

<!-- code-map
start: apps/api/src/modules/core/brief/domain/business-details.ts
files:
  apps/api/src/modules/core/brief/domain/business-details*.ts
  apps/api/src/modules/customer/brief/features/business-details/**
  apps/api/src/modules/core/sites/domain/store-order-numbers.ts
  apps/api/src/modules/core/sites/domain/store-contact-changes.ts
  apps/api/test/integration/business-details.int-spec.ts
  apps/dashboard/src/modules/brief/features/prepare/*business-details*
  apps/dashboard/e2e/business-details.spec.ts
  packages/templates/src/kit/business*.ts*
  apps/sites/e2e/business-details.spec.ts
uses:
  core/accounts: who is a member of the workspace, and with which role
  core/auth: the signed-in person who saves them
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/brief/domain/business-details.ts`. A business's details (docs/features/business-details.md): its phone, WhatsApp number, email, one address and hours, kept once per workspace.

**`apps/api/src/modules/core/brief/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `business-details-rules.ts` | The rules of a business's details (docs/features/business-details.md): what may be typed, how it is kept, and what of it is public. |  |
| `business-details.dto.ts` | A business's details as the API takes and answers them (docs/features/business-details.md). |  |
| `business-details.ts` | A business's details (docs/features/business-details.md): its phone, WhatsApp number, email, one address and hours, kept once per workspace. | `BusinessDetails` |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `store-contact-changes.ts` | A store's pages draw the business's contact from what they keep (docs/features/business-details.md): when the details change the pages are forgotten at once, so an address made private is gone from the store with the save, not when the kept page ends. |
| `store-order-numbers.ts` | The number a store takes orders on, on WhatsApp (docs/features/commerce/checkout.md, Order on WhatsApp): the one answer, for the checkout, an order's page, a custom page's chat block and what the team puts on a piece. |

**`apps/api/src/modules/customer/brief/features/`**

| File | What it is for |
| --- | --- |
| `business-details/business-details.controller.ts` | A workspace's business details (docs/features/business-details.md): how the business is reached and where it is. |

**`apps/dashboard/src/modules/brief/features/`**

| File | What it is for |
| --- | --- |
| `prepare/business-details.schema.ts` | The business details form's rules (docs/features/business-details.md). |
| `prepare/business-details.section.tsx` | How people reach the business (business-details.md): a locked summary until Edit, like the brief's sections, and one part of the page open at a time. Everyone in the workspace reads it; the owner and admins change it. |
| `prepare/use-business-details.ts` | The business's details as the API has them (business-details.md). |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `business-parts.tsx` | How the business is reached, drawn for a store's pages (docs/features/business-details.md): only what it lets the public know, as the platform handed it (`facts.contact`). |
| `business.ts` | How a business is reached and where it is (docs/features/business-details.md), as everything that shows it reads it: the API (which checks what is typed and decides what is public), the dashboard's form (which says what is wrong before sending) and a store's pages (which draw what they are handed). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | the signed-in person who saves them | `AuthenticatedUser`, `CurrentUser` |

**Tests**

- `apps/api/src/modules/core/brief/domain/business-details-rules.spec.ts`
- `apps/api/test/integration/business-details.int-spec.ts`
- `apps/dashboard/e2e/business-details.spec.ts`
- `apps/dashboard/src/modules/brief/features/prepare/business-details.schema.test.ts`
- `apps/dashboard/src/modules/brief/features/prepare/business-details.section.test.tsx`
- `apps/sites/e2e/business-details.spec.ts`
- `packages/templates/src/kit/business.test.ts`
<!-- /code-map -->
