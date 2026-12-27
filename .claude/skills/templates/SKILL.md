---
name: templates
description: How to make or change a store template in @orvistra/templates (Essential, Showcase and new ones) and what the platform hands it. Covers a template's parts (schema, fields, notes for the Web designer, forDesigner, uses, view, custom page style, demo store, product types, thumbnails, migrations), which store features a template uses and how (`uses`: products, categories, search, filters, accounts, custom pages), selling one product (`products: "one"`, as Showcase does), adding a new case such as a few-products, services or digital template with its own storefront endpoints, and the checks a template must pass. Also how a template moves and behaves: entrances, scroll scenes (pinned stages, layered pictures, reels, frame sequences), the motion kit's client components, shopping behaviour (gallery, variants, add to cart, buy bar, filters, header), 3D product models, and looking at a template down every page in a browser. Use when creating, changing or reviewing a template, adding a store feature templates draw, adding animation, scroll effects, 3D or interactive UI to a store's pages, or deciding what the Web designer is told about a template.
---

# Store templates

A template draws a store's pages. The platform owns everything else: the list of pages and their addresses, the data, the fixed words, the cart and checkout, what search engines are told, the footer's "Report this store" and "Powered by Orvistra". Read `docs/features/sites/templates.md` first; the decisions are in `CLAUDE.md` (sites, templates, demo, fill).

## A template's parts

Each lives in `packages/templates/src/<key>/` and is gathered in `<key>/index.ts` as a `TemplateDefinition` (`kit/template.ts`):

