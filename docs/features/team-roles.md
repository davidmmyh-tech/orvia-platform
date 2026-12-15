# Team roles

**Apps:** api, dashboard, admin
**Status:** built 2026-12-15 (plan 08, step 7), behind `agents`. A campaign's plan gives hired roles their tasks (plan-and-tasks.md); the tasks do not run yet.

## Purpose

Your team is a set of roles, and a workspace hires the ones it needs. A role is instructions plus an output shape, not an agent that acts on its own: it runs no loop and decides no next step. Hiring says who a campaign's work may be given to.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Team)
    D->>A: team_get
    A-->>D: the four roles, which are hired, whether the caller may hire
    D->>A: team_hire (a role)
    A->>A: save, once (hiring again changes nothing)
    A-->>D: the team as saved
    D->>A: team_letGo (a role)
    A-->>D: the team as saved
```

- **Four roles** (decided 2026-12-13): Strategist, Copywriter, Social manager and Designer.
  - The Strategist turns a campaign's goal into a plan.
  - The Copywriter writes long copy.
  - The Social manager writes and plans posts; it posts nothing.
  - The Designer makes designs, product shots and 3D models (ai-media.md).
- **There is no Analyst role:** analysis is asked in a campaign's chat (ai-and-chat.md), and the team page says so. The Web builder is later and is shown nowhere.
- **Roles are code**, in `roles.ts`: an id, the instructions said to the model after the brief, what a task of it ends as (a plan, a text, or a picture or 3D model) and the most tokens it writes. Every role is told the same limits as the campaign chat: work from the brief and the task, state no fact it was not given, and never say something was published. A missing fact is left as a `[bracketed]` placeholder for the person.
- **The landing and the sign-in panel show the same four.** The landing's team section adds one more card, "Analysis, in the chat", which is not a role. Its role ids are limited to these five in `@orvia/content`.
- **The apps hold the names and summaries**, keyed by the role's id (dashboard: `roles.*` in English and Arabic; admin: in place).
- **Hiring costs nothing and no package limits it** (decided 2026-12-13). A role's work is charged in AI credits when it runs. It is open also once a plan has ended, like editing anything else in the workspace.
- **Each workspace has its own team.** A new workspace has hired nobody.
- **Hiring and letting go are safe to repeat.** A role already hired stays as first hired (who, when); letting go a role not hired changes nothing. A role let go can be hired again at any time.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/team` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place |
| admin | `/ai` (the card "The team's roles") | staff, `admin` | `editor`: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/team` | `team_get` | anyone who can open the workspace |
| `PUT /v1/workspaces/{workspaceId}/team/roles/{roleId}` | `team_hire` | the account's owner and admins |
| `DELETE /v1/workspaces/{workspaceId}/team/roles/{roleId}` | `team_letGo` | the account's owner and admins |
| `GET /v1/admin/team-numbers` | `teamNumbers_get` | staff, `admin` |

Every customer route answers `team_closed` while the flag is off. A role id that is not one of the four answers `not_found`.

## Actions

```mermaid
flowchart LR
    nav[side bar: Your team] --> page[/w/id/team]
    page --> hire[Hire on a role's card] --> page
    page --> go[Let go on a hired role's card] --> page
    page --> ask[Looking for analysis: Open campaigns] --> campaigns[/w/id/campaigns]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| See the team | side bar, **Your team** (shown while `agents` is on); members | `team_get` | the page's loader | each role's card: name, what it does, **Hired** or **Not hired**, who hired it and when. Failed: what happened and **Try again** |
| Hire a role | its card, **Hire**; owner and admins | `team_hire` | that button is busy, the others wait | the card shows **Hired**. A refusal shows above the cards |
| Let a role go | its card, **Let go**; owner and admins | `team_letGo` | as hiring | the card shows **Not hired** |
| Ask for analysis | the notice under the cards | none | — | the workspace's campaigns |

A member sees the cards without the buttons, and is told who hires.

## Data

```mermaid
erDiagram
    Workspace ||--o{ TeamRole : hired
    User ||--o{ TeamRole : "hired by, cleared when the person is deleted"
```

A `TeamRole` is one hired role of one workspace: the role's id, when it was hired and by whom. Letting a role go deletes its row; rule `team.roles` deletes the rest with the workspace.

## Admin monitoring and controls

- **Kill switch:** the flag `agents`. Off: the team page is hidden and its routes refuse; hired roles stay saved. From step 8 it also stops work being given to roles.
- **Numbers** on `/ai`: workspaces that hired at least one role, of all workspaces, and how many hired each role.
- **Log:** `team.role_hired` and `team.role_let_go`, with the account, the workspace and the role.
- No recovery action and no limit: hiring runs no job and costs nothing.

## Release

Ship with `agents` off. Turn it on with step 8, when hired roles are given work: before that the page lets people hire a team that does nothing yet. To stop it, turn the flag off; nothing needs clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/team.ts
files:
  apps/api/prisma/schema/team.prisma
  apps/api/src/modules/core/team/**
  !apps/api/src/modules/core/team/domain/plan*
  apps/api/src/modules/customer/team/**
  !apps/api/src/modules/customer/team/features/plan/**
  apps/api/src/modules/admin/team/**
  apps/api/test/integration/team.int-spec.ts
  apps/dashboard/src/modules/team/**
  !apps/dashboard/src/modules/team/features/plan/**
  !apps/dashboard/src/modules/team/shared/plan*
  apps/dashboard/src/lib/roles/**
  apps/dashboard/e2e/team.spec.ts
  apps/admin/src/modules/ai/features/team-numbers/**
  apps/admin/src/modules/ai/shared/team-numbers.service.ts
uses:
  core/flags: `agents` turns the team on
  core/accounts: who is a member of the workspace, and with which role
  core/auth: the signed-in person who hires
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/team.ts`. A workspace's team (docs/features/team-roles.md): which roles it hired. Hiring costs nothing and no plan limits it; what a role's work costs is charged when it runs.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `team-numbers/team-numbers.tsx` | Hiring, for staff (team-roles.md): how many workspaces hired a team, and each role. Counts only. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `team-numbers.service.ts` | How many workspaces hired a team, and each role (team-roles.md). Counts only. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `team.prisma` | A role a workspace hired (docs/features/team-roles.md): one row per workspace and role. The roles themselves are code (modules/core/team/domain/roles.ts); letting a role go deletes its row. |

**`apps/api/src/modules/admin/team/`**

| File | What it is for |
| --- | --- |
| `team.module.ts` | Staff's view of hiring (docs/features/team-roles.md): numbers only. The kill switch is the `agents` flag. |

**`apps/api/src/modules/admin/team/features/`**

| File | What it is for |
| --- | --- |
| `team-numbers/team-numbers.controller.ts` | Hiring's numbers for staff (docs/features/team-roles.md). Counts only. |

**`apps/api/src/modules/core/team/`**

| File | What it is for |
| --- | --- |
| `retention.ts` | The roles a workspace hired (docs/features/team-roles.md). |
| `team.module.ts` | Public surface for other modules (they import only this file). |

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `roles.ts` | The roles of the marketing team (docs/features/team-roles.md): what each is told, what it gives back and the most it writes. A role is instructions plus an output shape; it runs no loop and decides no next step. |  |
| `team.dto.ts` | What the team routes answer (docs/features/team-roles.md, Routes). |  |
| `team.events.ts` | Log event names for hiring (backend-logging skill). Ids and the role only. |  |
| `team.ts` | A workspace's team (docs/features/team-roles.md): which roles it hired. Hiring costs nothing and no plan limits it; what a role's work costs is charged when it runs. | `TeamRole` |

**`apps/api/src/modules/customer/team/`**

| File | What it is for |
| --- | --- |
| `team.module.ts` | Dashboard routes for a workspace's team: its roles, hiring and letting go, and a campaign's plan. |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `team/team.controller.ts` | A workspace's team (docs/features/team-roles.md). Anyone who can open the workspace sees it; the account's owner and admins hire and let go. |

**`apps/dashboard/src/lib/roles/`**

| File | What it is for |
| --- | --- |
| `role-ids.ts` | The team's roles in the API's order (`ROLE_IDS` in the API's `core/team/domain/roles.ts`), for the screens shown before sign-in, which cannot ask the API. Signed in, a page shows the roles the API answers. |
| `role-messages.ts` | The team's roles, by the id the API answers (`roles.<id>.name`, `roles.<id>.summary`): the one place the dashboard names them. Arabic copy needs native review before launch. |

**`apps/dashboard/src/modules/team/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the team module. Other code imports only from here. |
| `messages.ts` | Team module strings (`team.*`); the roles' names and summaries are `roles.*`. Arabic copy needs native review before launch. |
| `routes.tsx` | Your team (team-roles.md, Routes). A workspace the user cannot open sends them home. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `roster/team.page.tsx` | Your team (team-roles.md): every role with what it does, and whether this workspace hired it. The owner and admins hire and let go; a member reads. |
| `roster/use-team.ts` | A workspace's team (team-roles.md): its roles, and hiring or letting one go. The API answers the whole team after each change, so the page shows what was saved. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `team-queries.ts` | The team's read, with its cache key: a workspace's roles and which are hired. |
| `team.service.ts` | API calls of the team module. Hooks and queries call these, never `api` directly. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/auth` | the signed-in person who hires | `AuthenticatedUser`, `CurrentUser` |
| `core/flags` | `agents` turns the team on | `FeatureFlags` |

**Tests**

- `apps/admin/src/modules/ai/features/team-numbers/team-numbers.test.tsx`
- `apps/api/src/modules/core/team/domain/roles.spec.ts`
- `apps/api/test/integration/team.int-spec.ts`
- `apps/dashboard/e2e/team.spec.ts`
- `apps/dashboard/src/modules/team/features/roster/team.page.test.tsx`
<!-- /code-map -->
