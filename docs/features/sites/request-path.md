# The request path

**Status:** built 2026-12-18 (plan 10, stage 1). What a store's pages are is [templates.md](templates.md). What a host leads to by the store's state is [publishing.md](publishing.md).
**Apps:** sites, api
**Flag:** none. The path carries nothing until stores exist (the `sites` flag, with the store itself).

## What it is

Every store answers on its own host, `<slug>.<stores domain>`. This part is how a request for that host reaches that store's page and that store's data, and can reach no other store's.

- `apps/sites` is a Next server of its own, apart from the landing: other traffic, other caching, and a different security domain (anyone can make up a host).
- It knows nothing about stores but what the API tells it. It calls the API on the internal network, under `/v1/storefront`, with a key.

## Flow

```mermaid
sequenceDiagram
  participant B as Shopper's browser
  participant P as sites: proxy.ts
  participant C as Cache Redis
  participant N as sites: page or route
  participant A as API: /v1/storefront
  B->>P: GET https://test-store-1.<stores domain>/…
  P->>P: slug from the host, or 404 before any lookup
  P->>C: sites:host:<slug>
  alt not remembered
    P->>A: stores/by-slug/<slug> (key)
    A-->>P: store id, or store_not_found
    P->>C: remember for HOST_CACHE_SECONDS
  end
  P->>N: rewrite to /<slug>/…, internal headers removed
  N->>A: store (key, store id, shopper's IP on a shopper's call)
  A->>A: guard: key, then StoreScope from the id
  A-->>N: that store's data
  N-->>B: the page (cached per store) or the answer
```

## Rules

**The host decides, and only the host.**

