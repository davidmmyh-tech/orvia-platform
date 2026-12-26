# Websites and stores

A workspace can have a store: its own site on its own host, built in the dashboard and visited by shoppers. Built in stages (plan 10); this folder holds one file per part that exists.

| Part | Apps | Doc |
| --- | --- | --- |
| The request path: from a store's host to its page and its data | sites, api | [request-path.md](request-path.md) |
| The store: every workspace has one, its address, its state and who may publish | api, dashboard, admin | [store.md](store.md) |
| The preview: a link that shows the draft, for looking only | api, sites, dashboard | [preview.md](preview.md) |
| Publishing: public at once, what an address leads to in each state, the switch for all stores | api, sites, dashboard | [publishing.md](publishing.md) |
| Own domains: a store at its merchant's own domain, proved and connected with two DNS records | api, sites, dashboard, admin | [own-domains.md](own-domains.md) |
| Templates and a store's site: the template model, stored settings, facts from the brief and brand kit, pictures, the store's own "not found", the three templates and choosing one | api, dashboard, sites | [templates.md](templates.md) |
| The site's editor: every edit live at once, saved by field, the preview redrawn in place beside the form | api, dashboard, sites | [editor.md](editor.md) |
| The fill action: the Web designer drafts the site from the brief and the Designer makes its pictures, in one worker's run, for credits; on a public store what they made is a proposal to approve | api, dashboard | [fill.md](fill.md) |
| A public store's pictures: public copies in set sizes made by the worker, the logo's icons and share picture, served by the sites app from the storage's public folder | api, sites | [pictures.md](pictures.md) |
| Custom pages: a campaign's landing page or an extra page, made in a visual editor or written by the Web designer, made safe, kept as a draft and a live copy, drawn inside the store | api, dashboard, admin, sites | [custom-pages.md](custom-pages.md) |
| Custom designs: a merchant asks Orvistra's team for a design of their own, paid or with a free design; it is built as a private template only their account may choose | api, dashboard, admin, templates | [custom-designs.md](custom-designs.md) |
| For search engines: each page's title, description, one address and languages, the sitemap and robots.txt per host, who the store is on its home page; the brief's link set to the store's address on publish | sites, api, dashboard | [seo.md](seo.md) |
| The demo stores: each template shown live with its own sample store, opened from the landing; nothing acts | sites, landing | [demo.md](demo.md) |
| The abuse controls: suspension, visitors' reports, taking an address back, the footer no store can remove, the admin's list | api, sites, admin, dashboard | [abuse-controls.md](abuse-controls.md) |
| Messages and live chat: the contact form with its type, the chat bubble and its hours, the inbox across workspaces | api, sites, dashboard, admin | [messages.md](messages.md) |
| The first showing: how a few real merchants are shown their own site in the preview, and what they said (not run yet) | none (a note for the owner) | [first-showing.md](first-showing.md) |

## What every part keeps

- **One store never reads another's.** A storefront request acts for the one store the sites app resolved from the host. In the API that store is a `StoreScope`, made only by the storefront guard; every query on a store's rows filters with `inStore(scope)`. A store id is never read from a path, a query or a body.
- **The browser talks only to its own host.** A store's page calls routes on its own host, and the sites app sends them on to the API. There is no CORS list of merchants' origins.
- **A merchant's buyer is a "shopper"** in code and UI. `modules/customer` already means the dashboard's users.
- **`storefront` is a fourth caller group in the API** ([architecture.md](../../architecture.md)): reached only by the sites app with the internal key, never by a browser. It is not `public`.
- **Paying for a website** is a renewing line on the workspace ([billing/renewing-lines.md](../billing/renewing-lines.md)). Building is free; publishing is the paid switch.
- **The legal gate:** no real merchant's store is published, and the stores domain is not bought, before [legal-questions.md](../../legal-questions.md) 1.3 and 4.1 to 4.6 are answered. Until stores have a domain of their own they may answer under the brand's (`STORES_DOMAIN` = `ORVISTRA_DOMAIN`, decided 2026-12-22, `deploy/README.md`): the tunnel lists the brand's hosts before the stores' wildcard, and each of them is a reserved slug ([store.md](store.md)).