| Part | What it is |
| --- | --- |
| `schema.ts` | The settings, a Zod schema whose defaults make a complete site. `version`; every change stored settings must follow gets a step in `migrations`. |
| `fields.ts` | How the editor shows each setting (`Field`: kind, group, label in both languages, bounds). The dashboard knows only the kinds of field (`FIELD_KINDS` in `kit/fields.ts`: text, long text, picture, model, video, colour, font, choice, toggle, link, url, list, menu), never a template. A `video` field holds the id of a video the team made (never an address): the merchant picks it or asks the Videographer for it from the editor, the Web designer never sets it, `videosIn` lists the ones a store's settings name, and the view draws it with the kit's `StoreVideo` (`motion.md`; `docs/features/videos.md`, "On the store"). |
| `notes.ts` | One `SettingNote` per setting, for the Web designer: `purpose`, `style`, and `source` (below). A test fails for a setting without one. |
| `forDesigner` | What the template's pages draw, in English, as facts: the sections of each page in order, what each holds, what can be switched off. Never who the template is for, never how a site should turn out ("suits", "looks finished", "should" fail a test). |
| `look` | Its look and feel, in English, as facts: the mood of its pages, then a sentence starting "Pictures in this look" (light, ground, how the subject sits). Told to the Web designer with `forDesigner`, and to whoever makes a picture for the store (the site's and a page's pictures, a campaign's pictures, product shots). Never a colour or a font: those are the store's own. |
| `uses` | Which store features its pages use, and how (`kit/uses.ts`, below). |
| `view/` | The markup (`@orvistra/templates/view`, registered in `src/view.ts`). It draws only what it is handed in `ViewProps`. |
| `customPage` | The CSS, sections and `instructions` (style rules for the Web designer) of the merchant's custom pages in this template's look. |
| `demo.ts` | Its sample store, in both languages: facts, settings, categories, filters, products, pictures, cart (`docs/features/sites/demo.md`). |
| `summary`, `productTypes` | For a person choosing a template, in English and Egyptian Arabic. |

Register a new one in `src/index.ts` (`templates`) and `src/view.ts` (`views`). Its thumbnails: run the sites app, then `pnpm --filter @orvistra/sites thumbnails`, and add the four pictures to `THUMBNAILS` in `apps/landing/lib/templates.ts` and `apps/dashboard/src/modules/site/features/templates/thumbnails.ts` (both refuse a template without them).

## Where a setting's value comes from (`source`)

- `brief`: text the Web designer writes from the brief (titles, lines, buttons' words, lists of texts).
- `designer`: a choice the Web designer makes (a section's switch, a layout, the look: colours, fonts, corners).
- `brand`: a picture the Designer makes (`pictureSlots`).
- `merchant`: never written by the team (a link, the policies, the social links, the menu's order).
- `catalog`: read from the store's catalog, never a setting's text.

What is filled is decided only by these notes (`fillTargets`, `readFill` in `kit/fill.ts`): a new setting needs no change in the API or the dashboard.

## What a template uses (`uses`)

Every store has the same features behind it. A template says which its pages offer:

```ts
uses: { products: "list", categories: true, search: true, filters: true, accounts: true, customPages: true }
```

- `products`: how products are offered. Today only `list` (all published products in a list with pages and a sort, a page each, the cart and checkout).
- `shelves`: the home page is handed a shelf per category (`catalog.shelves`) and what is on sale (`catalog.offers`). For a store with many products (Bazaar); off otherwise.
- `categories`, `search`, `filters` (specs and price), `accounts` (shoppers' accounts), `customPages`: on or off.

What the platform does with it, so a template never checks for itself:

- The views hand it nothing of a feature it leaves out (`catalog-view.ts`): no category links, no `searchHref` or `searchAction`, no filters or price, no account link. Draw what you are handed and draw nothing for an empty list or a null.
- The pages of that feature answer "not found" (`catalogRouteUsed`, `usedQuery`, the account pages, custom pages), and the sitemap and menu leave them out. Ask `usesOf(site)` in the sites app; never test a template's key.
- The Web designer is told what the store has (`describeUses`) after `forDesigner`, for the site fill and for custom pages. Facts only.
- The data stays: changing template hides a feature's pages, never deletes its data.

## One product

`products: "one"` is built (Showcase uses it): the home page is handed the store's first product whole in `catalog.product` (the same `ProductView` as its own page), so the template draws its price, choices and `BuyBox` there. A choice of variant leads to the product's own page, which the template draws too. Every "products" link the platform makes leads home (`productsAddress`), and the list, categories and search are gone. Hand a list template nothing new: it never sees `catalog.product` on its home page in a public store.

## A new case (few products, services, files…)

A template cannot ask for what the platform does not serve. To add a case:

1. **Name it** in `kit/uses.ts`: a new value (`PRODUCT_OFFERS`, as `"one"` was added) or a new switch, its doc comment, and its sentence in `describeUses` (what the store then has, as a fact). `ALL_USES` stays what today's templates use.
2. **The data and rules** in the API, if any: in `modules/core/<module>` (for example the one product a store sells, or a service's booking), with its own decision in `CLAUDE.md` and a doc under `docs/features/`.
3. **The storefront endpoint** under `/v1/storefront` (`modules/storefront`), acting for the guard's `StoreScope`, never a store id from the request. Regenerate the API spec (`api-documentation` skill).
4. **The sites app**: the page's address in the kit (`pages.ts`, `catalog.ts`) and `routeOf` (`apps/sites/lib/store-routes.ts`), the read in `page-data.ts`, and the view the template is handed (`kit/catalog.ts` types, `apps/sites/lib/catalog-view.ts`), each gated by `usesOf(site)`. The demo store reads it from the template's `demo` (`apps/sites/lib/demo/`).
5. **The dashboard**, only if the merchant must set something for it (which product is the one): in the module that owns the data, never in the template.
6. **A template that uses it**: `uses`, `forDesigner`, its view and its sample store.
7. **Tests**: the view rules with the case on and off (`apps/sites/lib/catalog-view.test.ts` sets `templates.essential.uses` for a test and restores it), `kit/uses.test.ts`, and `every-template.test.tsx` passes for every template.

A template that sells something other than goods (services, files) also needs the checkout's rules for it (no shipping, how it is delivered): that is a commerce decision first (`docs/features/commerce/checkout.md`), then a case here.

## Rules for the markup

- Read only `ViewProps`: settings, facts, the page, the catalog, the menu, `address`, `text`. No fetch, no API, no clock, no browser storage.
- Every template draws how the business is reached (`facts.contact`) with the kit's `ContactDetails` on the contact page and `ContactLine` in the footer, styled by the classes it passes. Its address is null while the business keeps it private: draw only what is handed, and say nothing about what is not (`docs/features/business-details.md`). `every-template.test.tsx` holds it.
- Words a template does not take from settings are the platform's (`text(key)`, `STORE_TEXT_KEYS`), in both languages. Arabic is Egyptian (`.claude/skills/frontend/egyptian-arabic.md`).
- The store's look through the theme's classes (`bg-s-bg`, `text-s-ink`, `bg-s-main`, `rounded-store`…): its colours and fonts come from the brand kit and settings, never a fixed value.
- Logical classes only (`ms-`, `pe-`, `text-start`); every page works in Arabic, right to left.
- Links and forms work with no script; the platform adds in-place navigation and the live lists.
- What every template does alike goes in the kit (`kit/*.tsx`: `ListFilters`, `SearchForm`, `shopLinks`…), not copied into each.
- **Our own work.** A template's code, look and pictures are written or made for Orvistra. Ideas and techniques are free to learn from; code, designs or media from someone else's templates or sites are not copied in, and a library or picture is used only when its licence allows a commercial product (the sample stores' photos list theirs in `demo-pictures/SOURCES.md`).

## Motion, behaviour and 3D

A template is React: server components draw the whole page, and client components at the leaves add what must run in the browser. Read the file for what you are doing:

| File | For |
| --- | --- |
| `motion.md` | Where motion lives (the motion kit: `ScrollScene`, `SmoothScroll`, `ProductModel`, `StoreVideo`), the rules every moving part follows, timing, scroll scenes, layered pictures, frame sequences, a store's video, budgets |
| `behaviour.md` | The shopping parts: pictures, variants, adding to the cart, the buy bar, filters, the header, search; each with its no-script version |
| `three-d.md` | Product models: the `model` setting, the kit's viewer, the sample's own model, what is still to build, the rules |
| `visual-checks.md` | Looking at a template in a browser, down every page, both languages, both widths, reduced motion and no script |

## Checks

```
pnpm turbo run typecheck lint test --filter=@orvistra/templates --filter=./apps/sites --filter=./apps/api --filter=./apps/dashboard
pnpm docs:code-map && pnpm docs:code-map:check
```

`every-template.test.tsx` holds each template to: a note per setting, defaults that make a complete site in both languages, a `forDesigner` of facts, a `look`, a `uses` from the platform's list, product types, a sample store that fits its settings with its pictures and logo. Then look at it, down every page (`visual-checks.md`): the demo store at `http://demo.localhost:3001/<key>` (and `/ar`), at 1280 and 390 px.
