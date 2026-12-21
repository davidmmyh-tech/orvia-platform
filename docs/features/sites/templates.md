# Templates and a store's site

**Status:** stage 5 of plan 10 built 2026-12-19: the first template, its stored settings and a complete site from the store's facts (5a), the editor ([editor.md](editor.md), 5b), and both languages, the hosted fonts, theme checks, the tab icon and share picture, social links, the announcement line and the policies (5c). Stage 24, a second template and choosing one, built 2026-12-21.
**Apps:** api, dashboard, sites (`@orvistra/templates`)
**Flag:** none of its own. A store's site is shown where the store is ([publishing.md](publishing.md), [preview.md](preview.md)).

## What it is

A store's pages are drawn by a template from two things: the template's own settings, which the store saves, and the store's facts, which are read where they already live. A store that has saved nothing is still a complete site.

## Flow

```mermaid
sequenceDiagram
  participant V as Visitor
  participant P as sites: proxy.ts
  participant N as sites: store page
  participant A as API
  V->>P: GET /ar/about on the store's host
  P->>P: which language? a page every store has? a picture? else "not found"
  P->>N: rewrite to /<slug>/<language>/about (or /<slug>/<language>/-/missing, with 404)
  N->>A: store/site (key, store id), kept under the store's tag
  A->>A: saved settings, brought forward, or the template's defaults
  A->>A: facts from the brief, the brand kit and the logo files
  A-->>N: template, settings, facts, the pictures its pages may show
  N->>N: read the settings again with its own copy of the template
  N-->>V: the template's page, inside the store's language and look
  V->>N: GET /media/<file id>
  N->>A: store/pictures/<file id>
  A-->>N: the bytes, only for a picture the pages show
```

## Rules

**The template model.**

