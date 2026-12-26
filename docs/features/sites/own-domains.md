# Own domains

**Status:** built 2026-12-21 (plan 10, stage 23). Works with the simulator; the real service has not been tried yet (Before going live, below).
**Apps:** api (and its worker), sites, dashboard, admin
**Flag:** `own_domains`. Off: no person connects or checks a domain (`own_domains_closed`). Domains already live stay, and letting one go stays open. The worker does not read the flag: it goes on looking at every domain, one on its way included, so a domain asked for before the flag went off can still be proved, added at the service and go live.

## What it is

A store opens at a domain its merchant owns, like `www.theirbrand.com`. The merchant adds two DNS records where they bought the domain; Orvistra finds them by itself, gets the certificate and moves the store there. The address on the stores domain then leads to it.

## Flow

```mermaid
sequenceDiagram
  participant M as Merchant (dashboard)
  participant A as API and worker
  participant D as DNS
  participant C as Routing service
  participant V as Visitor
  participant P as sites: proxy.ts
  M->>A: PUT store/domain (theirbrand.com)
  A-->>M: www.theirbrand.com, a TXT and a CNAME to add
  M->>D: adds both at their domain company
  loop by itself, or "Check now"
    A->>D: is the TXT there?
    A->>C: add the hostname (only once proved)
    C-->>A: waiting, securing, or live
  end
  A->>A: live: caches cleared, the brief's link moved, the owner emailed
  V->>P: <slug>.<stores domain>/about
  P-->>V: 301 to www.theirbrand.com/about
  V->>P: www.theirbrand.com/about
  P->>A: stores/by-host (kept like a slug's answer)
  P-->>V: the store's page
```

## States

```mermaid
stateDiagram-v2
  [*] --> unproved: asked for
  unproved --> connecting: TXT found
  unproved --> [*]: 7 days, forgotten
  connecting --> live: visitors reach us with a certificate
  connecting --> stopped: 7 days, or the name is refused
  live --> connecting: two failed looks
  stopped --> connecting: "Check now"
```

## Rules

**The name** (`own-domain-rules.ts`)

- A whole pasted address is taken for its host. It must be under a domain people can register (the public suffix list, `tldts`), and never one of Orvistra's own.
- A bare domain means its `www`: most domain companies cannot point a bare domain by CNAME. The dashboard says how to forward the bare domain there (owner, 2026-12-20).
- A store has one hostname.

**Whose it is**

- A TXT record at `_orvistra.<domain>` holds a random value. One record proves a domain for every store of the account.
- Asking for a domain reserves nothing: two accounts may ask, and the first to prove it has it (a unique index on proved hostnames). The other is told so.
- It is free again once let go, once its store is deleted, or when staff take it away with a reason.

**Paying** (owner, 2026-12-20)

- Included or not is a switch of the package ([packages-and-prices.md](../billing/packages-and-prices.md)), fixed for a paid period. The free account has none.
- A plan that no longer includes it keeps the domain connected and unused: its visitors are sent (302) to the store's address on the stores domain. It is used again when a plan includes it.

**Where the store is**

- `StoreAddresses` is the one answer: the own hostname while it is live and the plan includes it, else the address on the stores domain. Order emails, the payment gateway's return address, the sitemap, `robots.txt` and each page's one address all read it.
- One address per store: any other host of the store's leads there with the same path. For good (301) to its own domain or a new slug; for now (302, never kept) from a domain not in use, since it may be used again.
- A shopper's cart and sign-in belong to the host, so moving a store to a domain empties open carts once.

**Looking** (every minute, `check-domains.processor.ts`)

- A domain on its way is looked at every 2 minutes for an hour, then every 15. A live one every 30 minutes.
- A live domain is given up only after a second failed look 2 minutes later: the store is back at its other address, and the owner is emailed.
- The owner is emailed three times at most, in their language: when the domain is live (`store_domain_live`), when a live one is lost (`store_domain_lost`) and when one is stopped after its days or a refusal (`store_domain_stopped`).
- DNS or the service not answering changes nothing.

**What costs money**

- The service charges for each hostname, so none is added before it is proved, and each is removed when it is stopped, let go or its store is deleted. The database queues the removal itself (a trigger), so a deleted workspace is covered.
- A removal is tried 20 times, then staff see it as stuck on the Stores page. A hostname proved again meanwhile is never removed.

## Routes

### Pages

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/$workspaceId/website` (card "Your domain") | members look; the owner and admins connect, check and remove | home, for a workspace the user cannot open; a notice with `sites` off ([store.md](store.md)) |
| admin | `/stores` ("Own domains" numbers, "Domain" on each store) | staff admins | editors are sent to the CMS |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/store/domain` | `store_domain` | a member |
| `PUT /v1/workspaces/{workspaceId}/store/domain` | `store_connectDomain` | owner, admins |
| `POST /v1/workspaces/{workspaceId}/store/domain/check` | `store_checkDomain` | owner, admins |
| `DELETE /v1/workspaces/{workspaceId}/store/domain` | `store_removeDomain` | owner, admins |
| `GET /v1/admin/stores/domain-numbers` | `stores_domainNumbers` | staff admins |
| `GET`, `PUT /v1/admin/stores/{storeId}/domain` | `stores_domain`, `stores_connectDomain` | staff admins |
| `POST /v1/admin/stores/{storeId}/domain/check`, `/remove` | `stores_checkDomain`, `stores_removeDomain` | staff admins |
| `GET /v1/storefront/stores/by-host/{hostname}` | `storefront_findStoreByHost` | the sites app (internal key) |

