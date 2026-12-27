# Templates and a store's site

**Status:** stage 5 of plan 10 built 2026-12-19: the first template, its stored settings and a complete site from the store's facts (5a), the editor ([editor.md](editor.md), 5b), and both languages, the hosted fonts, theme checks, the tab icon and share picture, social links, the announcement line and the policies (5c). Stage 24, a second template and choosing one, built 2026-12-21. Since 2026-12-22 the templates are Essential, Showcase (it replaced Shelf) and Horizon, and a template says which store features it uses (`uses`); since 2026-12-23 it says its look (`look`).
**Apps:** api, dashboard, sites (`@orvistra/templates`)
**Flag:** none of its own. A store's site is shown where the store is ([publishing.md](publishing.md), [preview.md](preview.md)). Each template is also shown live with its own sample store ([demo.md](demo.md)).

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

- A template is a key, a version, a schema for its settings, the fields and groups an editor shows for them, a note per setting (what it is for and how to write it, for whoever fills it in, the team included) and its markup. All of it lives in `@orvistra/templates`: the API checks settings with it, the stores app draws pages with it, and the editor builds its form from it ([editor.md](editor.md)). Adding a template is adding a folder there and a line in `templates` and `views`; the API, the stores app, the editor and the fill action need no change.
- **The platform owns the pages and their addresses** (home, `/about`, `/contact`, `/policies/<returns|shipping|privacy|terms>`). A template supplies their markup and cannot add an address. A button or link in settings leads to one of these pages, or to an `https`, `mailto` or `tel` address; never free text in an `href`.
- **The platform owns the fixed words** a template shows (the menu, the policies' names, "not found"): `storefront.*` in `@orvistra/i18n`, in both languages. A template asks for one by key.
- **A template reads nothing but what it is handed**: settings, facts, the language, and functions for an address, a picture and a word. No request, no API, no state, no script. That is what lets the same markup be drawn in the browser while its owner edits (part 5b).
- Every text setting holds both languages. A text that is not written in the page's language shows the default language's (owner, 2026-12-19).

**The templates.**

| Key | Name | What it is |
| --- | --- | --- |
| `essential` | Essential | A full home page: an opening, products, highlights, the story, a closing. Every new store starts with it. |
| `showcase` | Showcase | One product on stage (owner, 2026-12-22; it replaced Shelf, the products-first template): a store that sells one thing, a niche or unique item. The home page is that product: a stage with its 3D model the shopper turns, a few numbered details, how it is made, its pictures beside its price, choices and the button that adds it to the cart, and the questions a buyer asks. No list of products, no categories, no search. |
| `horizon` | Horizon | A night scene told as the page scrolls (2026-12-22): a store with a story and a few products of mood, such as perfumes, coffee, jewellery or skincare. The home page is a pinned opening where the subject rises from behind a horizon, the collection passed through sideways, the way from the maker to the door and a closing. It draws its own cart. Every store feature, as Essential. |
| `premiere` | Premiere | A film of one product (owner, 2026-12-26): it fills the screen and moves as shoppers scroll, and the same page buys the product. A product launch, a gadget, a crafted piece, a perfume. |
| `bazaar` | Bazaar | A shop floor for a store with many different products (owner, 2026-12-26): sections, offers and a shelf per category on one dense page, with the search always at hand. A general store, a supermarket, a pharmacy, home and electronics. |

**Bazaar** (owner, 2026-12-26).

- **For a store with many different products**: a marketplace's dense format in a look of our own. Its pages are a tinted shop floor with white counters; categories are doors (arches with a product standing in them), and a striped awning in the accent colour hangs over what is on offer and over what buys (the product's till, the cart's).
- **The home page is the catalog's** (`uses.shelves`): the opening with one product on sale beside it, the categories' doors, the offers, a shelf for each of the first 10 categories (a long row, then two side by side, and again) with one banner among them, products from the whole store, and the reasons to buy. Only the opening, the banner and the reasons are written; the rest changes as the store does, and a part with nothing to show is not drawn.
- **The search stays at hand**: the store's sign stays at the top as the page scrolls, with the search box and the cart (on a phone that line alone stays). The categories are a line under it.
- **Shelves scroll sideways** by themselves; the kit's `Rail` adds buttons only where there is more to see. A card adds its product to the cart without leaving the page, and opens a dialog first when there is something to choose (the kit's `QuickAdd` and `AddInPlace`; owner, 2026-12-27).
- Products are shown whole on every page, never cut.

**Premiere** (owner, 2026-12-26).

