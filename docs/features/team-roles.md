# Team roles

**Apps:** api, dashboard, admin
**Status:** built 2026-12-15 (plan 08, step 7), behind `agents`. Changed the same day: every workspace starts with the whole team. A campaign's plan gives the team its tasks, and the worker runs them (plan-and-tasks.md).

## Purpose

Your team is a set of roles, and every workspace has all of them from the start. A role is instructions plus an output shape, not an agent that acts on its own: it runs no loop and decides no next step. A workspace that does not want a role lets it go; who is on the team says who work may be given to.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Team)
    D->>A: team_get
    A-->>D: the four roles (all on the team unless let go), whether the caller may change it
    D->>A: team_letGo (a role)
    A->>A: save the choice (letting go again changes nothing)
    A-->>D: the team as saved
    D->>A: team_hire (a role that was let go)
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
- **The team comes hired** (decided 2026-12-15, in place of hiring role by role): a new workspace has every role, with nothing to do first. Hiring had no cost and no limit, so it was a step with no decision in it, and it stood between a person and their first draft.
- **Each workspace has its own team.** Letting a role go stops new work being given to it: the Strategist leaves it out of plans, and a task already given to it fails with `role_not_hired` until it is hired back.
- **Hiring back and letting go are safe to repeat.** The page shows who is on the team, never who hired whom (decided 2026-12-15).

## The room

- **The team page is a room in 3D** (decided 2026-12-15), edge to edge in the shell: a desk for every role and the people on the team walking between them. Choosing a person is how someone reaches that role.
- **People are drawn in code** from simple shapes (react-three-fiber), with no model files. The shirt and the screen are the role's colour from `@orvia/brand`; skin and hair are natural tones kept in `room-rules.ts`, which are not brand colours.
- **Every person and empty desk has a name tag that is a real button**, so the room works by keyboard and screen reader. Where 3D cannot be drawn, or drawing fails, the same buttons stand as a plain list and nothing is missing.
- **The room fits the page:** one row of desks on a wide page, two columns on a phone, and the camera stands back until everyone is in view. With reduced motion nobody walks.
- **A role that was let go leaves an empty desk** with its name on it, which is where it is hired back.
- **Each name tag says where that person's tasks are** (built 2026-12-15). Only drafts waiting for review ask for attention: a framed marker with a soft beat (still under reduced motion). Being made, queued, waiting for another task and failed are one quiet line under it. Someone who is making a draft stays at their desk. The API counts them (`tasks` on each role); the room reads again every 5 seconds while anyone is working or has work in line.
- The 3D library is fetched only when the room opens.

## Talking to a role