- A template is a key, a version, a schema for its settings, the fields and groups an editor shows for them, a note per setting (what it is for and how to write it, for whoever fills it in, the team included) and its markup. All of it lives in `@orvistra/templates`: the API checks settings with it, the stores app draws pages with it, and the editor will build its form from it. Adding a template is adding a folder there and a line in `templates` and `views`; the API, the stores app, the editor and the fill action need no change.
- **The platform owns the pages and their addresses** (home, `/about`, `/contact`, `/policies/<returns|shipping|privacy|terms>`). A template supplies their markup and cannot add an address. A button or link in settings leads to one of these pages, or to an `https`, `mailto` or `tel` address; never free text in an `href`.
- **The platform owns the fixed words** a template shows (the menu, the policies' names, "not found"): `storefront.*` in `@orvistra/i18n`, in both languages. A template asks for one by key.
- **A template reads nothing but what it is handed**: settings, facts, the language, and functions for an address, a picture and a word. No request, no API, no state, no script. That is what lets the same markup be drawn in the browser while its owner edits (part 5b).
- Every text setting holds both languages. A text that is not written in the page's language shows the default language's (owner, 2026-12-19).

**The templates.**

| Key | Name | What it is |
| --- | --- | --- |
| `essential` | Essential | A full home page: an opening, products, highlights, the story, a closing. Every new store starts with it. |
| `shelf` | Shelf | Products first (owner, 2026-12-21): one line, a wide picture if there is one, then the categories and up to 12 products. The same pages, far fewer settings. |

- **What a template owes a store is checked for every one of them**, so a new one that misses something fails the build (`every-template.test.tsx`, `templates.test.ts`): a name and a summary in both languages; a field and a note for every setting; every page the platform lists, the catalog's and a custom one included, in both languages with one `h1`; the links, the buy form, the search and the filters; its custom page sheet styling every class the ready sections of any template use.
- **What works the same everywhere is the kit's** (`kit/`): the buy form, a product's choices, the filters, the search, the ways to reach the store, a custom page's live blocks and sheet, the look's fields and notes. A template is only its settings and its layout.
- A setting that means the same in two templates has the same path, kind and length in both (checked): that is what lets it be carried over.

**Changing template** (owner, 2026-12-21).

- The owner and admins change it from the website page, "Template"; everyone in the workspace can look. Every template is for every store: `choosableTemplates` (`site-rules.ts`) is the one place that says which a store may choose, for the day a template is made for one customer or paid for. That is not built.
- **Looking changes nothing.** The page shows the store's real preview in a frame and sends it the other template with the settings the store would have there, the way the editor sends what is typed. The preview draws any template it knows; the public store only ever draws its own.
- **The change is public at once** on a published store, after a confirmation that says so. No proposal and no waiting step.
- **Nothing is lost.** Each template keeps its own settings: going back finds the site as it was left. The announcement, social links, policies, search texts, products and custom pages are the store's and stay. A custom page keeps its layout and takes the new template's type and cards.
- **The first time in a template, what the person wrote goes along** (`carriedSettings`): a value they changed from the old template's default, where the new one has the same setting. The rest is the new template's own. After that nothing is carried.
- Refused while the Web designer is writing the site (`site_fill_running`) and while a proposal waits (`site_proposal_open`): both are for the template the store has. An editor left open on the old template is told to reload (`site_out_of_date`).
- It is audited (`store.template_changed`, the two keys) and logged under the same event.

**Languages** (owner, 2026-12-19).

- A store's pages exist in each of its languages. The default language is at the root of its address and the other under its code (`/ar/about`, or `/en/about` in a store whose default is Arabic). A picture and a call a page makes have one address, with no language.
- The default language's own code is not a second address: it is sent, permanently, to the address without it. That is also what keeps links working when a store changes its default language, which is allowed on a published store; the form says so before the change.
- A language the store does not have is the store's "not found".
- The proxy decides all of it from what the lookup says about the store (its default language and its languages), and always writes the language into the path inside the app. A page never works its language out from a segment alone: one that is not the store's is its default.
- Each page offers the same page in the other language (the header's link, and `hreflang` for a public store). A page that is not there leads to that language's home.

**What every store's site has, whatever its template** (owner, 2026-12-19).

- An announcement line above the header, links to the business's social pages, and four policies (returns, shipping, privacy, terms) written by the merchant. They are settings like any other in the editor (the `site` part of every template's schema, with the same fields in every template), but they are **stored with the store** (`stores.site_content`), not with a template's settings: changing template keeps them.
- A social link is an `https` address on a network from a fixed list. The editor offers links made from where the brief says the business is found; nothing is added until the merchant chooses it.
- **A store is not published while a policy is empty** in its default language (`policies_missing`, [publishing.md](publishing.md)). The other language shows the default one's until it is written. What a policy must say is the merchant's; the platform writes none of it.

**The look can always be read.**

- A text colour that does not stand out from the background (contrast under 4.5) is replaced on the page by one that does, and links use the text colour when the main colour is hard to see (under 3). The merchant's choice is kept as chosen.
- The template says so in the editor, under the colour, as a warning that refuses nothing (`checks` on a template).

**Fonts** (owner, 2026-12-19).

- A store chooses from the platform's list (`FONT_CHOICES`, the brand kit's own list): open-licence families that cover Arabic and Latin. The stores app serves their files itself, so a visit is told to nobody else. A browser fetches a family only on a page that uses it.
- A merchant's own font files wait for stage 10 ([later-decisions.md](../../later-decisions.md)).

**The tab's icon and the shared link's picture** are the brand kit's logo, served like any picture of the store. A store with no logo has neither. A public page also says its title, what the business sells and its other language's address to whoever its link is shared with; a preview says none of that.

**Settings are stored per template, whole.**

- One row per store and template (`store_template_settings`), as JSON with the schema version it was saved with. A store that goes back to a template finds its settings.
- Read through the schema every time: an older version is brought forward by the template's migrations, and whatever the schema does not know is dropped. Settings that cannot be read (broken, or from a newer version) show the template's defaults, are logged as `store.settings_unreadable` with no content, and are left as they are.
- The stores app reads the API's answer again with its own copy of the template. The two are deployed apart; a template or a version one side does not know yet is drawn with the defaults, never an error.

**Facts are never copied into the store.**