- **One product, told by a film** (`uses.products: "one"`). The home page opens on a film of the product that fills the screen and is played by the scroll, forward and back, with a title, up to four short texts and the price told over it. Then the same page buys the product.
- **The film is the Videographer's**, made from the product's own photos to the template's own plan ([fill.md](fill.md), "The film"; [videos.md](../videos.md), "A film played by the scroll"). Two settings hold it: `home.film.video` for a wide screen and `home.film.phone` for a phone; either stands in for the other. With no film a picture fills the screen; with neither, the words stand on the dark.
- **A dark cinema on every page** (owner, 2026-12-26): a night background from the store's main colour, as Horizon's (`kit/night.ts`), unless the merchant set one. A main colour too dark to read on it is brought up toward the light until it does (`litNightColors`). The rest is taken from the film too: wide stills that fade into the page behind a page's title, a projector's light where there is no picture, facts and contact details set as end credits around a centre line, and the cart's total as a ticket.
- **The header stays in view** as the page scrolls (owner, 2026-12-26), over the film as well, taking no room from it. With the page at its top it has no background, so what the page opens on is seen whole; one comes in behind it once the page scrolls (the kit's `TopBar`).

**Showcase** (owner, 2026-12-22).

- **One product** (`uses.products: "one"`): the store sells its first published product. Its home page is handed that product whole, as its own page has it (`readShop`), and buys it there; a choice of variant leads to the product's own page, which buys the same way and shows its formatted sections. Every link to "the products" leads to the home page (`productsAddress`), the menu has no products entry, and the list, a category and the search answer "not found". The sitemap has the product's page and no list. A preview's or a sample's home page is handed the first product in any template, so a store looked at in Showcase from the templates page shows its own product.
- **A 3D model** is a setting of its own kind, `model` (a GLB file the team made, chosen in the editor from the workspace's models). The API takes only a ready model of the workspace (`not_a_model`), lists the ones the settings name in the site's `models` and serves only those, the same way and at the same address as a picture (`/media/<file>`). The page draws the model's picture (the setting's, else the product's first) as a plain `<img>`; the kit's viewer (`ProductModel`) loads three.js only when the stage is near the screen, lays the model over the picture once it is drawn, swings it once as it appears and turns it until it is touched (never under reduced motion), says under it that it can be turned until it first is, turns it a little as the page scrolls past (a setting), and lets a sideways drag turn it while an up and down one scrolls the page. A model that does not load leaves the picture. The fill never writes a model.
- **A video** is a setting of its own kind, `video` (owner, 2026-12-25; [videos.md](../videos.md), "On the store"): one of the videos the team made for the workspace, chosen in the editor. The setting holds the file's id, never an address. The API takes only a ready video of the workspace (`not_a_video`), keeps it (`Files.keepAmong`), says what the settings' videos are in the site's `videos` (width, height, length, the poster's size, and the copies once made) and serves only those ([pictures.md](pictures.md), "Videos"). A template is handed `video(fileId)`: the address to play, the poster as a picture and the size, or nothing when the setting is empty or the video is gone. The kit's `StoreVideo` draws it: muted, inline, looping, the poster first with the room kept from the video's size, nothing of the video read until it is near the screen, played only while it is on screen, and under reduced motion the poster with a play button that starts it with the player's own controls. With no script it is a plain player with controls. The Web designer never sets one (its note says so, and a fill's answer naming one is dropped like any setting it may not write). **Essential** has the first: `home.hero.video`, in the opening's picture box in place of the picture, which stays as the poster when one is chosen (else the video's own first frame); with no video the opening is as before. The sample store has none (no sample video is shipped).
- Its sections enter as they come into view with no script (`s-reveal` in the kit's `motion.css`), and stay still under reduced motion.

**Horizon** (2026-12-22).

- **Night by default**: with no background chosen, the template's `theme` makes one from the main colour (12% of it in a near black) and a light text, so the platform's pages (cart, checkout, account) are dark too. A background the merchant chooses wins, checked for contrast like any other.
- **The opening is three pictures**: the sky (`home.hero.picture`, made by the Designer), what rises (`home.hero.rise`) and the ground in front (`home.hero.front`). The last two need a see-through ground, which the image model cannot make, so they are the merchant's uploads (`source: "merchant"`; an upload keeps its transparency as WebP). With them the opening is a pinned scene (360 svh): the haze lifts, the store's name settles with its letters drawing in, what rises climbs from behind the ground, and the ground carries the page on. With the sky alone it is a shorter scene (220 svh) that only settles; with no picture, stars and a glow, still.
- **The collection** is the store's first six products, each a tall picture, a number, its name and its price, leading to its page (owner, 2026-12-22: it replaced four story chapters, whose cards led nowhere). Three or more are a reel passed through sideways as the page scrolls (300 svh), in the reading direction, so it moves the other way in Arabic. Fewer, or with `home.hero.move` off, a row that scrolls under a finger.
- **A soft scroll** (owner, 2026-12-22): on Horizon's pages a mouse wheel or a trackpad glides the page to where it was asked and eases out (the kit's `SmoothScroll`, no library). A finger, the keyboard, the scrollbar, links and parts that scroll by themselves stay the browser's; none of it under reduced motion.
- **The cart** is Horizon's own (owner, 2026-12-22): a bag in the header with a count, and the cart page in the night's look ([checkout.md](../commerce/checkout.md), "The cart page").
- `home.hero.move` switches both scenes off at once. Under reduced motion, and with no script, the scenes are drawn whole and still: the step variables fall back to their end (`ScrollScene` in the kit sets them only while it runs).
- **The route**: a figure (a distance, a count) and up to six steps on a line that draws itself down as it is read (`.s-draw`).