## Actions

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Connect | dashboard card | `store_connectDomain` | the button loads | the two records; under the field: not a domain, Orvistra's own, or `own_domain_taken`; `own_domains_closed`, `own_domain_not_in_plan` and `store_not_set_up` as the API's words |
| Check now | the card | `store_checkDomain` | the button loads | where it stands (a second ask within 10 seconds is answered with the last look); `own_domain_check_failed` when nothing could be asked; `own_domain_not_in_plan` when a stopped one is started again without the plan |
| Remove | the card, confirmed | `store_removeDomain` | the dialog cannot close | the form again |
| Connect, check, take away | admin, Domain dialog | `stores_*Domain` | the button loads | the same, with a reason for the audit record |

## Settings

| Where | Setting | For |
| --- | --- | --- |
| api | `STORE_DOMAINS_PROVIDER` | `cloudflare`, or empty: own domains are closed |
| api | `STORE_DOMAINS_PROVIDER_API_KEY`, `STORE_DOMAINS_PROVIDER_ZONE` | the service's token and zone |
| api | `STORE_DOMAINS_TARGET` | what merchants point their CNAME at |
| api | `STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED` | the simulator (with `SIMULATIONS_ENABLED`) |
| tunnel | `OWN_DOMAINS_FOR` | `production` or `staging`: whose sites app gets hostnames nobody listed |

## Monitoring

- Admin: domains by state, removals waiting and stuck.
- Logs: `store.domain_added`, `_proved`, `_live`, `_lost`, `_stopped`, `_removed`, `_not_looked`, `_not_removed`, and `store.domains_forgotten`.
- Audit: `store.domain_added` and `store.domain_removed`, with staff's reason.

## Before going live

- The real service's own pages do not say whether a tunnel may be its fallback origin, nor show one. Try it with one test domain before the flag is on (`deploy/README.md`).
- Prices as read in December 2026: 100 hostnames free, then $0.10 a month each.

## Tests

- API unit: `own-domain-rules.spec.ts`, both adapters against `store-domains.contract.ts`. API integration: `own-domains.int-spec.ts` (connect to live, who has it, one proof for an account, plan and flag, lost and stopped, the service away, deletion, staff).
- Sites unit: `host-rules.test.ts`, `request-path.test.ts` ("with a domain of its own"), `revalidate-rules.test.ts`, `seo.test.ts`.
- Sites e2e: `own-domains.spec.ts` (the store there, its other address leading there). Dashboard e2e: `website.spec.ts` (connect and remove).
- Dashboard: `own-domain.card.test.tsx`. Admin: `store-domain.dialog.test.tsx`.
- The tunnel's routes: `pnpm deploy:check`.

## Code map