- **Each role can be worked with alone** (decided 2026-12-15): choosing a person offers **Talk to** and **See their work**.
- **A conversation is about one campaign, or about nothing in particular.** There is one per role and subject, shared by everyone in the workspace.
- **The role answers as a specialist** in its own craft, from the brief and, for a campaign, its goal and working summary. It names the role that does a piece of work that is not its own, and works under the team's limits (no fact it was not given, nothing said to be published).
- **An answer is an AI action** (`team.talk`) charged by what it cost; about a campaign, it adds to that campaign's credits. It reads the last ten messages.
- **The question and the answer are saved together.** When no answer comes nothing is saved, and the question stays in the box to ask again. The answer is not streamed.
- **A role that was let go is not talked to** (`role_not_hired`); what was said and made before stays readable.
- **A role's work window shows only what waits for review** (decided 2026-12-15): each draft is approved or sent back right there (plan-and-tasks.md, Reviewing a draft). **View work history** opens a page with every task the role was given across campaigns, cancelled ones left out: its state and its latest draft once there is one. The Strategist's work is each campaign's plan, so its list points there.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/team/{roleId}/work` | anyone who can open the workspace | as the team page; a role that does not exist: said on the page |
| dashboard | `/w/{workspaceId}/team` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place |
| admin | `/ai` (the card "The team's roles") | staff, `admin` | `editor`: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/team` | `team_get` | anyone who can open the workspace |
| `PUT /v1/workspaces/{workspaceId}/team/roles/{roleId}` | `team_hire` | the account's owner and admins |
| `DELETE /v1/workspaces/{workspaceId}/team/roles/{roleId}` | `team_letGo` | the account's owner and admins |
| `GET /v1/workspaces/{workspaceId}/team/roles/{roleId}/chat` | `roleChat_get` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/roles/{roleId}/chat` | `roleChat_ask` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/team/roles/{roleId}/outputs` (`?status=in_review` for what waits for review) | `roleOutputs_list` | anyone who can open the workspace |
| `GET /v1/admin/team-numbers` | `teamNumbers_get` | staff, `admin` |

Every customer route answers `team_closed` while the flag is off. A role id that is not one of the four answers `not_found`.

## Actions

```mermaid
flowchart LR
    nav[side bar: Your team] --> room[/w/id/team: the room]
    room --> person[a person or an empty desk]
    person --> talk[Talk to] --> ask[ask, about a campaign or nothing in particular] --> talk
    person --> work[See their work] --> plan[/w/id/campaigns/id/plan]
    person --> go[Let go / Hire back] --> person
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| See the team | side bar, **Your team** (shown while `agents` is on); members | `team_get` | the page's loader | the room, with a name tag on every person and empty desk. Failed: what happened and **Try again** |
| Choose someone | a person or their name tag; members | none | — | their name, what they do, **On your team** or **Let go**, and what can be done with them |
| Talk to a role | **Talk to**; members | `roleChat_get`, then `roleChat_ask` | the conversation's loader; then the question shows at once with "is writing" | the answer under the question. No answer: why, above the box, and the question stays. Not loaded: **Try again**. Empty: what this role is good at |
| Choose what it is about | **About**, in the conversation; members | `roleChat_get` | the conversation's loader | that subject's own conversation |
| See a role's work | **See their work**; members | `roleOutputs_list` | a loader | the drafts in review, each with **Approve** and **Ask for changes**; a picture with what it was made from; **View work history** (`/w/{workspaceId}/team/{roleId}/work`, every task). None: what brings work here, and **Open campaigns** |
| Let a role go | **Let … go**; owner and admins | `team_letGo` | the button is busy | **Let go**, and their desk stands empty. A refusal shows in the same window |
| Hire a role back | an empty desk, **Hire … back**; owner and admins | `team_hire` | as letting go | **On your team**, and they are back in the room |

A member sees no button to change the team, and is told who chooses it.

## Data

```mermaid
erDiagram
    Workspace ||--o{ TeamRole : hired
    User ||--o{ TeamRole : "changed by, cleared when the person is deleted"
    Workspace ||--o{ RoleChat : has
    Campaign |o--o{ RoleChat : "is about"
    RoleChat ||--o{ RoleChatMessage : has
```

A `TeamRole` is a workspace's choice about one role: let go or hired back, when and by whom. A role with no row is on the team: nothing is stored for a team nobody changed, so there is one place that says who is hired (`Team.hired`) and nothing to seed when a workspace is made. Rule `team.roles` deletes the rows with the workspace.

A `RoleChat` is a workspace's conversation with one role about one subject (`scope`: `general`, or a campaign's id), and a `RoleChatMessage` a question or an answer with the credits it used. Rules `team.role_chats` and `team.role_chat_messages`: they go with the workspace, and a conversation about a campaign goes with that campaign. Message text is never logged.

## Admin monitoring and controls

- **Kill switch:** the flag `agents`. Off: the team page is hidden and its routes refuse; each workspace's choices stay saved, and no new task starts.
- **Numbers** on `/ai`: workspaces with at least one role on the team, of all workspaces, and how many have each role.
- **Log:** `team.role_hired` and `team.role_let_go`, with the account, the workspace and the role; `role_chat.answered` and `role_chat.failed`, with the role, whether it was about a campaign, and the credits.
- **Talking is stopped** by the same flag, and by the AI switches every AI action obeys (the daily cap, the provider balance). Its calls are in the AI records as `team.talk`.
- No recovery action and no limit: hiring runs no job and costs nothing.