- **What a template owes a store is checked for every one of them**, so a new one that misses something fails the build (`every-template.test.tsx`, `templates.test.ts`): a name and a summary in both languages; a field and a note for every setting; every page the platform lists, the catalog's and a custom one included, in both languages with one `h1`; the menu drawn in the order it is handed, the search, account and cart links where they are handed and none where they are not, the buy form, the search and the filters; its custom page sheet styling every class the ready sections of any template use.
- **What works the same everywhere is the kit's** (`kit/`): the menu's order, the shop's links (search, account, cart), the buy form, a product's choices, the filters, the search, the ways to reach the store, a custom page's live blocks and sheet, the look's fields and notes. A template is only its settings and its layout.
- A setting that means the same in two templates has the same path, kind and length in both (checked): that is what lets it be carried over.

**Changing template** (owner, 2026-12-21).

- The owner and admins change it from the website page, "Template"; everyone in the workspace can look. `choosableTemplates` (`site-rules.ts`) is the one place that says which a store may choose: every public template, and the private ones granted to its account (`private: true` on the definition, made for one merchant, [custom-designs.md](custom-designs.md)). A store keeps the template it has even when its grant is taken back. A private template has no sample store, card or thumbnail.
- **The page** (owner, 2026-12-22) shows each template as a card with its thumbnail (the same pictures as the landing, taken from its sample store: `thumbnails.ts` in the dashboard), its summary and the products it is made for, "View" and, on one not in use, "Use …". "View" opens a large dialog (`template-preview.dialog.tsx`) on the template's sample store ([demo.md](demo.md)), with a switch to "Your store": the store itself drawn in that template. "Use …" is at its foot; nothing is drawn on the page until one is viewed. Once a template is chosen, the page says so and offers "Let your team adapt your texts" ([fill.md](fill.md), "After changing template").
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

**The menu** (owner, 2026-12-22).

