# Workspace home (the Dashboard)

**Apps:** dashboard
**Status:** built (decided 2026-12-22; at `/dashboard` since 2026-12-23)

## Purpose

A workspace's summary, the **Dashboard** at `/w/{workspaceId}/dashboard`. It was the workspace's first page until 2026-12-23, when the Team chat became the home (onboarding.md). In one look the person sees what waits for them, what the team is doing, how the store and the social channels did this week, and what goes out next, and each part leads to the page where it is handled. It asks the API nothing of its own: each part shows an answer a page already reads, so a number on the home is always the number on its page.

## Main flow

```mermaid
flowchart TD
    open["/w/id/dashboard"] --> greet[Greeting, day, workspace; Ask in the Team chat, Your campaigns]
    greet --> brief{workspace_brief on, brief not ready?}
    brief -- yes --> prompt[BriefPrompt]
    greet --> flags{flags open}
    flags -- agents --> needs[Waiting for you + Your team now]
    flags -- sites --> store[Your store, last 7 days + its state]
    flags -- agents and social_publishing --> social[Social, last 7 days]
    flags -- agents --> next[Coming up]
    flags -- agents or sites --> soon[Coming soon to Orvistra]
```

- **Each part is drawn by the module that owns its data** (`NeedsYou`, `TeamNow` from team; `StoreWeek` from catalog with `StoreStatus` from site; `SocialWeek` from analytics; `ComingUp` from calendar) and handed in by the workspace route. The page lays out what it is given and closes up what it is not, so a part goes with its feature's flag exactly as its page does in the side menu (`lib/nav/workspace-pages.ts`).
- **Each part loads, fails and retries on its own**: a part that fails says so with Try again, and the rest of the home stays usable. Their text is one catalog, `home.*` (`lib/home/home-messages.ts`).
- **The week is the last 7 days beside the 7 before**, as the API works it out for the sales page (`period=7d`, in the store's time zone) and the analytics overview (`period=7d`).
- **The greeting** reads the person's own clock once when the page opens (morning from 5, afternoon from 12, evening from 18) and their first name; with no name it greets without one.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/dashboard` | a signed-in user who can open the workspace | signed out: `/sign-in?redirect=…`; another workspace: `/` |

**API** (all read by the pages they sum up; none is the home's own)

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/team/tasks?group=needs_you` | `task_list` | anyone in the workspace |
| `GET /v1/workspaces/{workspaceId}/team` | `team_get` | anyone in the workspace |
| `GET /v1/workspaces/{workspaceId}/sales?period=7d` | `sales_get` | anyone in the workspace; money only for the owner and admins |
| `GET /v1/workspaces/{workspaceId}/orders/counts` | `orders_counts` | anyone in the workspace |
| `GET /v1/workspaces/{workspaceId}/store` | `store_get` | anyone in the workspace |
| `GET /v1/workspaces/{workspaceId}/analytics/overview?period=7d` | `analytics_overview` | anyone in the workspace |
| `GET /v1/workspaces/{workspaceId}/posts` (from now, 7 days on) | `posts_list` | anyone in the workspace |
| `GET /v1/workspaces/{workspaceId}/brief` (the prompt while the brief is not ready) | `brief_get` | anyone in the workspace |

## Actions

```mermaid
flowchart LR
    home["/w/id/dashboard"] --> chat[Ask in the Team chat] --> chatPage["/w/id: the chat"]
    home --> campaigns[Your campaigns] --> campaignsPage["/w/id/campaigns"]
    home --> review[a task in Waiting for you] --> dialog[its review, in place]
    home --> orders[new orders pill] --> ordersPage[/w/id/orders/]
    home --> stock[out of stock or low pill] --> products[/w/id/products/]
    home --> connect[Connect a channel] --> channels[/w/id/channels/]
    home --> see[each part's link] --> page[the page it sums up]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Review a task | a row of Waiting for you, anyone | the task review's own calls | as on the tasks page | the review dialog opens over the home |
| Open a page | each part's head link, the pills, the quick actions | — | — | the page it names |
| Try again | a part that failed | that part's read | the part's loader | the part, or its failure again |

## Rules and edge cases

- **Waiting for you** lists the first 5 tasks (drafts in review, then failed tasks, then tasks paused for something the person can end) and counts the rest (the API's `needsYou`). Under them, since 2026-12-25 (plan 17 stage 2), what waits elsewhere, each a counted row that leads to its page: products the Store manager prepared (the drafts `catalog_listDrafts` answers as done; the products page), a proposal for the store's site (`siteFill_get`, an open proposal; the editor; the owner and admins, who decide it) and draft pages the team wrote (`teamDrafts` of `pages_list`; the pages list; those who may change pages). Each count is its own module's, from what its API answers (`useDraftsWaiting`, `useSiteWaiting`), and a row with nothing is left out. The badge in the heading is all of it; the section is empty only when nothing waits anywhere. These rows are silent while they load or when they did not: their pages show every state. The Tasks count in the side menu is tasks only. A row shows what the task asks for, its role, its campaign and when it changed.
- **Your team now** lists the roles of the team page (not the Team chat) with where each one's tasks are, or that it has none.
- **Your store:** a member's answer has no money, so the money cards are left out. A store that is not set up says so once, on its state line, and shows no numbers. New orders to approve, products out of stock and products running low show as pills only when there are some.
- **Social:** with no channel connected, the way to connect one instead of empty numbers.
- **Coming up** shows the next 4 posts still to go out in the next 7 days (published, failed and missed posts are the calendar's), each marked when something stands in its way.
- **Coming soon to Orvistra** (decided 2026-12-26), last on the page: a card for each page the side menu marks "Soon" (`soon` in `workspace-pages.ts`, the one list), leading to that page. It asks the API nothing and promises no date.
- Arabic: the greeting is Egyptian ("صباح الخير يا …"); the layout mirrors with logical classes.

## Links

- Side menu and search: [command-search.md](command-search.md)
- Sales numbers: [commerce/sales.md](commerce/sales.md)

## Code map

<!-- code-map
start: apps/dashboard/src/modules/workspace/features/workspace-home/workspace-home.page.tsx
files:
  apps/dashboard/src/modules/workspace/features/workspace-home/**
  apps/dashboard/src/lib/home/**
  apps/dashboard/src/modules/team/features/home/**
  apps/dashboard/src/modules/catalog/features/home/**
  apps/dashboard/src/modules/site/features/home/**
  apps/dashboard/src/modules/analytics/features/home/**
  apps/dashboard/src/modules/calendar/features/home/**
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/dashboard/src/modules/workspace/features/workspace-home/workspace-home.page.tsx`. A workspace's home (workspace-home.md): a greeting, then what needs the person and how things stand at a glance.

**`apps/dashboard/src/lib/home/`**

| File | What it is for |
| --- | --- |
| `home-messages.ts` | A workspace's home (`home.*`): its greeting and the text of each module's part on it. One catalog for the page, whichever module draws the part. |
| `home-parts.tsx` | What the parts of a workspace's home share (workspace-home.md): a section with its heading and a way to the page it sums up, and how a part loads and fails. UI only. |

**`apps/dashboard/src/modules/analytics/features/`**

| File | What it is for |
| --- | --- |
| `home/social-week.tsx` | On a workspace's home (workspace-home.md): the social channels' last 7 days beside the 7 before, from the analytics overview's own answer. With no channel connected, the way to connect one. |

**`apps/dashboard/src/modules/calendar/features/`**

| File | What it is for |
| --- | --- |
| `home/coming-up.tsx` | On a workspace's home (workspace-home.md): the next posts planned, earliest first, each with what stands in its way if anything does, a word for one that goes out as a video, and the way to the calendar. UI only. |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `home/store-week.tsx` | On a workspace's home (workspace-home.md): the store's last 7 days beside the 7 before, from the sales page's own answer, and what needs doing (new orders, stock out or low). |
| `home/use-drafts-waiting.ts` | How many of the Store manager's drafts wait for the person's answer (commerce/store-manager.md): the ones the API lists as `done` and not decided. For the Dashboard's "Waiting for you". |

**`apps/dashboard/src/modules/site/features/`**

| File | What it is for |
| --- | --- |
| `home/store-status.tsx` | On a workspace's home (workspace-home.md): whether the store is live, as the API works it out, with the way to its website page, and to the store itself once it is public. One line. |
| `home/use-site-waiting.ts` | What of the store's site waits for the person, for the Dashboard's "Waiting for you": a proposal the Web designer made for a public store (sites/fill.md), which the owner and admins approve or discard, and the pages the team wrote that are still drafts (sites/custom-pages.md; the API's count, `teamDrafts`), which those who may change pages publish. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `home/needs-you.tsx` | On a workspace's home (workspace-home.md): everything that waits for the person. |
| `home/team-now.tsx` | On a workspace's home (workspace-home.md): each role of the team and where its tasks are, what waits for the person first. Read again while anyone works (teamQuery). |

**`apps/dashboard/src/modules/workspace/features/`**

| File | What it is for |
| --- | --- |
| `workspace-home/coming-soon.tsx` | What is coming, on the Dashboard (workspace-home.md): each page the side menu marks "Soon", in a line, leading to the page that says more. |
| `workspace-home/home-rules.ts` | What the home's greeting reads from the person's own clock and name. Pure. |
| `workspace-home/workspace-home.page.tsx` | A workspace's home (workspace-home.md): a greeting, then what needs the person and how things stand at a glance. |

**Tests**

- `apps/dashboard/src/modules/analytics/features/home/social-week.test.tsx`
- `apps/dashboard/src/modules/calendar/features/home/coming-up.test.tsx`
- `apps/dashboard/src/modules/catalog/features/home/store-week.test.tsx`
- `apps/dashboard/src/modules/catalog/features/home/use-drafts-waiting.test.tsx`
- `apps/dashboard/src/modules/site/features/home/store-status.test.tsx`
- `apps/dashboard/src/modules/site/features/home/use-site-waiting.test.tsx`
- `apps/dashboard/src/modules/team/features/home/team-home.test.tsx`
- `apps/dashboard/src/modules/workspace/features/workspace-home/coming-soon.test.tsx`
- `apps/dashboard/src/modules/workspace/features/workspace-home/workspace-home.page.test.tsx`
<!-- /code-map -->