- The proxy takes the slug from the `Host` header and always rewrites to `/<slug>/…` (a page to `/<slug>/<language>/…`: which language a path is in is [templates.md](templates.md), "Languages"). A path that names another store stays under the host's own store and finds nothing. The store's segment never shows in the address.
- A host that is not `<slug>.<stores domain>`, or whose first label is not a slug (a DNS label: lowercase letters, digits, single hyphens, 63 at most), gets 404 with no lookup. The shape is checked in the sites app as a filter and decided by the API (`slug-rules.ts`); the database checks it too.
- Only a store that was published at least once is found ([store.md](store.md)): a draft's address answers 404 like a slug no store has.
- Tracking parameters (`utm_*`, `fbclid`, `gclid` and the like) are removed before the page is looked up, so every such link shares one cached page.
- Locally the stores domain is `localhost`: a store is `http://<slug>.localhost:3001` (owner, 2026-12-18). The domain is one setting, `STORES_DOMAIN`, never written in code.
- Until stores have a domain of their own, `STORES_DOMAIN` may be the brand's (decided 2026-12-22, `deploy/README.md`): a store then answers at `<slug>.<brand's domain>` beside `app.`, `api.` and `admin.`. The tunnel lists those hosts before the stores' wildcard, so the sites app never sees them, and each is a reserved slug ([store.md](store.md)).
- A host that is not on the stores domain at all may be a merchant's own domain: it is looked up by its whole name (`by-host`, [own-domains.md](own-domains.md)). The two fixed hosts `preview.` and `demo.` are no store's ([preview.md](preview.md), [demo.md](demo.md)).

**The lookup.**

- What a slug leads to (a store, a store that is unavailable, or a store's new address) is asked on every request, so it is kept in the cache Redis for `HOST_CACHE_SECONDS`, and forgotten at once when the API says the store changed ([publishing.md](publishing.md)). The cache may be away or lose the key: the API is asked.
- Slugs no store has are kept **in the process**, in a bounded list (`UnknownHosts`): the wildcard makes every made-up subdomain a host, and a flood of them must reach neither the API nor the cache instance, where rate-limit windows live.
- When the API cannot be asked and the host is not remembered, the answer is **503 with `Retry-After`**, never 404: a store that exists must not look gone.

**The key.**

- Every `/v1/storefront/*` route needs `x-orvistra-internal-key` (`StorefrontGuard`, deny by default). Without it the answer is `unauthorized`, whatever else is sent; a customer's or staff's session opens nothing there, and the key opens no other route.
- Two keys are valid at once (`STOREFRONT_INTERNAL_KEY`, `STOREFRONT_INTERNAL_KEY_PREVIOUS`), so the key is changed one side at a time. With no key set, every storefront route is refused.
- The public API host refuses `/v1/storefront*` at the tunnel (`deploy/tunnel/render.sh`): only the internal network reaches them. The internal key guards them either way.
- The proxy removes from every visitor's request each header only this app may write (`INTERNAL_HEADERS` in `storefront-api.ts`): `x-orvistra-internal-key`, `x-orvistra-store-id`, `x-orvistra-shopper-ip`, `x-orvistra-placed`, and the ones that carry a shopper's cart, chat, session and source (`x-orvistra-cart`, `-chat`, `-shopper`, `-touch`), which are read from the store's own cookies instead.

**The store and the shopper.**

- The store id travels in `x-orvistra-store-id` and the shopper's address in `x-orvistra-shopper-ip`: their own headers, read only next to a valid key, never mixed with the `X-Forwarded-For` hop the API trusts for its other routes.
- A valid key with a missing, malformed or unknown store id is `store_not_found` (404). Only finding a store is called without one (`@WithoutStore()`): by its slug, by a merchant's own hostname, or by a preview token.
- The guard turns the id into a `StoreScope`. A controller takes it with `@CurrentStore()` and core filters with `inStore(scope)`: there is no other way to name a store.
- **Rate limits** on storefront routes count per store and shopper (in the cache Redis), never per the sites app's own address. A call with no shopper's address is a page being rendered for the cache: it is not limited, because a limit there would cache a broken page. Without a valid key the forwarded address is not read.
- The sites app reads the shopper's address from `X-Forwarded-For`, counting back `TRUST_PROXY` proxies (1 on the server: Cloudflare writes the visitor's address last, and only the tunnel reaches the app); an entry further left is the client's own claim.

**Pages and the forward path.**

- A store's page is rendered at its first visit and cached per store, with the tag `store:<id>` and a time limit (`PAGE_CACHE_SECONDS`), so a lost revalidation heals by itself. Everything a page's render calls must itself be cacheable: one call that is not stops the page being cached.
- **The catalog's pages are placed apart** (`/-/catalog/…` inside the app, never an address): they read the address's parameters and are drawn for each visit from kept answers ([storefront-catalog.md](../commerce/storefront-catalog.md)). The proxy cannot know whether a product exists, so the page itself answers "not found"; that page is told no address, and reads the store and the language from `x-orvistra-placed`, which only the proxy writes.
- A page's browser calls only its own host (`/api/…`); `forward` sends the call on with the key, the store and the shopper's address, and answers what the API answered, never cached.
- A changing call must carry an `Origin` equal to the host it was sent to, or it is refused (`forbidden`) before the API is asked. Cookies, when they come, are host-only and `SameSite=Lax`.
- What is listed by search engines is [seo.md](seo.md): a public store's pages only where `STORES_INDEXABLE=true`, and the layout's default is `noindex` for anything that does not say otherwise. The pages a refused host should see, and the status-code rules for search, are in [publishing.md](publishing.md). On the server the app is the `sites` service, reached through the tunnel's wildcard route (`deploy/README.md`, Stores); `GET /api/health` is its container's health check, served like `/api/revalidate` only on a host that is no store's.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| sites | `https://<slug>.<stores domain>/` | anyone | 404: not a store's host, or no store has the slug. 503: the lookup is down |
| sites | `https://preview.<stores domain>/<token>/` | whoever holds the link ([preview.md](preview.md)) | 404, 403, 429, 503 |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/storefront/stores/by-slug/{slug}` | `storefront_findStoreBySlug` | the sites app (internal key) |
| `GET /v1/storefront/stores/by-host/{hostname}` | `storefront_findStoreByHost` | the sites app (internal key), for a host not on the stores domain ([own-domains.md](own-domains.md)) |
| `GET /v1/storefront/store` | `storefront_currentStore` | the sites app (internal key and store id) |
| sites: `GET /api/store` on a store's host | (forwards to `storefront_currentStore`) | anyone, limited per store and shopper |

## Actions

None of its own: what a visitor does on a store's page belongs to that page's doc.

| Action | Where | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Open a store | its host | the page; `GET /api/store` from the page | the browser's own loading | the store's page; 404 or 503 as above; `rate_limited` on `/api/store` |

## Settings

| Where | Setting | For |
| --- | --- | --- |
| api | `STOREFRONT_INTERNAL_KEY`, `STOREFRONT_INTERNAL_KEY_PREVIOUS` | the key and the one before it |
| sites | `STORES_DOMAIN`, `API_INTERNAL_URL`, `STOREFRONT_INTERNAL_KEY`, `CACHE_REDIS_URL`, `TRUST_PROXY` | checked once at start (`instrumentation.ts`); a wrong one stops the server |
| sites | `EDITOR_ORIGINS`, `STORES_INDEXABLE`, `PUBLIC_FILES_DIR`, `REALTIME_URL` | checked the same way; what each is for is in [preview.md](preview.md), [seo.md](seo.md), [pictures.md](pictures.md) and [messages.md](messages.md) |

## Tests

- API integration (`storefront-access.int-spec.ts`): the key, the previous key, no other route opened, the store a request acts for, the database's own checks, the limits per store and shopper.
- Sites unit (Vitest, `lib/*.test.ts`): hosts and slugs, the lookup with the cache or the API away, the proxy's decision (404, 503), the shopper's address, the origin check, the settings.
- Sites e2e (Playwright, `apps/sites/e2e`): its own API (:4120), sites server (:3101), database (`orvia_sites_e2e`) and Redis db 15. A browser reaches stores at `<slug>.localhost:3101`; other hosts are sent in the `Host` header.

## Code map

<!-- code-map
start: apps/sites/proxy.ts
files:
  apps/sites/**
  !apps/sites/lib/preview*
  !apps/sites/app/preview/**
  !apps/sites/e2e/preview.spec.ts
  !apps/sites/e2e/publishing.spec.ts
  !apps/sites/lib/notice-page*
  !apps/sites/lib/revalidate-rules*
  !apps/sites/app/api/revalidate/**
  !apps/sites/app/[store]/[lang]/layout.tsx
  !apps/sites/app/[store]/[lang]/report/**
  !apps/sites/app/[store]/api/reports/**
  !apps/sites/app/[store]/api/messages/**
  !apps/sites/components/contact-form-for.tsx
  !apps/sites/app/[store]/api/chat/**
  !apps/sites/components/chat-bubble*
  !apps/sites/lib/chat-rules*
  !apps/sites/lib/use-store-chat.ts
  !apps/sites/components/store-footer.tsx
  !apps/sites/components/report-form.tsx
  !apps/sites/lib/report-rules*
  !apps/sites/lib/storefront-text.ts
  !apps/sites/lib/visit*
  !apps/sites/lib/touch-rules*
  !apps/sites/e2e/tracked-links.spec.ts
  !apps/sites/e2e/abuse.spec.ts
  !apps/sites/app/[store]/[lang]/account/**
  !apps/sites/app/[store]/api/account/**
  !apps/sites/lib/account-rules*
  !apps/sites/e2e/account.spec.ts
  !apps/sites/lib/site.ts
  !apps/sites/lib/site.test.ts
  !apps/sites/lib/store-routes*
  !apps/sites/lib/pictures.ts
  !apps/sites/lib/picture-addresses*
  !apps/sites/lib/public-file*
  !apps/sites/components/store-shell.tsx
  !apps/sites/components/store-page.tsx
  !apps/sites/components/live-preview.tsx
  !apps/sites/components/store-root.tsx
  !apps/sites/e2e/live-preview.spec.ts
  !apps/sites/app/[store]/[lang]/[[...path]]/**
  !apps/sites/app/[store]/[lang]/-/catalog/**
  !apps/sites/lib/catalog-*
  !apps/sites/lib/custom-page*
  !apps/sites/e2e/custom-pages.spec.ts
  !apps/sites/components/copy-links.tsx
  !apps/sites/e2e/catalog.spec.ts
  !apps/sites/lib/cart*
  !apps/sites/app/[store]/api/cart/**
  !apps/sites/app/[store]/api/orders/**
  !apps/sites/app/[store]/[lang]/cart/**
  !apps/sites/app/[store]/[lang]/checkout/**
  !apps/sites/app/[store]/[lang]/order/**
  !apps/sites/components/checkout-form.tsx
  !apps/sites/e2e/checkout.spec.ts
  !apps/sites/app/fonts.ts
  !apps/sites/lib/fonts.test.ts
  !apps/sites/e2e/languages.spec.ts
  !apps/sites/app/[store]/media/**
  !apps/sites/e2e/site.spec.ts
  !apps/sites/lib/seo*
  !apps/sites/app/[store]/sitemap.xml/**
  !apps/sites/app/[store]/robots.txt/**
  !apps/sites/e2e/seo.spec.ts
  !apps/sites/lib/demo*
  !apps/sites/lib/demo/**
  !apps/sites/app/demo/**
  !apps/sites/components/demo-banner.tsx
  !apps/sites/scripts/template-thumbnails.mjs
  !apps/sites/components/cart-view.tsx
  !apps/sites/components/checkout-view.tsx
  !apps/api/src/modules/storefront/store/features/store-site/**
  !apps/api/src/modules/storefront/store/features/report-store/**
  !apps/api/src/modules/storefront/inbox/**
  !apps/api/src/modules/storefront/store/features/find-by-preview/**
  apps/api/src/modules/core/sites/domain/store-scope.ts
  apps/api/src/modules/storefront/**
  !apps/api/src/modules/storefront/catalog/**
  !apps/api/src/modules/storefront/checkout/**
  !apps/api/src/modules/storefront/pages/**
  !apps/api/src/modules/storefront/account/**
  apps/api/src/common/security/internal-key.ts
  apps/api/test/integration/storefront-access.int-spec.ts
uses:
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/sites/proxy.ts`. Every request starts here (docs/features/sites/request-path.md): the host says which store it is for, and the request is rewritten to that store's pages at `/<slug>/…`.

**`apps/api/src/common/security/`**

| File | What it is for |
| --- | --- |
| `internal-key.ts` | True when the given key is one of the valid ones. Compared in constant time, whatever their lengths. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `store-scope.ts` | The one store a storefront request acts for (plan 10 shared rules, "One store never reads another's"). |

**`apps/api/src/modules/storefront/`**

| File | What it is for |
| --- | --- |
| `storefront.module.ts` | What a store's visitor reaches, under /v1/storefront. Not public: only the sites app calls these, with the internal key, on the internal network (docs/architecture.md). |

**`apps/api/src/modules/storefront/access/`**

| File | What it is for |
| --- | --- |
| `access.module.ts` | Public surface for the storefront's other modules (they import only this file). |

**`apps/api/src/modules/storefront/access/domain/`**

| File | What it is for |
| --- | --- |
| `access.events.ts` | Log event names for the storefront's guard (backend-logging skill). The key itself is never logged. |
| `decorators.ts` | Marks a storefront route that is called before a store is known: finding the store a host belongs to. Every other storefront route is refused without a store that exists. |
| `storefront-request.ts` | What the guard leaves on a storefront request. `scope` is null only on a @WithoutStore() route. |
| `storefront.guard.ts` | Global guard: every route under /v1/storefront needs the internal key, and a store that exists unless it is @WithoutStore(). |

**`apps/api/src/modules/storefront/store/`**

| File | What it is for |
| --- | --- |
| `store.module.ts` | Finding a store by its host and reading the request's own store (docs/features/sites/request-path.md). |

**`apps/api/src/modules/storefront/store/features/`**

| File | What it is for |
| --- | --- |
| `current-store/current-store.controller.ts` | The store a request acts for (docs/features/sites/request-path.md): what a store's page starts from. |
| `find-by-slug/find-by-slug.controller.ts` | Which store a host belongs to (docs/features/sites/request-path.md). The sites app asks once per host and remembers the answer; called before a store is known, so it carries no store id. |

**`apps/sites/`**

| File | What it is for |
| --- | --- |
| `eslint.config.mjs` | Lint for the sites app: the same rules as the landing (no browser-native pickers included). |
| `instrumentation-node.ts` | The start-up check, on the Node.js server only (see `instrumentation.ts`): a bad setting is said and the server stops. |
| `instrumentation.ts` | Runs once when the server starts, before it takes a request: with a setting missing or wrong the server says which and stops, instead of failing for the first visitor. |
| `next.config.ts` | Every store's pages (docs/features/sites/request-path.md): a Next server (`output: "standalone"`), run in Docker on the VPS behind the tunnel (deploy/tunnel), apart from the landing. |
| `playwright.config.ts` | Building comes first in a server's start, so it needs longer than Playwright's 60s default. |
| `postcss.config.mjs` | Tailwind for the stores app: the classes the templates and the platform's own parts use (app/globals.css). |
| `proxy.ts` | Every request starts here (docs/features/sites/request-path.md): the host says which store it is for, and the request is rewritten to that store's pages at `/<slug>/…`. |
| `vitest.config.ts` | The rules of the request path, on their own: no Next server, no API, no Redis. |

**`apps/sites/app/[store]/api/product/`**

| File | What it is for |
| --- | --- |
| `route.ts` | One product's choices, for a card's dialog in the browser (docs/features/commerce/storefront-catalog.md). |

**`apps/sites/app/[store]/api/products/`**

| File | What it is for |
| --- | --- |
| `route.ts` | One of the store's lists, for its own page in the browser (docs/features/commerce/storefront-catalog.md). |

**`apps/sites/app/[store]/api/store/`**

| File | What it is for |
| --- | --- |
| `route.ts` | The store a shopper's browser is in, asked by the store's own page: the first call on the forward path. |

**`apps/sites/app/api/health/`**

| File | What it is for |
| --- | --- |
| `route.ts` | For the container health check: the server is up. Reads no store and calls no API, so it answers while the API is down. |

**`apps/sites/components/`**

| File | What it is for |
| --- | --- |
| `live-list.tsx` | A list page (the whole store, a category, a search) once it is in the browser (docs/features/commerce/storefront-catalog.md, "Lists in the browser"). |
| `navigation-progress.tsx` | The thin bar at the top of every store's page while the next one is on its way (an in-place move, or a list asked again in the browser): the platform's, the same in every template, in the store's own colour (`--s-link`: its main colour where it reads on the background, else its text), with a soft glow of it. |
| `platform-frame.tsx` | One of the platform's own pages (the cart, the checkout, a shopper's account, an order) inside the store's template: its header with the menu, the search and the cart, then the page, then its footer, as on every other page of the store (docs/features/sites/templates.md). |
| `query-provider.tsx` | Where a store's page keeps what it asked its own host (TanStack Query): one per visit, made in the browser, so nothing one shopper asked is ever handed to another. |
| `soft-navigation.tsx` | Opens the store's own pages in place (docs/features/commerce/storefront-catalog.md, "In place"): a link or a search or filter form of this store is followed by the app's router, with no full reload, and a filter or a sort keeps the reader where they are. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `cache.ts` | The cache instance (CLAUDE.md: it may lose any key), or null when none is set. |
| `forward.ts` | Sends a shopper's call on to the API (docs/features/sites/request-path.md): a store's page only ever talks to its own host, and this is the other half of that. |
| `host-rules.ts` | From a request's host to its store's slug, and the address the store's pages live at inside the app. Pure: no settings, no lookups (docs/features/sites/request-path.md). |
| `live-list-route.ts` | One of a store's lists for its own page in the browser (docs/features/commerce/storefront-catalog.md, "Lists in the browser"): the same reading as the page's (\`readList\`), from the same kept answers, as JSON. |
| `live-list-rules.ts` | A store's lists in the browser (docs/features/commerce/storefront-catalog.md, "Lists in the browser"): which list an address is, how it is asked of the store's own host, and the key TanStack Query keeps its answer under. |
| `live-pick-route.ts` | One product's choices for a card's dialog (docs/features/commerce/storefront-catalog.md, "Added from a card"), as JSON. Kept a short while by the browser; never by anything shared in front of it. |
| `page-data.ts` | The store a page is rendered for, from the `[store]` segment the proxy wrote. Null when no store has the slug. |
| `request-path.ts` | What a visitor is told to wait when the lookup is down. |
| `settings-rules.ts` | The sites app's settings, read from the environment and checked once (docs/features/sites/request-path.md). Pure: the caller passes the environment. |
| `settings.ts` | The app's settings. Refuses to go on with any of them missing or wrong; `instrumentation.ts` asks at start, so a bad setting stops the server instead of the first visitor. |
| `shopper-request.ts` | Two questions about a shopper's request, answered from its headers alone (docs/features/sites/request-path.md): which address it came from, and whether a changing request was sent by the store's own page. |
| `soft-navigation-rules.ts` | Which of a store's own links and forms open in place (docs/features/commerce/storefront-catalog.md, "In place"): the browser's own way stays underneath, so a page with no script still works. Pure. |
| `store-lookup.ts` | A store's languages as an answer gave them, or null when it is not such an answer. The default one is always among them. |
| `storefront-api.ts` | The one way this app talks to the API: /v1/storefront/* on the internal network, with the internal key (docs/features/sites/request-path.md). |
| `stores.ts` | Forgets what these names lead to (a store was published, unpublished or moved). |
| `unknown-hosts.ts` | Slugs that were asked for and belong to no store, remembered for a short while in this process. |

**Tests**

- `apps/api/test/integration/storefront-access.int-spec.ts`
- `apps/sites/e2e/bazaar.spec.ts`
- `apps/sites/e2e/business-details.spec.ts`
- `apps/sites/e2e/env.ts`
- `apps/sites/e2e/global-setup.ts`
- `apps/sites/e2e/messages.spec.ts`
- `apps/sites/e2e/own-domains.spec.ts`
- `apps/sites/e2e/request-path.spec.ts`
- `apps/sites/e2e/showcase.spec.ts`
- `apps/sites/lib/host-rules.test.ts`
- `apps/sites/lib/live-list-rules.test.ts`
- `apps/sites/lib/pictures.test.ts`
- `apps/sites/lib/request-path.test.ts`
- `apps/sites/lib/settings-rules.test.ts`
- `apps/sites/lib/shopper-request.test.ts`
- `apps/sites/lib/soft-navigation-rules.test.ts`
- `apps/sites/lib/store-lookup.test.ts`
- `apps/sites/lib/unknown-hosts.test.ts`
<!-- /code-map -->