- The store's top menu is its home, its products (once it shows one), its about and contact pages, and the custom pages the merchant put in the menu ([custom-pages.md](custom-pages.md)). The merchant orders it in the editor, "Menu": a row per entry, moved up or down; nothing is added or removed there.
- The order is site content (`site.menu`, the entries' keys: `home`, `products`, `about`, `contact`, `page:<address>`), so it is the same in every template and stays when the template changes. One rule orders it (`orderMenu`, `kit/menu.ts`), for the store's pages and the editor alike: what the order names first, in its order, then the rest; a page put in the menu since joins at its end, and an entry that is not there is passed over.
- The stores app hands a template the whole menu, ready (`menu` in what a page is handed); a template draws it as it comes, in its header and wherever else it shows the menu.

**The shop in every template** (owner, 2026-12-22).

- **The platform's pages have the store's top bar** (owner, 2026-12-22): the cart, the checkout, a shopper's account and an order are drawn whole by the platform and placed by the template between its own header and footer (`PLATFORM_PAGES`, `ViewProps.platform`, `PlatformFrame` in the sites app). The report form stays the platform's alone ([abuse-controls.md](abuse-controls.md)). A test holds every template to it.

- Beside the menu, every template shows the search once the store shows a product, and the shopper's account and the cart where the store takes orders (a public store; never in a preview). Which of them a page has and where they lead is the kit's (`shopLinks`, `kit/shop-links.ts`); a template only places them in its own look. A new way into the shop is added there and reaches every template.
- The language switch keeps its place in each template too.

**What a template uses** (owner, 2026-12-22).

- A template may leave out features every store has behind it, and says how it uses the rest: `uses` on its definition (`kit/uses.ts`). Today that is how products are offered (`list`: every published product in a list, each with its page, bought through the cart; `one`: one product, on the home page), and whether it has categories, search, filters (specs and price), shoppers' accounts and custom pages. Essential and Horizon use all of them; Showcase sells one product, with no categories, search or filters.
- **Shelves** (`uses.shelves`, off unless a template asks; 2026-12-26): the home page is handed the first products of each of the first categories and the first products on sale (`catalog.shelves`, `catalog.offers`; `storefront_shelves`). A template that leaves it out costs the store no such read.
- The platform hands a template only what it uses (`usesOf` in the sites app): no category links, search box, filter or account link is made for one that leaves them out, and their pages answer "not found": a category or the search (`catalogRouteUsed`), a filter in a list's address is dropped (`usedQuery`), the account pages, a custom page. The sitemap and the menu list only its own pages. The data stays: a store's categories, accounts and custom pages are kept, and come back with a template that uses them.
- **The look** (decided 2026-12-23, the owner). A template says its look and feel in `look`, beside `forDesigner`: the mood of its pages and what a picture on them is like (its light, its ground, how the subject sits), in English, as facts, never a colour or a font (those are the store's own). It is told to the Web designer with the fill (`[The template's look]`), to the Designer for the site's and a custom page's pictures, and to the team for every picture made for the workspace (a campaign's pictures, product shots; team-roles.md, "The store's look"). `every-template.test.tsx` holds each template to one.
- The Web designer is told what the store has (`describeUses`) beside what the template's pages draw (`forDesigner`), both as facts: never who the template is for or how a site should turn out. What the store lacks is named so no text points at it. The same is said when it writes a custom page.
- A new case (a template that sells a few of one kind, services or files) is a new value in `uses.ts`, with what the platform needs to serve it: its pages and addresses, its storefront API, and the views that hand it to a template. A template cannot ask for what the platform does not serve. How: `.claude/skills/templates`.

**The look can always be read.**

- A text colour that does not stand out from the background (contrast under 4.5) is replaced on the page by one that does, and links use the text colour when the main colour is hard to see (under 3). The merchant's choice is kept as chosen.
- The template says so in the editor, under the colour, as a warning that refuses nothing (`checks` on a template).

**Fonts** (owner, 2026-12-19).

- A store chooses from the platform's list (`FONT_CHOICES`, the brand kit's own list): open-licence families that cover Arabic and Latin. The stores app serves their files itself, so a visit is told to nobody else. A browser fetches a family only on a page that uses it.
- A merchant's own font files are later, when asked for ([later-decisions.md](../../later-decisions.md)).

**The tab's icon and the shared link's picture** are the brand kit's logo, served like any picture of the store. A store with no logo has neither. A public page also says its title, what the business sells and its other language's address to whoever its link is shared with; a preview says none of that.

**Settings are stored per template, whole.**

- One row per store and template (`store_template_settings`), as JSON with the schema version it was saved with. A store that goes back to a template finds its settings.
- Read through the schema every time: an older version is brought forward by the template's migrations, and whatever the schema does not know is dropped. Settings that cannot be read (broken, or from a newer version) show the template's defaults, are logged as `store.settings_unreadable` with no content, and are left as they are.
- The stores app reads the API's answer again with its own copy of the template. The two are deployed apart; a template or a version one side does not know yet is drawn with the defaults, never an error.

**Facts are never copied into the store.**

- The name and what the business sells come from the brief; the colours (the first of each role) and fonts from the brand kit; the logos from the workspace's files. They are read on every ask, so a change there shows on the site with nothing saved again.
- How the business is reached is a fact too (`facts.contact`, since 2026-12-26): its phone, WhatsApp, email and hours, and its address only while it shows it ([business-details.md](../business-details.md)). Every template draws it with the kit's `ContactDetails` on the contact page and `ContactLine` in the footer, in its own look; a private address is null before it reaches the sites app. With contact details and no channels in the brief, the page no longer says there is no way to reach the store.
- The look is resolved in one place (`resolveTheme`): the merchant's choice in the template's settings, else the brand kit, else a neutral. Nothing of Orvistra's brand is in a store's page.
- An empty text falls back to a fact (the opening's title to the store's name, its text to the brief's offer), so the first site reads as the business with no typing.

**Pictures use today's storage** (owner, 2026-12-19).

- A picture setting holds a workspace file's id, never an address. The site's answer lists the pictures its pages may show: the logos and the files its settings name that are still ready pictures of that workspace, with their sizes so a page keeps their place before they arrive.
- Only a listed picture is served, or one the store saved in a template it used before (the picker's preview shows it). Another file of the workspace, or another store naming the id in its own settings, gets 404.
- The stores app serves them under the store's own host (`/media/<file id>`), fetched from the API. A public store's pages show its public copies instead, at `/media/<file id>/<version>/<name>`, which the stores app reads from the storage's public folder ([pictures.md](pictures.md)).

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
| dashboard | `/w/$workspaceId/website/templates` | anyone who can open the workspace looks; the account's owner and admins change | another workspace: `/`. Flag `sites` off: closed. No address yet (`store_not_set_up`): a line saying so, and the way back. A template this page is too old to know: a line asking to reload |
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

## Actions

All on the dashboard's templates page.

| Action | Where, who | Calls | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| View a template | a card's "View" (or its picture); anyone in the workspace | none: a dialog with a frame on the template's sample store ([demo.md](demo.md)) | the frame loads | the sample store; a private template has none and opens on "Your store" |
| See your store in it | the dialog's switch, "Your store" | none: the store's preview in a frame, sent the template and the settings the store would have there (`store_siteTemplates` already answered them) | "Loading your store…" until the preview's link is read; that failing is said with Try again | the store drawn in that template; nothing is saved |
| Use a template | "Use …" on a card or at the dialog's foot, then the confirmation, which says who sees it at once; owner and admins | `store_chooseTemplate` | waits for the API: the button is loading and the dialog cannot close | the card is marked "In use", a line says the store uses it now and offers "Let your team adapt your texts" ([fill.md](fill.md)). Refused in the dialog: `site_fill_running`, `site_proposal_open`, `validation_failed` (not a template the store may choose), `workspace_locked`, `forbidden` |

## Later

- A published store that empties a policy stays public: the rule is checked when publishing ([later-decisions.md](../../later-decisions.md)).
- The share picture and the icons are made from the logo once the store is public ([pictures.md](pictures.md)); a share picture of the merchant's own choosing is in later-decisions.
- A picture asked for by its id (a preview, or a public store whose copies are not made yet) is kept by browsers and the network in front for a day. A public store's pictures are otherwise its public copies ([pictures.md](pictures.md)).
- What a store tells a search engine, and where stores are listed (`STORES_INDEXABLE`), is in [seo.md](seo.md).
- A 3D model is asked for through the API on every store, public or not, and kept by browsers for an hour: it has no public copy yet, nor a size limit, a compressed copy or a poster made from it (`.claude/skills/templates/three-d.md`). A model per product, chosen on the product's page, is later too: today the template's own setting names it.
- A video has no limit of its own on a store's page (the workspace's file as the team made it: one size, MP4), no captions; one that has sound starts muted, with a button that turns its sound on where it plays by itself (`StoreVideo`, videos.md); a video per product, and asking the Videographer from the editor, are later ([videos.md](../videos.md)).

## Tests

- `@orvistra/templates`: `templates.test.ts` (every setting has a field and a note, settings read back safely, pages, links, texts, the theme and its checks, the site content every template has), `every-template.test.tsx` (what every template owes a store), `kit/carry.test.ts` (what goes along to another template), `essential/view/view.test.tsx` (each page from facts alone, fallbacks, pictures, both languages and the way between them, the announcement, social links, policies, "not found", no markup from a merchant's text), `showcase/view/view.test.tsx` and `horizon/view/view.test.tsx` (each one's own pages), `kit/uses.test.ts` (what a template uses), `kit/menu.test.ts` (the menu's order).
- API integration (`store-site.int-spec.ts`): defaults with nothing saved, facts from the brief and the brand kit as they are now, pictures only for the store that shows them, unreadable settings, the site content kept with the store, the internal key, deleted with the store. `store.int-spec.ts`: no publishing while a policy is empty, and the languages in what a host leads to.
- API integration (`site-templates.int-spec.ts`): the store in every template before a change, there and back with each one's settings, who may change it, a public store's pages drawn again, waiting for the Web designer. `store-site-fill.int-spec.ts`: the Web designer writes Showcase's settings and never its model.
- Videos: `templates.test.ts` (a video setting is a file's id, listed by `videosIn`), `essential/view/view.test.tsx` (the opening plays a chosen video over its poster, and is as before without one), `kit/page-tree.test.ts` and `essential/view/custom.test.tsx` (a custom page's video block), `kit/fill.test.ts` (the Web designer cannot set one); API `store-videos.int-spec.ts` (a video setting kept, refused for a picture, another workspace's file or an address; listed in the site's answer; served whole and in parts, its poster as a picture; refused for a store that does not show it; a public store's copies made and removed; in a custom page); sites `pictures.test.ts`, `public-files.test.ts`, `picture-addresses.test.ts`, `site.test.ts`; dashboard `video-picker.test.tsx`, `editor.page.test.tsx`.
- Dashboard: `templates.page.test.tsx` (every state, the preview told what to draw, the confirmation's words, refused, a member), and a step of `website.spec.ts`.
- Sites unit: `site.test.ts` (addresses by language, the other language's page, the icon and share picture), `store-routes.test.ts`, `request-path.test.ts` (the language of a path, the default's code sent on, the "not found" branch), `fonts.test.ts` (the hosted fonts are the API's list), `notice-page.test.ts`.
- Sites e2e: `site.spec.ts` (a branded store's pages and links, a store with nothing saved in Arabic, the store's own "not found" with 404, pictures refused, the preview's links, the platform's own pages), `languages.spec.ts` (each language at its address with its direction, the way between them, the default's code sent on, a language the store lacks, the preview's languages, the announcement, social links, a written policy, a font fetched from the store's own host), `showcase.spec.ts` (a store in Showcase: its product on the home page and no list, bought from there, its other pages, Arabic on a phone), `live-preview.spec.ts` (another template drawn in the preview).

## Code map

<!-- code-map
start: packages/templates/src/index.ts
files:
  packages/templates/src/**
  !packages/templates/src/kit/changes*
  !packages/templates/src/kit/demo.ts
  !packages/templates/src/kit/contact*
  !packages/templates/src/kit/business*
  !packages/templates/src/kit/chat-hours*
  !packages/templates/src/*/demo.ts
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
  !packages/templates/src/showcase/custom-page.ts
  !packages/templates/src/horizon/custom-page.ts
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
| `templates/template-preview.dialog.tsx` | One template in a dialog (sites/templates.md, "Changing template"): first its sample store (demo.md), then, by a switch, the store itself drawn in it: its real page in a frame, told which template to draw. |
| `templates/templates.page.tsx` | The store's templates (sites/templates.md, "Changing template"): each one as its sample store looks, its name and the products it is made for; "View" opens the store itself drawn in it, in a dialog. |
| `templates/thumbnails.ts` | Every template's thumbnail, taken from its own sample store (docs/features/sites/demo.md, `pnpm --filter @orvistra/sites thumbnails`), the same pictures the landing shows. |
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

**`apps/sites/app/[store]/media/[fileId]/video/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A video on a store's page, through the API (docs/features/sites/pictures.md, "Videos"): what a public store plays until its copy is made, and a store on a server with no public folder. |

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

**`packages/templates/src/bazaar/`**

| File | What it is for |
| --- | --- |
| `custom-page.ts` | How a custom page looks in Bazaar (docs/features/sites/custom-pages.md): a tinted floor, white counters on it, pictures under an arch and sections close together. |
| `fields.ts` | How the editor shows each of Bazaar's settings, in the order of the page. |
| `index.ts` | A store with many different products (decided 2026-12-26): its home page is a shop floor, a shelf for each category, with the search always at hand. |
| `notes.ts` | What the Web designer is told about each of Bazaar's settings (docs/features/sites/fill.md). |
| `schema.ts` | "Bazaar": the settings of the template for a store of many different products, and nobody else's (docs/features/sites/templates.md). |

**`packages/templates/src/bazaar/view/`**

| File | What it is for |
| --- | --- |
| `cart.tsx` | Bazaar's cart (docs/features/commerce/checkout.md, "The cart page"): each line on a counter, and the till beside them under its awning. Every word and amount is the platform's; the forms are the kit's. |
| `catalog.tsx` | The filters, as a board beside the list: the categories, then each thing the list is narrowed by, a line per choice. Plain links and one form. |
| `chrome.tsx` | The search, on every page: a plain form that asks for the search page. |
| `home.tsx` | The home page is the shop floor: the opening, the categories' doors, what is on sale under its awning, a shelf for each category, and the first of the whole store. |
| `index.tsx` | A custom page in Bazaar's look: its live blocks are the store's own cards. |
| `pages.tsx` | The way in: the title on the main colour with the picture in its arch beside it, then what the business stands for as counters. |
| `parts.tsx` | The width Bazaar's pages keep: wider than the other templates', as there is more on them. |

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

**`packages/templates/src/horizon/`**

| File | What it is for |
| --- | --- |
| `fields.ts` | How the editor shows each of Horizon's settings: its label in English and Arabic, its input kind, its group and its order (the order here). Nothing about how a setting looks on the page. |
| `index.ts` | A store whose small collection has a story (decided 2026-12-22): on a night background, the home page opens on a scene of layered pictures that moves with the scroll, passes its first products sideways, draws the route to the buyer and closes on a horizon's glow. |
| `notes.ts` | What the fill action is told about each of Horizon's settings: what it is for, where its value comes from, and how it should read. One note per setting; a test fails when a setting has none. |
| `schema.ts` | "Horizon": the settings of the template that tells a small collection's story as the page scrolls (docs/features/sites/templates.md, "Horizon"). |
| `theme.ts` | Horizon's look (docs/features/sites/templates.md, "Horizon"): the store's own colours and fonts, on the kit's night background unless the merchant chose one. |

**`packages/templates/src/horizon/view/`**

| File | What it is for |
| --- | --- |
| `cart.tsx` | Horizon's cart (docs/features/commerce/checkout.md, "The cart page"): the night band with the page's title, then the lines as a numbered list, each its picture on a pool of light, and beside them the summary kept in view: the subtotal, the discount, the code and the way to the checkout, under a lit horizon line. |
| `catalog.tsx` | One product in a list: its picture in a pool of moonlight, a horizon line that draws itself under it on hover, its name in spaced capitals and its price in the link colour. The whole card is its link. |
| `chrome.tsx` | The line above the header, then one bar kept at the top, over the night: the store's mark and name, its menu, and the search, account, cart and other language. |
| `home.tsx` | Horizon's home page: the opening scene, the chapters, the collection, the route and the closing. |
| `index.tsx` | A custom page in Horizon's look: its live blocks are the store's own cards. |
| `pages.tsx` | The About page: the night band with its title, the story set large in one reading column, a wide picture running edge to edge that fades into the night above and below, and the values, numbered. |
| `parts.tsx` | The width Horizon's pages keep. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `add-words.ts` | The words `AddInPlace` says, which the server hands the browser once for the whole page. |
| `carry.ts` | The settings a store starts a template with when it comes from another one (docs/features/sites/templates.md, "Changing template"): the new template's defaults, and over them whatever the person made their own in the old one that has the same place in the new one (the same path and the same kind of field): the opening's title, the About text, a picture, a colour. |
| `cart-parts.tsx` | The cart's forms, the same in every template (docs/features/commerce/checkout.md): plain forms the store's host takes, with no script, then shows the cart again. |
| `cart.ts` | The most of one line the quantity field offers: the API's own bound (`CHECKOUT_BOUNDS.quantity`). |
| `facts.ts` | A picture a page may show: only what the API listed for this store can be asked for. |
| `fields.ts` | What the dashboard's editor needs to draw one setting (plan 10, stage 5, "The editor is generic"): the editor knows this fixed list of input kinds and nothing about any template. |
| `localized.ts` | A text setting of at most `max` characters in each language. |
| `menu.ts` | The entries in the store's order: those the order names first, as it names them, then the rest in the order they came (a page put in the menu since joins at its end). |
| `night.ts` | A night background, for the templates drawn in the dark (Horizon, Premiere): the store's own main colour mixed into near-black, so every store's night is its own, with light grey text. |
| `pages.ts` | The page at a path inside a store, or null: the store then answers "not found" (404). |
| `parts.tsx` | Small pieces every template's pages are made of, in the store's own colours, fonts and corners. Markup only. |
| `rich-text.ts` | Formatted text a merchant writes (a product's sections): a checked tree, never HTML. |
| `shop-links.ts` | The shop's links for one page, in their order: the search once the store shows a product; the account and the cart where it takes orders (a public store, never a preview). |
| `site-content.ts` | Stored content as it is read now: what the schema does not take is the defaults, never an error. |
| `template.ts` | A template as the platform sees it (plan 10, "The template model"): its own settings, whose shape no other template shares, and what the editor and the fill action need to work with them without knowing the template. |
| `theme-fields.ts` | The look (`themeSchema`) as the editor shows it and as the fill action is told about it: the same settings in every template that takes the store's colours, fonts and corners. |
| `theme.ts` | The setting where the merchant chose one, else the brand kit's, else neutral. An accent nobody chose is the main colour. |
| `uses.ts` | What of the platform's store a template uses, and how (docs/features/sites/templates.md, "What a template uses"). Every store has the same features behind it; a template says which of them its pages offer. |
| `view-types.ts` | The store's fixed words a template shows (a menu's entries, a policy's name): the platform owns them, in its storefront catalog, so every template says them the same way in both languages. |

**`packages/templates/src/kit/motion/`**

| File | What it is for |
| --- | --- |
| `add-in-place.tsx` | One adding form sent to the store's own host, which answers in JSON when asked to. |
| `cart-count.tsx` | The mark on the cart's link: how many items the shopper's cart holds, drawn only when it holds some (`CatalogView.cartCount`). |
| `product-model.tsx` | A product's 3D model on a store's page (`.claude/skills/templates/three-d.md`): the motion kit's viewer. |
| `rail.tsx` | A row of things that goes on past the edge (.claude/skills/templates/motion.md): it scrolls sideways by itself, by touch, a wheel or the keyboard, and with no script; on top, two buttons move it by a screenful, drawn only once the browser knows there is more on that side. |
| `scene-math.ts` | The arithmetic of a scroll scene (.claude/skills/templates/motion.md, "Scroll scenes"): pure, so the client component that writes it each frame stays a thin loop and this is tested alone. |
| `scroll-film.tsx` | A film played by the page's scroll (.claude/skills/templates/motion.md, "A film played by the scroll"): it fills the box it is put in, inside a pinned `ScrollScene`, and shows the moment the scroll has reached, forward and back; it never plays by itself. |
| `scroll-scene.tsx` | A pinned scroll scene (.claude/skills/templates/motion.md, "Scroll scenes"): the motion kit's `<PinnedStage>` and `<Reel>` in one part. |
| `smooth-scroll.tsx` | A soft scroll for a template whose page is told as it scrolls (Horizon, owner 2026-12-22): a mouse wheel or a trackpad moves the page to where it was asked, gliding there and easing out, instead of jumping by steps. |
| `store-video.tsx` | A video of the store on one of its pages (docs/features/videos.md, "On the store"): the motion kit's player. The server draws the video's picture and nothing of the video is downloaded until it is near the screen. |
| `top-bar.tsx` | A header that stays at the top of the screen as the page scrolls (.claude/skills/templates/motion.md): with nothing behind it while the page is at its top, so what the page opens on is seen whole, and a pane that comes in behind it once the page moves under it (`pane`: the pane's colour). |

**`packages/templates/src/premiere/`**

| File | What it is for |
| --- | --- |
| `custom-page.ts` | How a custom page looks in Premiere (docs/features/sites/custom-pages.md): the platform's sheet, large and centred, with soft panels in place of hairlines, as its other pages are. |
| `fields.ts` | How the editor shows each of Premiere's settings: its label in English and Arabic, its input kind, its group and its order (the order here). |
| `index.ts` | A store that sells one product, opened by a film of it (decided 2026-12-26): the film fills the screen, the scroll plays it, and the same page buys the product. |
| `notes.ts` | The film's three moments, the same for both screens so they tell one story. Written for the Videographer, in words that hold for any product: a bag, a bottle, a lamp. |
| `schema.ts` | "Premiere": the settings of the template told by a film (docs/features/sites/templates.md). The store sells one thing, and its home page opens on a film of it that fills the screen and is played by the scroll. |

**`packages/templates/src/premiere/view/`**

| File | What it is for |
| --- | --- |
| `cart.tsx` | Premiere's cart (docs/features/commerce/checkout.md, "The cart page"): what is bought, its picture large as the product is the whole store, and beside it the total as a ticket, torn from its stub at the dashes. |
| `chrome.tsx` | One line at the top of every page, in view as the page scrolls, with nothing behind it until it does (`TopBar`). |
| `index.tsx` | The product as a custom page's live block shows it: its picture, its name and price. |
| `opening.tsx` | The opening: a film of the product that fills the screen and is played by the scroll, with the title, the beats and the price told over it. |
| `pages.tsx` | The home page opens on the product's film, played by the scroll, then buys it: its pictures beside its price and choices, a few details set as end credits, how it is made, and the questions a buyer asks. |
| `parts.tsx` | What Premiere's pages are made of, all of it taken from the film they stand around: the light of a projector, a wide still that fades into the dark, and facts set as end credits. |
| `product.tsx` | The product's pictures: the first large, the others in a strip under it as a film's frames. Every one is a plain picture: no script needed to see them. |

**`packages/templates/src/showcase/`**

| File | What it is for |
| --- | --- |
| `fields.ts` | How the editor shows each of Showcase's settings: its label in English and Arabic, its input kind, its group and its order (the order here). |
| `index.ts` | A store that sells one product (decided 2026-12-22): the home page is that product, on a stage with its 3D model, and buys it. |
| `notes.ts` | What the fill action is told about each of Showcase's settings: what it is for, where its value comes from, and how it should read. |
| `schema.ts` | "Showcase": the settings of the one-product template (docs/features/sites/templates.md). |

**`packages/templates/src/showcase/view/`**

| File | What it is for |
| --- | --- |
| `chrome.tsx` | The width Showcase's pages keep. |
| `index.tsx` | The product as a custom page's live block shows it: its picture, its name and price. |
| `pages.tsx` | The home page is the product: on its stage (its 3D model, turned by the shopper), a few details, how it is made, what buys it, and the questions a buyer asks. |
| `product.tsx` | The product on its stage: its 3D model where there is one, over its picture until it loads; else the picture; else its name. The ground is a soft round light in the store's colours. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who may look at the templates and who may change one | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | who changed it, for the record | `AuthenticatedUser`, `CurrentUser` |
| `core/brand` | the brand kit's colours and fonts | `BrandKits`, `FONT_CHOICES` |
| `core/brief` | the brand's name, what it sells and where it is found | `Briefs`, `BusinessContactDto`, `BusinessDetails` |
| `core/files` | the logos, and a picture's size and bytes | `Files`, `OpenedFile`, `RangeNotSatisfiable`, `logoToShow` |

**Tests**

- `apps/api/test/integration/site-templates.int-spec.ts`
- `apps/api/test/integration/store-site.int-spec.ts`
- `apps/dashboard/src/modules/site/features/templates/templates.page.test.tsx`
- `apps/sites/e2e/languages.spec.ts`
- `apps/sites/e2e/site.spec.ts`
- `apps/sites/lib/fonts.test.ts`
- `apps/sites/lib/site.test.ts`
- `apps/sites/lib/store-routes.test.ts`
- `packages/templates/src/bazaar/view/view.test.tsx`
- `packages/templates/src/essential/view/view.test.tsx`
- `packages/templates/src/every-template.test.tsx`
- `packages/templates/src/horizon/view/view.test.tsx`
- `packages/templates/src/kit/carry.test.ts`
- `packages/templates/src/kit/menu.test.ts`
- `packages/templates/src/kit/motion/scene-math.test.ts`
- `packages/templates/src/kit/motion/store-video.test.tsx`
- `packages/templates/src/kit/night.test.ts`
- `packages/templates/src/kit/rich-text.test.ts`
- `packages/templates/src/kit/uses.test.ts`
- `packages/templates/src/premiere/view/view.test.tsx`
- `packages/templates/src/showcase/view/view.test.tsx`
- `packages/templates/src/templates.test.ts`
<!-- /code-map -->