<!-- code-map
start: apps/api/src/modules/core/sites/domain/own-domains.ts
files:
  apps/api/src/modules/core/sites/domain/own-domain*
  apps/api/src/modules/core/sites/domain/store-addresses.ts
  apps/api/src/modules/core/sites/jobs/check-domains.processor.ts
  apps/api/src/modules/customer/site/features/own-domain/**
  apps/api/src/modules/admin/sites/features/own-domains/**
  apps/api/src/infra/providers/store-domains/**
  apps/api/test/integration/own-domains.int-spec.ts
  apps/sites/e2e/own-domains.spec.ts
  apps/dashboard/src/modules/site/features/own-domain/**
  apps/dashboard/src/modules/site/own-domain-messages.ts
  apps/dashboard/src/modules/site/shared/own-domain.service.ts
  apps/admin/src/modules/sites/features/store-domain/**
  apps/admin/src/modules/sites/features/stores/domain-numbers.tsx
uses:
  core/entitlements: whether the plan includes an own domain
  core/flags: `own_domains` closes connecting and checking
  core/notifications: the emails to the owner
  core/accounts: who is a member of the workspace, and with which role
  core/auth: who the acting person is
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/sites/domain/own-domains.ts`. Stores at their merchant's own domain (docs/features/sites/own-domains.md).

**`apps/admin/src/modules/sites/features/`**

| File | What it is for |
| --- | --- |
| `store-domain/store-domain.dialog.tsx` | A store's own domain, for staff (sites/own-domains.md): where it stands and its records, connecting one for the owner, and taking it away. UI only; see useStoreDomain. |
| `store-domain/store-domain.schema.ts` | Pure rules, the same as the API's `StaffConnectDomainDto` and `StaffRemoveDomainDto`. Whether it is a domain is the API's to say. |
| `store-domain/use-store-domain.ts` | A store's own domain, for staff: read while the dialog is open. Connecting and removing change where the public finds the store, so they wait for the API (not optimistic). |
| `stores/domain-numbers.tsx` | Stores at their merchants' own domains (sites/own-domains.md). A hostname that could not be taken off the routing service costs money until a person removes it there. |

**`apps/api/src/infra/providers/store-domains/`**

| File | What it is for |
| --- | --- |
| `dns-records.ts` | The two questions own domains ask DNS. Answers are lowercase, without the final dot. |
| `store-domains.port.ts` | A merchant's own hostname for their store (docs/features/sites/own-domains.md), in our words: reading the DNS records that prove a domain, and the service that routes a hostname to our servers with a certificate. |
| `store-domains.registry.ts` | Builds the service `STORE_DOMAINS_PROVIDER` names. To add one: an adapter that passes the contract tests, its name in STORE_DOMAIN_ADAPTER_NAMES and a case here. |

**`apps/api/src/infra/providers/store-domains/adapters/`**

| File | What it is for |
| --- | --- |
| `cloudflare.adapter.ts` | Cloudflare for SaaS over its HTTP API (https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/). The only file that talks to it. |
| `simulated-store-domains.adapter.ts` | Pretend DNS and routing: asks nobody and connects at once. |

**`apps/api/src/infra/providers/store-domains/contract/`**

| File | What it is for |
| --- | --- |
| `store-domains.contract.ts` | One suite every store domains adapter passes (docs/features/sites/own-domains.md). |

**`apps/api/src/modules/admin/sites/features/`**

| File | What it is for |
| --- | --- |
| `own-domains/own-domains.controller.ts` | Stores' own domains, for staff (docs/features/sites/own-domains.md): the numbers, and doing for a merchant what they cannot do themselves. Staff admins. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `own-domain-rules.ts` | A merchant's own domain, decided with no database and no clock of its own (docs/features/sites/own-domains.md): what a person may type, the records they add, when a domain is looked at again, and what a check's answer means. |  |
| `own-domain.dto.ts` | A store at its merchant's own domain, as the dashboard and staff see it (docs/features/sites/own-domains.md). |  |
| `own-domains.ts` | Stores at their merchant's own domain (docs/features/sites/own-domains.md). | `StoreDomain`, `StoreDomainRemoval` |
| `store-addresses.ts` | The one answer to "what is this store's address": its own domain while that is live and the plan includes one (docs/features/sites/own-domains.md), else its address on the stores domain. |  |

**`apps/api/src/modules/core/sites/jobs/`**

| File | What it is for |
| --- | --- |
| `check-domains.processor.ts` | Every minute: own domains whose time to be looked at came, and hostnames to take off the service (docs/features/sites/own-domains.md). One round at a time. |

**`apps/api/src/modules/customer/site/features/`**

| File | What it is for |
| --- | --- |
| `own-domain/own-domain.controller.ts` | A store at its merchant's own domain (docs/features/sites/own-domains.md). Members see it; the owner and admins connect it and let it go. |

**`apps/dashboard/src/modules/site/`**

| File | What it is for |
| --- | --- |
| `own-domain-messages.ts` | Strings of a store's own domain (`domain.*`, sites/own-domains.md). |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `own-domain/domain-records.tsx` | The records to add at the domain company, each with what the last look found. UI only. |
| `own-domain/own-domain.card.tsx` | The store at its merchant's own domain (sites/own-domains.md): connecting one, the records to add and where it stands. `canEdit`: the owner and admins. |
| `own-domain/own-domain.schema.ts` | The own domain form's rules, and what its card says. Pure. |
| `own-domain/remove-domain.dialog.tsx` | Lets the domain go after a confirmation. The card changes when it is done. |
| `own-domain/use-own-domain.ts` | The own domain card's data and actions (sites/own-domains.md). No markup. |

**`apps/dashboard/src/modules/site/shared/`**

| File | What it is for |
| --- | --- |
| `own-domain.service.ts` | API calls for a store's own domain (sites/own-domains.md). Every one answers how it stands now. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/entitlements` | whether the plan includes an own domain | `Entitlements` |
| `core/flags` | `own_domains` closes connecting and checking | `FeatureFlags` |
| `core/notifications` | the emails to the owner | `Notifications` |

**Tests**

- `apps/admin/src/modules/sites/features/store-domain/store-domain.dialog.test.tsx`
- `apps/api/src/infra/providers/store-domains/adapters/cloudflare.adapter.spec.ts`
- `apps/api/src/infra/providers/store-domains/adapters/simulated-store-domains.adapter.spec.ts`
- `apps/api/src/modules/core/sites/domain/own-domain-rules.spec.ts`
- `apps/api/test/integration/own-domains.int-spec.ts`
- `apps/dashboard/src/modules/site/features/own-domain/own-domain.card.test.tsx`
- `apps/sites/e2e/own-domains.spec.ts`
<!-- /code-map -->
