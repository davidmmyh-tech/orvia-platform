# Command search

**Apps:** dashboard, admin
**Status:** built 2026-12-21 (owner's request: "cmdk search … global or workspace specific routes, … tabs in a page, … Arabic and English, … role based, also in the admin"). Added 2026-12-22: the side menu's groups. Added 2026-12-24: hiding a group ("Customize the menu"), and the pages marked "Soon".

## Purpose

One box to go anywhere: a page, a place inside a page, another workspace, or an action. It offers exactly what the menus offer the person, by the same rules, so it never shows a way to something they cannot open.

## Main flow

```mermaid
flowchart LR
    open[⌘K / Ctrl+K, "/" outside a field, or the Search button] --> list[the entries this person may use]
    list --> type[type, in English or Arabic] --> pick[Enter or click]
    pick --> go[the page, the tab, the workspace, or the action]
    pick --> recent[remembered as recent, in this browser]
```

- **Opens** with ⌘K (Mac) or Ctrl+K anywhere, with "/" when the cursor is not in a field, and from the **Search** button in the top bar. Escape closes it. Arrow keys move, Enter goes; the list wraps.
- **One list feeds the menu and the search** (decided 2026-12-21): the dashboard's workspace pages are `lib/nav/workspace-pages.ts`, the admin's `lib/admin-pages.ts`. The side menu is drawn from the same list, so a page and its rule live in one place.
- **Matches either language** whatever the page's language: each entry carries its name in the other language as a keyword. Arabic letters written several ways count as one (أ إ آ → ا, ة → ه, ى → ي) and diacritics are ignored (`search-rules.ts`). Every word typed must match; a name that starts with it comes first.
- **Recent**: before anything is typed, the last five entries chosen come first, kept in this browser only (per person), and only while they are still offered.

## What it offers

**Dashboard** (English and Egyptian Arabic):

| Group | Entries | Who |
| --- | --- | --- |
| This workspace | every page of the side menu, those marked "Soon" included, and the pages under some (the site's editor, pages, templates and custom design; the store's settings, shipping and online payment) | by the menu's rules: a page goes with its flag (`agents`, `social_publishing`, `workspace_brief`, `brand_assets`, `sites`, `store_messages`); revenue, shoppers and the custom design for the owner and admins |
| Inside a page | the tabs of a page that the address opens: Analytics (overview, posts, audience, campaigns) and Tasks (waiting for you, being made, done) | as their page |
| Your account | your profile; members, workspaces and billing (owner and admins); plans and the account's settings (owner) | the user menu's rules |
| Your workspaces | every other workspace the person can open | everyone |
| Actions | a new Team chat (in a workspace), switch light and dark, switch the language, sign out | everyone |

**Admin** (English only): every page of its side menu and the pages under them (support hours; logs and outbox; add-ons, the free account and the landing's pricing words; AI feedback), by the menu's rule (`seenBy` in `admin-pages.ts`): a page that names its roles is for them (most are staff admins'; Support is support staff's and admins'), one that names none is for admins and editors. A page under another is offered only with the page above it; then switch light and dark, and sign out.

## The side menu

The dashboard's side menu is drawn from the same list (`navGroupsFor`):

- **Above the groups**: the Team chat (the workspace's home, `/w/{workspaceId}`) and the Dashboard.
- **Six groups** (`NAV_GROUPS`, decided 2026-12-22; the last one 2026-12-26): Setup (the brief, the brand, files), Work (the team, Tasks, campaigns, the calendar), Social (channels, analytics), Store (the website, products, discounts), Selling (orders, messages, shoppers, sales, revenue), Coming soon (Social messages, Online payment, Couriers, Marketplaces). A group with no page this person sees is not drawn. A group opens and closes; the choice is kept in this browser (`use-nav-groups.ts`), and reaching a page opens its group. Coming soon is always open and has no arrow (the owner, 2026-12-26); the others start closed.
- **One page is marked current**: the deepest whose address the path is under (`currentPageId`).
- **"Soon"** (decided 2026-12-24; in a group of their own since 2026-12-26): a page with `soon` sits in the Coming soon group, carries a "Soon" mark, only says what is coming, and is a card on the Dashboard with the line its `soon.about` names ([workspace-home.md](workspace-home.md)): Marketplaces (`/w/{workspaceId}/marketplaces`, plans/16-marketplaces.md), Couriers & shipping (`/w/{workspaceId}/couriers`) and, only while `store_payments` is off, Online payment (`/w/{workspaceId}/online-payment`; once it is on, the address leads to the settings under Products, which the search offers only then). These go with `sites`; Social messages (`/w/{workspaceId}/social-messages`, decided 2026-12-26: reading and answering what people send on social, apart from the store's own messages) goes with `agents`. Each is a `ComingPage` (`lib/coming-page.tsx`), calls no endpoint, and is found by the search like any page.

## Routes

The search and the menu have no page and no endpoint of their own: they lead to other features' pages and ask the API nothing.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Open the search | ⌘K / Ctrl+K, "/" outside a field, or **Search** in the top bar (not on the onboarding page); everyone | none | — | the list, recent entries first |
| Go somewhere | type, then Enter or a click | none | — | the page, tab, workspace or action; remembered as recent. Nothing matches: said in the list |
| Open or close a menu group | the group's heading in the side menu | none | — | kept in this browser |
| Hide or show a menu group | the user's menu, **Customize the menu** (in a workspace with at least one group, not on the onboarding page), a switch per group | none | at once | the group leaves or joins the side menu; kept in this browser per workspace |

## Rules and edge cases

- **A person shows only what they use** (decided 2026-12-24, the owner: less noise for someone who runs only a store, or only marketing). The user's menu has **Customize the menu**: a switch for each group of the side menu the person has (Setup, Work, Social, Store, Selling), each naming its pages. It is their choice and never automatic: every group shows until they turn it off, on every plan and on the free account, and a group added later shows. It changes looks only: the pages stay, open by their address and from this search, the API is asked nothing, and the group of the page being read still shows, so the current page is never hidden. Kept in this browser per workspace (`use-hidden-groups.ts`), since one workspace may run a store and another only marketing; the Chat and the Dashboard are always there.
- **It decides nothing**: the API still refuses what a person may not do. The search only keeps out of sight what the menus keep out of sight.
- **A recent entry the person no longer may use** (a role changed, a flag turned off) is not shown.
- **Pages that need an id** (one order, one product, one campaign) are not offered; their lists are.
- The shared component (`@orvistra/ui/app/command-search`, on shadcn's `command`, which is cmdk) knows no router, role or API: each app hands it its entries.
- The search button is named in every size (only its icon shows on a phone).

## Code map

<!-- code-map
start: packages/ui/src/components/app/command-search.tsx
files:
  packages/ui/src/components/app/command-search*
  packages/ui/src/components/ui/command.tsx
  packages/ui/src/lib/search-rules*
  apps/dashboard/src/lib/nav/**
  apps/admin/src/lib/admin-pages.ts
  apps/admin/src/lib/admin-search*
  apps/admin/e2e/search.spec.ts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `packages/ui/src/components/app/command-search.tsx`. The app's command search (decided 2026-12-21): a button in the top bar, and ⌘K or Ctrl+K (or "/" outside a field) anywhere, opens it.

**`apps/admin/src/lib/`**

| File | What it is for |
| --- | --- |
| `admin-pages.ts` | The admin's pages, in the side menu's order, and which staff role sees each (decided 2026-12-21): the one list the side menu and the command search read, so a page is never offered where its link is not. |
| `admin-search.tsx` | The admin's command search (decided 2026-12-21): the pages the side menu offers this staff member (admin-pages.ts), the pages under them by the same role rule, and two actions. English only. |

**`apps/dashboard/src/lib/nav/`**

| File | What it is for |
| --- | --- |
| `app-search.tsx` | The dashboard's command search (decided 2026-12-21): what the side menu and the user menu offer, by the same rules (workspace-pages.ts for the workspace; the account's pages by role), the places inside a page, the person's other workspaces, and a few actions. |
| `menu-settings.dialog.tsx` | Choosing what the side menu shows in this workspace (decided 2026-12-24): a switch for each group of pages the person has, on until they turn it off. |
| `use-hidden-groups.ts` | The side-menu groups a person chose to hide in a workspace (decided 2026-12-24, the owner: a person shows only what they use). |
| `use-nav-context.ts` | What decides the workspace's pages for this person: the one place it is read, for the side menu, the search and the Dashboard alike. |
| `use-nav-groups.ts` | Which side-menu groups are open (decided 2026-12-22): what the person chose, kept in this browser; a group they never touched is open only while it holds the page they are on, and reaching a page opens its group, so the current page is never hidden. |
| `workspace-pages.ts` | The workspace's pages, in the side menu's order, and who sees each (decided 2026-12-21): the one list the side menu and the command search read, so a page is never offered where its link is not. |

**`packages/ui/src/components/app/`**

| File | What it is for |
| --- | --- |
| `command-search.tsx` | The app's command search (decided 2026-12-21): a button in the top bar, and ⌘K or Ctrl+K (or "/" outside a field) anywhere, opens it. |

**`packages/ui/src/components/ui/`**

| File | What it is for |
| --- | --- |
| `command.tsx` | shadcn's command menu (cmdk), restyled to the component sheet: menus rounded-xl, items 44px, no opacity for disabled. |

**`packages/ui/src/lib/`**

| File | What it is for |
| --- | --- |
| `search-rules.ts` | How the command search matches what is typed (command-search.tsx). Pure. |

**Tests**

- `apps/admin/e2e/search.spec.ts`
- `apps/admin/src/lib/admin-search.test.tsx`
- `apps/dashboard/src/lib/nav/app-search.test.tsx`
- `apps/dashboard/src/lib/nav/menu-settings.dialog.test.tsx`
- `apps/dashboard/src/lib/nav/use-hidden-groups.test.ts`
- `apps/dashboard/src/lib/nav/use-nav-groups.test.ts`
- `apps/dashboard/src/lib/nav/workspace-pages.test.ts`
- `packages/ui/src/components/app/command-search.test.tsx`
- `packages/ui/src/lib/search-rules.test.ts`
<!-- /code-map -->