- The name and what the business sells come from the brief; the colours (the first of each role) and fonts from the brand kit; the logos from the workspace's files. They are read on every ask, so a change there shows on the site with nothing saved again.
- The look is resolved in one place (`resolveTheme`): the merchant's choice in the template's settings, else the brand kit, else a neutral. Nothing of Orvistra's brand is in a store's page.
- An empty text falls back to a fact (the opening's title to the store's name, its text to the brief's offer), so the first site reads as the business with no typing.

**Pictures use today's storage** (owner, 2026-12-19).

- A picture setting holds a workspace file's id, never an address. The site's answer lists the pictures its pages may show: the logos and the files its settings name that are still ready pictures of that workspace, with their sizes so a page keeps their place before they arrive.
- Only a listed picture is served, or one the store saved in a template it used before (the picker's preview shows it). Another file of the workspace, or another store naming the id in its own settings, gets 404.
- The stores app serves them under the store's own host (`/media/<file id>`), fetched from the API. Stage 10 changes where they are served from and nothing else.

**"Not found" is the store's own page** (owner, 2026-12-19).

- An address the store has no page at shows the template's "not found" page: the store's header and footer, its look and language, and the title and text the merchant wrote for it (the platform's words until they do), with a real 404.
- The proxy decides it, from the same list of pages, and sends every such address to one path inside the app, so the page is rendered and kept once per store and not once per made-up address. A call that is not a GET or a HEAD to nothing gets the bare 404.
- Where no store's page can be shown at all (no store at the address, a store that is not published, one whose plan ended, a preview link that does not work), the page is the platform's, in Orvistra's identity ([publishing.md](publishing.md)).

**The catalog's pages** are the platform's too: their addresses, and everything on them, prepared ([storefront-catalog.md](../commerce/storefront-catalog.md)). A template draws the `CatalogView` it is handed (lists, one product, and on every page whether the store shows products, the first 12 of them and its categories) and a formatted section through the platform's `RichTextView`. Essential's own part is one home section, "Our products": a title and a switch.

**The document.**

- Each language of a store is a document of its own, so `<html>` carries that page's language and direction.
- The platform's footer is added after the template's page, by the layout ([abuse-controls.md](abuse-controls.md)). In a preview it has no link: nothing is sent from one.
- In a preview every link and picture stays under the token.

## Routes

### Pages

| App | Path | Who | Otherwise |
| --- | --- | --- | --- |
| sites | `/`, `/about`, `/contact`, `/policies/<key>` on a store's host | anyone, when the store is public | the store's "not found" page (404) for any other path |
| sites | the same under `/<code>` for the store's other language | the same | 301 to the address without the code when it is the default language's. The store's "not found" (404) for a language it does not have |
| sites | the same under `preview.<stores domain>/<token>` | whoever holds the link | the same |
| sites | `/media/<file id>` on either | the same | 404: the store's pages show no such picture. 503: the API cannot be asked |

### API

| Endpoint | operationId | Who |
| --- | --- | --- |
| `GET /v1/workspaces/{id}/store/site/templates` | `store_siteTemplates` | anyone in the workspace |
| `PUT /v1/workspaces/{id}/store/site/templates/current` | `store_chooseTemplate` | the account's owner and admins |
| `GET /v1/storefront/store/site` | `storefront_storeSite` | the sites app (internal key, store id) |
| `GET /v1/storefront/store/pictures/{fileId}` | `storefront_storePicture` | the sites app (internal key, store id) |

## Later

- A published store that empties a policy stays public: the rule is checked when publishing ([later-decisions.md](../../later-decisions.md)).
- The share picture and the icons are made from the logo once the store is public ([pictures.md](pictures.md)); a share picture of the merchant's own choosing is in later-decisions.
- A picture asked for by its id (a preview, or a public store whose copies are not made yet) is kept by browsers and the network in front for a day. A public store's pictures are otherwise its public copies ([pictures.md](pictures.md)).
- Indexing stays off (`noindex`) until the stage that sets its rules.

## Tests

- `@orvistra/templates`: `templates.test.ts` (every setting has a field and a note, settings read back safely, pages, links, texts, the theme and its checks, the site content every template has), `every-template.test.tsx` (what every template owes a store), `kit/carry.test.ts` (what goes along to another template), `essential/view/view.test.tsx` (each page from facts alone, fallbacks, pictures, both languages and the way between them, the announcement, social links, policies, "not found", no markup from a merchant's text).
- API integration (`store-site.int-spec.ts`): defaults with nothing saved, facts from the brief and the brand kit as they are now, pictures only for the store that shows them, unreadable settings, the site content kept with the store, the internal key, deleted with the store. `store.int-spec.ts`: no publishing while a policy is empty, and the languages in what a host leads to.
- API integration (`site-templates.int-spec.ts`): the store in every template before a change, there and back with each one's settings, who may change it, a public store's pages drawn again, waiting for the Web designer. `store-site-fill.int-spec.ts`: the Web designer writes Shelf's settings.
- Dashboard: `templates.page.test.tsx` (every state, the preview told what to draw, the confirmation's words, refused, a member), and a step of `website.spec.ts`.
- Sites unit: `site.test.ts` (addresses by language, the other language's page, the icon and share picture), `store-routes.test.ts`, `request-path.test.ts` (the language of a path, the default's code sent on, the "not found" branch), `fonts.test.ts` (the hosted fonts are the API's list), `notice-page.test.ts`.
- Sites e2e: `site.spec.ts` (a branded store's pages and links, a store with nothing saved in Arabic, the store's own "not found" with 404, pictures refused, the preview's links, the platform's own pages), `languages.spec.ts` (each language at its address with its direction, the way between them, the default's code sent on, a language the store lacks, the preview's languages, the announcement, social links, a written policy, a font fetched from the store's own host), `shelf.spec.ts` (a store in Shelf: browse, cart, checkout, order, its other pages, Arabic on a phone), `live-preview.spec.ts` (another template drawn in the preview).

## Code map

<!-- code-map
start: packages/templates/src/index.ts
files:
  packages/templates/src/**
  !packages/templates/src/kit/changes*
  !packages/templates/src/kit/checkout*
  !packages/templates/src/kit/places-eg.ts
  !packages/templates/src/kit/visits.ts
  !packages/templates/src/kit/touch*
  !packages/templates/src/kit/time-zone.ts
  !packages/templates/src/kit/preview-messages.ts
  !packages/templates/src/kit/fill*
  !packages/templates/src/kit/custom-page-css.ts
  !packages/templates/src/kit/seo*
  !packages/templates/src/kit/catalog*
  !packages/templates/src/kit/rich-text-view.tsx
  !packages/templates/src/essential/view/catalog.tsx
  apps/api/src/modules/core/sites/domain/site.dto.ts
  apps/api/src/modules/core/sites/domain/site-rules.ts
  !packages/templates/src/kit/page-*
  !packages/templates/src/essential/custom-page.ts
  !packages/templates/src/essential/custom-sections.ts
  !packages/templates/src/essential/view/custom*
  !packages/templates/src/shelf/custom-page.ts
  apps/api/src/modules/core/sites/domain/site-content.ts
  apps/api/src/modules/core/sites/domain/site-templates*
  apps/api/src/modules/customer/site/features/site-templates/**
  apps/api/test/integration/site-templates.int-spec.ts
  apps/dashboard/src/modules/site/features/templates/**
  apps/dashboard/src/modules/site/template-messages.ts
  apps/api/src/modules/core/sites/domain/store-sites.ts
  apps/api/src/modules/storefront/store/features/store-site/**
  apps/api/test/integration/store-site.int-spec.ts
  apps/sites/lib/site.ts
  apps/sites/lib/site.test.ts
  apps/sites/lib/store-routes.ts
  apps/sites/lib/store-routes.test.ts
  apps/sites/lib/pictures.ts
  apps/sites/components/store-shell.tsx
  apps/sites/components/store-page.tsx
  apps/sites/app/fonts.ts
  apps/sites/lib/fonts.test.ts
  apps/sites/app/[store]/[lang]/[[...path]]/**
  apps/sites/app/[store]/media/**
  !apps/sites/app/[store]/media/[fileId]/[version]/**
  apps/sites/e2e/site.spec.ts
  apps/sites/e2e/languages.spec.ts
uses:
  core/accounts: who may look at the templates and who may change one
  core/auth: who changed it, for the record
  core/brief: the brand's name, what it sells and where it is found
  core/brand: the brand kit's colours and fonts
  core/files: the logos, and a picture's size and bytes
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `packages/templates/src/index.ts`. Store templates (plan 10, part B): each one's settings schema, editor fields and AI notes, and what the platform hands every template. No markup here: that is `@orvistra/templates/view`, which only the stores app loads.

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `site-content.ts` | A template's settings as they are stored and as they are used. |  |
| `site-rules.ts` | From what a store keeps to what its pages are drawn from (docs/features/sites/templates.md). Pure: no database. |  |
| `site-templates.dto.ts` | The templates a store may choose, as the dashboard shows them (docs/features/sites/templates.md, "Changing template"). |  |
| `site-templates.ts` | Choosing a store's template (docs/features/sites/templates.md, "Changing template"): what the store would look like in each, and the change. | `Store`, `StoreTemplateSettings` |
| `site.dto.ts` | A store's site as the stores app draws it (docs/features/sites/templates.md). |  |
| `store-sites.ts` | A store's site (docs/features/sites/templates.md): its template, that template's settings, and the store's facts. | `Store`, `StoreTemplateSettings` |

**`apps/api/src/modules/customer/site/features/`**

| File | What it is for |
| --- | --- |
| `site-templates/site-templates.controller.ts` | A store's template in the dashboard (docs/features/sites/templates.md, "Changing template"): anyone who can open the workspace sees the store in each; the account's owner and admins choose. |

**`apps/api/src/modules/storefront/store/features/`**

| File | What it is for |
| --- | --- |
| `store-site/store-site.controller.ts` | A store's site and its pictures, for the stores app to draw its pages (docs/features/sites/templates.md). |

**`apps/dashboard/src/modules/site/`**

| File | What it is for |
| --- | --- |
| `template-messages.ts` | Choosing the store's template (`template.*`). Each template's own name and summary are in `@orvistra/templates`. |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `templates/choose-template.dialog.tsx` | Changes the store's template after a confirmation that says who sees it at once. UI only; see useChooseTemplate. |
| `templates/templates.page.tsx` | The store's templates (sites/templates.md, "Changing template"): each one's name and whom it suits, and beside them the store itself drawn in the one being looked at. UI only; see use-templates. |
| `templates/use-templates.ts` | Choosing the store's template (sites/templates.md, "Changing template"). No markup. |

**`apps/sites/app/`**

| File | What it is for |
| --- | --- |
| `fonts.ts` | The fonts a store may choose (docs/features/sites/templates.md, "Fonts"): the platform's list, open-licence families that cover Arabic and Latin, served by this app and by nobody else. |

**`apps/sites/app/[store]/[lang]/[[...path]]/`**

| File | What it is for |
| --- | --- |
| `page.tsx` | Every page of a store that its template draws (docs/features/sites/templates.md), in the language of its address. |

**`apps/sites/app/[store]/media/[fileId]/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A picture on a store's page (docs/features/sites/templates.md). The store is the host's, from the segment only the proxy writes. |

**`apps/sites/components/`**

| File | What it is for |
| --- | --- |
| `store-page.tsx` | One page of a store, drawn by its template from what the store keeps. |
| `store-shell.tsx` | A store's document (docs/features/sites/templates.md): `<html>` in the store's own language and direction. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `pictures.ts` | One picture of a store, from the API (docs/features/sites/templates.md): the API serves only a picture the store's pages show, so asking by id reaches nothing else. |
| `site.ts` | A store's site, ready to draw. Each template's settings are its own shape, checked by its schema. |
| `store-routes.ts` | What answers this path of a store (docs/features/sites/templates.md), or null: "not found", decided here so the answer carries a real 404, the app's own routes (`/api/health`, `/api/revalidate`) included, which no store's host reaches. |

**`packages/templates/src/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Store templates (plan 10, part B): each one's settings schema, editor fields and AI notes, and what the platform hands every template. No markup here: that is `@orvistra/templates/view`, which only the stores app loads. |
| `test-catalog.ts` | A store's catalog as the templates' tests are handed it. |
| `view.ts` | Every template's markup, by its key. Only the stores app loads this: the API and the dashboard work with a template's settings and never its pages. |

**`packages/templates/src/essential/`**

| File | What it is for |
| --- | --- |
| `fields.ts` | How the editor shows each of Essential's settings: its label in English and Arabic, its input kind, its group and its order (the order here). Nothing about how a setting looks on the page. |
| `index.ts` | The first template (plan 10, stage 5): a clean storefront that takes its whole look from the merchant's own colours, fonts and logo. |
| `notes.ts` | What the fill action (plan 10, stage 6) is told about each of Essential's settings: what it is for, where its value comes from, and how it should read. One note per setting; a test fails when a setting has none. |
| `schema.ts` | "Essential": the settings of the first template, and nobody else's (plan 10, "The template model"). The shape, the bounds and the defaults of every setting; stored settings are checked against it on save. |

**`packages/templates/src/essential/view/`**

| File | What it is for |
| --- | --- |
| `chrome.tsx` | The line above the header, when the store shows one and has written it. |
| `home.tsx` | The home page: the opening, the highlights, the story and the closing. A section with nothing to say is left out. |
| `index.tsx` | Essential's markup for every page a store has so far: home, about, contact, the policies, "not found", and the catalog's (a list of products, one product), and a custom one. |
| `pages.tsx` | The store's own page for an address it has no page at: its header and footer around it, its words when it wrote any. |
| `parts.tsx` | The width Essential's pages keep. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `carry.ts` | The settings a store starts a template with when it comes from another one (docs/features/sites/templates.md, "Changing template"): the new template's defaults, and over them whatever the person made their own in the old one that has the same place in the new one (the same path and the same kind of field): the opening's title, the About text, a picture, a colour. |
| `facts.ts` | A picture a page may show: only what the API listed for this store can be asked for. |
| `fields.ts` | What the dashboard's editor needs to draw one setting (plan 10, stage 5, "The editor is generic"): the editor knows this fixed list of input kinds and nothing about any template. |
| `localized.ts` | A text setting of at most `max` characters in each language. |
| `pages.ts` | The page at a path inside a store, or null: the store then answers "not found" (404). |
| `parts.tsx` | Small pieces every template's pages are made of, in the store's own colours, fonts and corners. Markup only. |
| `rich-text.ts` | Formatted text a merchant writes (a product's sections): a checked tree, never HTML. |
| `site-content.ts` | Stored content as it is read now: what the schema does not take is the defaults, never an error. |
| `template.ts` | A template as the platform sees it (plan 10, "The template model"): its own settings, whose shape no other template shares, and what the editor and the fill action need to work with them without knowing the template. |
| `theme-fields.ts` | The look (`themeSchema`) as the editor shows it and as the fill action is told about it: the same settings in every template that takes the store's colours, fonts and corners. |
| `theme.ts` | The setting where the merchant chose one, else the brand kit's, else neutral. An accent nobody chose is the main colour. |
| `view-types.ts` | The store's fixed words a template shows (a menu's entries, a policy's name): the platform owns them, in its storefront catalog, so every template says them the same way in both languages. |

**`packages/templates/src/shelf/`**

| File | What it is for |
| --- | --- |
| `fields.ts` | How the editor shows each of Shelf's settings: its label in English and Arabic, its input kind, its group and its order (the order here). |
| `index.ts` | The second template (plan 10, stage 24): products first, for a shop that wants to sell and has little to say. |
| `notes.ts` | What the fill action is told about each of Shelf's settings: what it is for, where its value comes from, and how it should read. |
| `schema.ts` | "Shelf": the settings of the products-first template (docs/features/sites/templates.md). Few on purpose: the products are the page. |

**`packages/templates/src/shelf/view/`**

| File | What it is for |
| --- | --- |
| `catalog.tsx` | One product: a tall picture and, under it in the middle, its name and price. The whole card is its link. |
| `chrome.tsx` | The width Shelf's pages keep: wider than most, the products use it. |
| `index.tsx` | A custom page in Shelf's look: its live blocks are the store's own cards and buttons. |
| `pages.tsx` | The home page: one line, a wide picture where there is one, and the products. A store that shows none yet says how to reach it. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who may look at the templates and who may change one | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | who changed it, for the record | `AuthenticatedUser`, `CurrentUser` |
| `core/brand` | the brand kit's colours and fonts | `BrandKits`, `FONT_CHOICES` |
| `core/brief` | the brand's name, what it sells and where it is found | `Briefs` |
| `core/files` | the logos, and a picture's size and bytes | `Files` |

**Tests**

- `apps/api/test/integration/site-templates.int-spec.ts`
- `apps/api/test/integration/store-site.int-spec.ts`
- `apps/dashboard/src/modules/site/features/templates/templates.page.test.tsx`
- `apps/sites/e2e/languages.spec.ts`
- `apps/sites/e2e/site.spec.ts`
- `apps/sites/lib/fonts.test.ts`
- `apps/sites/lib/site.test.ts`
- `apps/sites/lib/store-routes.test.ts`
- `packages/templates/src/essential/view/view.test.tsx`
- `packages/templates/src/every-template.test.tsx`
- `packages/templates/src/kit/carry.test.ts`
- `packages/templates/src/kit/rich-text.test.ts`
- `packages/templates/src/templates.test.ts`
<!-- /code-map -->