## Release

Ship with `agents` off. Turn it on when drafts can be reviewed (plan-and-tasks.md, Release). To stop it, turn the flag off; nothing needs clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/team.ts
files:
  apps/api/prisma/schema/team.prisma
  apps/api/src/modules/core/team/**
  !apps/api/src/modules/core/team/domain/plan*
  !apps/api/src/modules/core/team/domain/task*
  !apps/api/src/modules/core/team/domain/post*
  !apps/api/src/modules/core/team/domain/design*
  !apps/api/src/modules/core/team/jobs/**
  !apps/api/src/modules/core/team/team.jobs.module.ts
  apps/api/src/modules/customer/team/**
  !apps/api/src/modules/customer/team/features/plan/**
  !apps/api/src/modules/customer/team/features/tasks/**
  !apps/api/src/modules/customer/team/features/posts/**
  apps/api/src/modules/admin/team/**
  !apps/api/src/modules/admin/team/domain/team-tasks*
  !apps/api/src/modules/admin/team/features/tasks/**
  apps/api/test/integration/team.int-spec.ts
  apps/api/test/integration/role-chats.int-spec.ts
  apps/dashboard/src/modules/team/**
  !apps/dashboard/src/modules/team/features/plan/**
  !apps/dashboard/src/modules/team/shared/task*
  !apps/dashboard/src/modules/team/shared/use-task-review.ts
  !apps/dashboard/src/modules/team/shared/change-note.schema.ts
  !apps/dashboard/src/modules/team/shared/plan*
  apps/dashboard/src/lib/roles/**
  apps/dashboard/e2e/team.spec.ts
  apps/admin/src/modules/ai/features/team-numbers/**
  apps/admin/src/modules/ai/shared/team-numbers.service.ts
uses:
  core/flags: `agents` turns the team on
  core/accounts: who is a member of the workspace, and with which role
  core/auth: the signed-in person who hires
  core/ai: a role's answer is an AI action, and a conversation may be about a campaign
  core/brief: every answer starts from the workspace's brief
  providers/ai: the turns a role is sent
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/team.ts`. A workspace's team (docs/features/team-roles.md). Every workspace starts with the whole team: a role is hired unless someone let it go, and can be hired back.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `team-numbers/team-numbers.tsx` | The teams, for staff (team-roles.md): how many workspaces have anyone on the team, and each role. Counts only. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `team-numbers.service.ts` | How many workspaces hired a team, and each role (team-roles.md). Counts only. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `team.prisma` | A workspace's choice about a role (docs/features/team-roles.md). Every workspace starts with the whole team (decided 2026-12-15): a role with no row is hired. |

**`apps/api/src/modules/admin/team/`**

| File | What it is for |
| --- | --- |
| `team.module.ts` | Staff's view of hiring (docs/features/team-roles.md) and of the tasks (docs/features/plan-and-tasks.md): numbers, and recovery of failed and stuck tasks. The kill switch is the `agents` flag. |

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
| `role-chat-rules.ts` | The rules of talking to one role (docs/features/team-roles.md, Talking to a role): what the role is told, what it reads of the conversation, and the limits. Pure, so each is tested alone. |  |
| `role-chat.dto.ts` | What the routes of one role answer (docs/features/team-roles.md, Routes): its conversation. |  |
| `role-chats.ts` | Working with one role alone (docs/features/team-roles.md, Talking to a role): a conversation with it, in general or about one campaign, where it answers as a specialist in its craft, and the work it made. | `RoleChat`, `RoleChatMessage` |
| `roles.ts` | The roles of the marketing team (docs/features/team-roles.md): what each is told, what it gives back and the most it writes. A role is instructions plus an output shape; it runs no loop and decides no next step. |  |
| `team.dto.ts` | What the team routes answer (docs/features/team-roles.md, Routes). |  |
| `team.events.ts` | Log event names for hiring (backend-logging skill). Ids and the role only. |  |
| `team.ts` | A workspace's team (docs/features/team-roles.md). Every workspace starts with the whole team: a role is hired unless someone let it go, and can be hired back. | `TeamRole` |

**`apps/api/src/modules/customer/team/`**

| File | What it is for |
| --- | --- |
| `team.module.ts` | Dashboard routes for a workspace's team: its roles, hiring and letting go, a campaign's plan, and working with one role alone. |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `roles/roles.controller.ts` | Working with one role alone (docs/features/team-roles.md, Talking to a role): its conversation and its work. Anyone who can open the workspace may ask and read. |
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
| `routes.tsx` | Your team (team-roles.md, Routes): the team room, edge to edge in the shell. A workspace the user cannot open sends them home. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `history/role-history.page.tsx` | One role's work history (team-roles.md, The room): every task it was given across the workspace's campaigns, with where each stands and its latest draft. |
| `room/human.tsx` | A person, built from simple shapes: head with hair and eyes, neck, shirt, arms with hands, trousers and shoes. Walks its loop (room-rules) with the arms and legs swinging, and stands at its desk in between. |
| `room/role-talk.dialog.tsx` | Talking to one role (team-roles.md, Talking to a role): choose what it is about (a campaign, or nothing in particular), read the conversation and ask. UI only; see useRoleTalk. |
| `room/role-work.dialog.tsx` | One role's work (team-roles.md, The room): the drafts that wait for review, each with Approve and Ask for changes, and the way to its whole work history. UI only; see useRoleWork. |
| `room/room-rules.ts` | The team room's layout and motion (team-roles.md, The room): where each role's desk stands, the loop each person walks, and where a person is at a moment. Pure, so each rule is tested alone; nothing here draws. |
| `room/room-scene.tsx` | The team room in 3D (team-roles.md, The room): a floor, a back wall, a desk for every role and the people on the team walking between their desks. |
| `room/room.page.tsx` | Your team as a room (team-roles.md, The room): the page is the room, edge to edge, with the people on the team at their desks and walking. |
| `room/use-role-talk.ts` | A conversation with one role (team-roles.md, Talking to a role): what it is about (a campaign, or nothing in particular), its messages, and asking. |
| `room/use-role-work.ts` | What one role made (team-roles.md, Talking to a role): the drafts that wait for a person's review. No markup. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `role-queries.ts` | The reads for one role, with their cache keys: its conversation (general, or about a campaign) and its work (what needs review, or all of it). |
| `role-tasks.tsx` | Where a role's open tasks are (team-roles.md, The room). Only what waits for the person asks for attention: a framed marker with a soft beat (still under reduced motion). |
| `role.service.ts` | API calls for working with one role alone (team-roles.md, Talking to a role): its conversation and its work. |
| `team-queries.ts` | The team's read, with its cache key: a workspace's roles, which are hired and where each one's tasks are. |
| `team.service.ts` | API calls of the team module. Hooks and queries call these, never `api` directly. |
| `use-team.ts` | A workspace's team (team-roles.md): its roles, and hiring or letting one go. The API answers the whole team after each change, so the page shows what was saved. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/ai` | a role's answer is an AI action, and a conversation may be about a campaign | `AiRunner`, `CHOICES_NOTE`, `Campaigns`, `MAKES_NOTE`, `splitChoices` |
| `core/auth` | the signed-in person who hires | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | every answer starts from the workspace's brief | `Briefs` |
| `core/flags` | `agents` turns the team on | `FeatureFlags` |
| `providers/ai` | the turns a role is sent | `TextTurn` |

**Tests**

- `apps/admin/src/modules/ai/features/team-numbers/team-numbers.test.tsx`
- `apps/api/src/modules/core/team/domain/role-chat-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/roles.spec.ts`
- `apps/api/test/integration/role-chats.int-spec.ts`
- `apps/api/test/integration/team.int-spec.ts`
- `apps/dashboard/e2e/team.spec.ts`
- `apps/dashboard/src/modules/team/features/history/role-history.page.test.tsx`
- `apps/dashboard/src/modules/team/features/room/room-rules.test.ts`
- `apps/dashboard/src/modules/team/features/room/room.page.test.tsx`
<!-- /code-map -->
