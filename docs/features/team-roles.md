# Team roles

**Apps:** api, dashboard, admin
**Status:** built 2026-12-15 (plan 08, step 7), behind `agents`. A campaign's plan gives the team its tasks, and the worker runs them (plan-and-tasks.md). Changed 2026-12-16: letting a role go and hiring it back were removed; the Product designer and its studio were built. Owed: native review of the Arabic copy, and the live 3D checks (docs/providers/runware/README.md, Live checks owed).

## Purpose

Your team is a set of roles, and every workspace has all of them. A role is instructions plus an output shape, not an agent that acts on its own: it runs no loop and decides no next step.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Team)
    D->>A: team_get
    A-->>D: the seven roles, each with where its tasks are
    D->>A: roleChat_ask (a role, about a campaign or nothing in particular)
    A-->>D: the answer, as it is written
    D->>A: roleOutputs_list (a role)
    A-->>D: its work, to review or to look back on
```

- **Seven roles**: Team lead, Copywriter, Social manager and Designer (decided 2026-12-13), the Product designer (decided 2026-12-16), the Store manager and the Web designer (decided 2026-12-19).
  - The Team lead (it was the Strategist until 2026-12-21, plan 15) speaks in the chat, hands work to the right role, and writes a campaign's plan. It is not on the team page and cannot be talked to there (owner, 2026-12-21): its place is the chat.
  - The Copywriter writes long copy.
  - The Social manager writes and plans posts; it posts nothing.
  - The Designer makes the designs for a campaign's posts (ai-media.md).
  - The Product designer makes product shots and 3D models of a product. It is asked directly and is never part of a plan (below).
  - The Store manager turns what a person says about a product into a product ready for the store, for them to approve. It is asked from the products pages and is never part of a plan ([commerce/store-manager.md](commerce/store-manager.md)). Its id is `store`.
  - The Web designer drafts the store's site: its texts, which sections show and how they are laid out. It is asked from the site's editor ([sites/fill.md](sites/fill.md)). It also writes the store's custom pages, asked from a page's editor or by a plan for a campaign's landing page ([sites/custom-pages.md](sites/custom-pages.md)). It is the design's "Web builder", under the id `web`.
- **There is no Analyst role:** analysis is asked in a campaign's chat (ai-and-chat.md), and the team page says so.
- **Roles are code**, in `roles.ts`: an id, its team and abilities (The registry, below), the instructions said to the model after the brief, what a task of it ends as (a plan, a text, or a picture or 3D model) and the most tokens it writes. Every role is told the same limits as the campaign chat: work from the brief and the task, state no fact it was not given, and never say something was published. A missing fact is left as a `[bracketed]` placeholder for the person.
- **The landing shows every role** (since 2026-12-20), in two groups: for your marketing (the first four) and for your store (the Web designer, the Store manager, the Product designer). Its words are code in `apps/landing/copy/` (landing-cms.md, The home page). The sign-in panel still shows the first four.
- **The apps hold the names and summaries**, keyed by the role's id (dashboard: `roles.*` in English and Arabic; admin: in place).
- **Every workspace has every role, and nobody chooses** (decided 2026-12-16, in place of letting a role go and hiring it back). A role costs nothing until it works, and no package limits the team, so the choice changed nothing a person wanted and stood in the way. Nothing about who is on a team is stored. A role's work is charged in AI credits when it runs. No plan is needed either (decided 2026-12-21, [free-account.md](billing/free-account.md)): the free account and a plan without marketing have the whole team; only going live on social needs a plan that includes marketing.

## The registry, and who the work is for

Decided 2026-12-16 (the owner): the Team lead leads every campaign's chat, every AI call says which role it was for, and a role is added by declaring what it can do.

- **A role declares its abilities** in `roles.ts`, and code asks for an ability, never for a role's id:
  - `lead_chat`: it is the voice of a campaign's chat, and writes the plan there. Exactly one role has it: the Team lead.
  - `plan_tasks`: a plan may give it tasks.
  - `direct_work`: a person asks it for work from its own page, outside any plan (the Product designer).
  - `talk`: it can be talked to alone, in the team room.
  - `draft_product`: it prepares a product for the store, asked from the products pages (the Store manager). It has no tasks and no work history: its window in the team room leads to the products page.
  - `draft_site`: it drafts the store's site, asked from the site's editor (the Web designer). Its window in the team room leads to the editor first, then to its tasks (landing pages).
- **A role belongs to one team** (`team`): today only `marketing`. A role for another use case gets its own team, and each list (the room, the plan's makers, the admin's numbers) can be asked for one team.
- **Adding a role** is: an entry in `roles.ts` (id, team, abilities, output, the most it writes, its instructions), its craft in `role-chat-rules.ts` if it talks, its colour in `@orvistra/brand`, and its name and summary in the apps. The type checker fails until each of these has it. Nothing else names a role's id.
- **Every AI call is recorded with the role it was for** (`ai_calls.role`; null for work that is no role's, such as preparing the brief). The campaign chat and its summaries, and the plan, are the Team lead's; a talk is the role's talked to; a task's calls, pictures and models included, are its role's.
- **What a call was** is worked out from its action in one place (`role-work-rules.ts`): chat, plan, talk, task, site (drafting a store's site: every `site.` action) or catalog (preparing a product: every `store.` action).
- **The campaign chat is the Team lead** (built 2026-12-16): it answers as the Team lead and is shown with its name and colour. A campaign has one conversation with the Team lead: **Talk to** the Team lead about a campaign opens the campaign's chat, and the separate conversation is gone. The Team lead's conversation about nothing in particular stays. Analysis is still asked there; it is the Team lead's.
- **Which role leads the chat is the API's to say:** the campaign list answers it (`lead`), and `team_get` answers each role's team and abilities. The dashboard shows the replies under that role's name and colour ("Your team" until it is read), and offers the way to the campaign in place of a conversation for a role that can `lead_chat`.
- **The API has no second conversation either:** reading or asking a role that can `lead_chat` about a campaign is refused with `talk_in_campaign_chat` (409), before anything is charged. Another workspace's campaign is still `not_found`. In its talk about nothing in particular the Team lead is told to send work on one campaign to that campaign.
- **core/ai names the chat's role and core/team owns the roles** (core/ai cannot import core/team): `CHAT_ROLE` in `campaign-rules.ts` and the registry's one `lead_chat` role are held equal by a test.
- **An app shows a role it has no name for by its id**, never as an empty place.

Build order:

1. The registry's abilities and team; the role on every AI call; the admin's numbers by role (plan-and-tasks.md, Admin monitoring).
2. The campaign chat as the Team lead: what it is told, how it is shown, and the one conversation per campaign.
3. The apps read which roles exist, and what each can do, from the API.

Built: all three steps (2026-12-16).

- **The dashboard asks what a role can do, never who it is** (step 3): the room offers **Talk to** to a role that can `talk`, the studio to one that can `direct_work` and has a page here (`STUDIOS` in `room.page.tsx`: which pages exist is the app's to know), and the work window otherwise; an empty work list of the role that can `lead_chat` says its work is the campaigns' chats and plans. The API refuses a talk with a role that cannot `talk` (`not_found`).
- **What stays in the apps** is what only they can hold: a role's name, summary and colour, by its id. The sign-in screens, which cannot ask the API, keep their own list of ids (`lib/roles/role-ids.ts`), type-checked against the API's.

## Auto-approve

Built 2026-12-21 (plan 15, stage 5; owner: "the user can flag any role as auto approve").

- **A switch per role and workspace**, in the role's panel on the team page. The owner and admins switch it (`team_setAutoApprove`, audited as `team.auto_approve_changed`); everyone in the workspace sees it.
- **On, each draft the role makes is approved as soon as it is ready**, by the same approval a person makes (`Tasks.approve`, `ProductDrafts.approve`), in the name of who switched it on, and marked `approvedAutomatically`. What waited for it starts at once. An approval that is refused leaves the draft in review for a person.
- **Which roles** (`AUTO_APPROVE_ROLES`): Copywriter, Social manager, Designer, Web designer (a campaign's landing page) and Store manager. Not the Product designer: approving its preview asks for the paid full 3D model, so a person decides. Not the Team lead: its proposals are always confirmed by a person.
- **The Social manager** (owner, 2026-12-21): its approved posts go on the calendar and out at their time with no one looking, planned on Cairo's clock. The switch says so.
- **The Store manager**: a product is made as a draft product; nothing is published by itself.
- **Kept with the workspace** (`role_auto_approvals`); when the person who switched it on is deleted, it stops.

## The room

- **The team page is a room in 3D** (decided 2026-12-15), edge to edge in the shell: a desk for every role and the people walking between them. Choosing a person is how someone reaches that role.
- **People are drawn in code** from simple shapes (react-three-fiber), with no model files. The shirt and the screen are the role's colour from `@orvistra/brand`; skin and hair are natural tones kept in `room-rules.ts`, which are not brand colours.
- **Every person has a name tag that is a real button**, so the room works by keyboard and screen reader. Where 3D cannot be drawn, or drawing fails, the same buttons stand as a plain list and nothing is missing.
- **The room fits the page:** one row of desks on a wide page, two columns on a phone, and the camera stands back until everyone is in view. With reduced motion nobody walks.
- **Each name tag says where that person's tasks are** (built 2026-12-15). Only drafts waiting for review ask for attention: a framed marker with a soft beat (still under reduced motion). Being made, queued, waiting for another task and failed are one quiet line under it. Someone who is making a draft stays at their desk. The API counts them (`tasks` on each role); the room reads again every 5 seconds while anyone is working or has work in line.
- The 3D library is fetched only when the room opens.

## Talking to a role

- **Each role can be worked with alone** (decided 2026-12-15): choosing a person offers **Talk to**, **See their work** and **View work history** (on the first window since 2026-12-16). For the Product designer, the work is its studio.
- **A conversation is about one campaign, or about nothing in particular.** There is one per role and subject, shared by everyone in the workspace.
- **The role answers as a specialist** in its own craft, from the brief and, for a campaign, its goal and working summary. It names the role that does a piece of work that is not its own, and works under the team's limits (no fact it was not given, nothing said to be published).
- **An answer is an AI action** (`team.talk`) charged by what it cost; about a campaign, it adds to that campaign's credits. It reads the last ten messages.
- **The question and the answer are saved together.** When no answer comes nothing is saved, and the question stays in the box to ask again. The answer is streamed as it is written (decided 2026-12-16).
- **A role's work window shows only what waits for review** (decided 2026-12-15): each draft is approved or sent back right there (plan-and-tasks.md, Reviewing a draft). **View work history** opens a page with every task the role was given across campaigns, cancelled ones left out: its state and its latest draft once there is one. The Team lead's work is each campaign's plan, so its list points there.

## The Product designer

```mermaid
flowchart TD
    ask[productWork_ask: shots or a 3D model, photos or words] --> queued[a task of no campaign, queued]
    queued --> kind{what to make}
    kind -->|shots| shots[the role describes the shots; each is drawn from the product's photos] --> review
    kind -->|3D model| alone[the product alone: cut out of each photo, or drawn from the words]
    alone --> preview[a preview: least detail, low cost]
    preview --> previewReview[in review, marked a preview]
    previewReview -->|task_previewAgain, no note| preview
    previewReview -->|task_previewAgain, with a note| alone
    previewReview -->|task_approve| full[the full model: most detail, with its textures, from the same pictures]
    full --> review[in review]
    review -->|task_approve, owner and admins| kept[approved: its files are saved to Files]
    review -->|task_askChanges, shots only| shots
    review -->|task_discard| gone[cancelled; unsaved files go on their date]
```

- **Asked directly, never planned** (decided 2026-12-16): the Team lead is never offered this role, and the campaign chat does not start it. Its work is a task with no plan and no campaign, run by the same worker under the same rules as a plan's tasks (plan-and-tasks.md, Running the tasks).
- **It has a page of its own, the product studio** (decided 2026-12-16): the form to ask on one side, everything asked on the other, each request with where it stands. A request opens in a window to review.
- **The product comes from the workspace's files:** any pictures (PNG, JPEG, WebP), up to 6, four recommended. How many are used is what the model in use takes; `productWork_options` answers the real numbers and the page shows them. Photos are named by id, not held: one deleted before the work runs fails it with `photo_missing`.
- **A 3D model is of the product, not of the photo** (decided 2026-12-16). Before any model is made, the image model draws the product alone from each photo: the same product, with the background, hands, props, shadows and reflections removed, on a plain ground in even studio light. The 3D model is made from those pictures, so its shape and its textures are the product's own. They are drawn once and used for every preview and for the full model. With an image model that takes no picture, the photos are used as they are.
- **A 3D model can be asked for in words alone**, when the 3D model in use reads pictures and the image model can be used: the product is drawn from the words in the same way, once.
- **A 3D model is made twice on purpose** (decided 2026-12-16): a preview at the least detail the model offers, then, only once a person approves the preview, the full model at its most detail with textures. Nothing costly runs for an attempt nobody approved.
- **Another preview takes a note** (decided 2026-12-16), which may be empty. With a note, the product is drawn again from the photos with that change, then modelled; without one, only the model is made again.
- **The full model is a new run from the same pictures**, with the preview's seed where the model has one. It can differ a little from the preview, and the review says so.
- **What is made on the way is not a file of the workspace** (decided 2026-12-16): a preview and the pictures of the product alone are never listed in Files and cannot be saved. They are shown in the review, and go on their date like any unsaved made file.
- **Shots are made once**, as a set of up to 4 (3 unless the note asks otherwise), and reviewed like the Designer's set: one picture or all can be sent back with a note.
- **Approving keeps.** Approving shots or a full model saves its files to Files, so it needs the right to save a made file (owner and admins) and room in storage; a refusal leaves the work in review. Approving a preview keeps nothing and is open to members.
- **Discarding** cancels the work at any point. Its files were never saved, so they go on their date.
- **Downloading is on the Files page only** (decided 2026-12-16). A 3D model is a GLB; USDZ, OBJ, STL and PLY are written from it in the browser when asked for, so they exist whatever model made the file. OBJ, STL and PLY carry the shape without textures.
- **The viewer** stands the model in a photo studio's light, with a soft shadow under it, so its materials show as they are. It turns and zooms by dragging, scrolling or pinching, and by buttons for the keyboard. It is fetched only when a model is shown. Where 3D cannot be drawn it says so.
- **Credits:** each shot, each picture of the product alone, the preview and the full model are separate AI actions (`team.product_shot`, `team.product_concept`, `team.product_preview`, `team.product_model`), each charged what it cost.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/team` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place |
| dashboard | `/w/{workspaceId}/team/product` (the product studio) | anyone who can open the workspace | as the team page |
| dashboard | `/w/{workspaceId}/team/{roleId}/work` | anyone who can open the workspace | as the team page; a role that does not exist: said on the page |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/team` | `team_get` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/team/roles/{roleId}/chat` | `roleChat_get` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/roles/{roleId}/chat` (server-sent events, as the campaign chat's reply, decided 2026-12-16: `text` pieces, then `done` with the saved question and answer, or `failed`) | `roleChat_ask` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/team/roles/{roleId}/outputs` (`?status=in_review` for what waits for review) | `roleOutputs_list` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/team/product-work/options` | `productWork_options` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/product-work` | `productWork_ask` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/again` (another preview, with a note or none) | `task_previewAgain` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/retry` (failed work that was asked directly) | `task_retryOwn` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/discard` | `task_discard` | anyone who can open the workspace |

Every customer route answers `team_closed` while the flag is off. A role id that is not one of the five answers `not_found`. The three task routes above refuse a task that belongs to a plan (`not_found`).

## Actions

```mermaid
flowchart LR
    nav[side bar: Your team] --> room[/w/id/team: the room]
    room --> person[a person]
    person --> talk[Talk to] --> ask[ask, about a campaign or nothing in particular] --> talk
    talk -->|the Team lead, about a campaign| chat[the campaign's own chat]
    person --> work[See their work] --> plan[/w/id/campaigns/id/plan]
    person --> history[View work history]
    person --> studio[Product designer: the product studio]
    studio --> request[ask for shots or a 3D model] --> review[a request, in a window]
    review --> files[/w/id/files: view and download]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| See the team | side bar, **Your team** (shown while `agents` is on); members | `team_get` | the page's loader | the room, with a name tag on every person. Failed: what happened and **Try again** |
| Choose someone | a person or their name tag; members | none | — | their name, what they do, where their tasks are, and what can be done with them |
| Talk to a role | **Talk to**; members | `roleChat_get`, then `roleChat_ask` | the conversation's loader; then the question shows at once with the mark and "Thinking…", and the answer as it is written | the answer under the question, as saved. No answer, or one that broke off: why, above the box, and the question stays. Not loaded: **Try again**. Empty: what this role is good at |
| Choose what it is about | **About**, in the conversation; members | `roleChat_get` | the conversation's loader | that subject's own conversation. The Team lead about a campaign: no conversation is read; a line saying the campaign's chat is theirs, and **Open the campaign** |
| See a role's work | **See their work**; members | `roleOutputs_list` | a loader | the drafts in review, each with **Approve** and **Ask for changes**; a picture with what it was made from. None: what brings work here, and **Open campaigns** |
| See a role's history | **View work history**, on the person and in their work; members | `roleOutputs_list` | the page's loader | `/w/{workspaceId}/team/{roleId}/work`: every task, with its state and latest draft |
| Open the product studio | **Open the product studio** on the Product designer (**Review in the product studio** when something waits); members | `productWork_options`, `roleOutputs_list` | a loader in each part | the form, and every request with where it stands. None: what to ask for. Failed: **Try again** |
| Ask the Product designer | the studio's form, **Ask the Product designer**; members | `productWork_ask` | the button is busy | the request joins the list, and the form is empty again. No photo for shots, or neither photo nor words for a 3D model: said under the field. What cannot be made now is said, and can still be asked |
| Review a preview | a request in the list, then **Make the full model**, **Try another preview** (a note, or none), **Discard**; members | `task_approve`, `task_previewAgain`, `task_discard` | the button is busy; "Making the full model" | the full model in review, a new preview, or the request gone |
| Keep a result | **Keep**; owner and admins | `task_approve` | the button is busy | **Approved**, and where to download it. `forbidden`, `storage_full`, `plan_required`: said in the window, and the work stays in review |
| Look at a set of pictures | a picture of a set; members | none | — | the picture large, with **Previous** and **Next** (and the arrow keys) |
| Download a 3D model | Files, **Download** on a 3D model; members | the file | the button is busy | the file in the format chosen. Failed: said by the button |

## Data

```mermaid
erDiagram
    Workspace ||--o{ RoleChat : has
    Campaign |o--o{ RoleChat : "is about"
    RoleChat ||--o{ RoleChatMessage : has
```

Nothing is stored about who is on a team: every workspace has every role.

A `RoleChat` is a workspace's conversation with one role about one subject (`scope`: `general`, or a campaign's id), and a `RoleChatMessage` a question or an answer with the credits it used. Rules `team.role_chats` and `team.role_chat_messages`: they go with the workspace, and a conversation about a campaign goes with that campaign. Message text is never logged.

The Product designer's work is a `CampaignTask` of no campaign (plan-and-tasks.md, Data).

## Admin monitoring and controls

- **Kill switch:** the flag `agents`. Off: the team page is hidden and its routes refuse, and no new task starts.
- **Numbers and recovery** are the tasks' (plan-and-tasks.md): the Product designer's work is counted, run again and cancelled there like any task. There are no numbers about who is on a team, since every workspace has everyone.
- **By role, 30 days** (the same section): for each role, the tasks it was given, its AI calls, and the credits they used, in all and split into chat, plans, talks and tasks. Read from the AI call records, so work that is not a task (the Team lead's chat and plans, every talk) is counted. Calls made before the role was recorded count only where their action names the role (the chat and the plan).
- **Log:** `role_chat.answered` and `role_chat.failed`, with the role, whether it was about a campaign, and the credits.
- **Talking and making are stopped** by the same flag, and by the AI switches every AI action obeys (the daily cap, the provider balance, `ai_media` for pictures and 3D models). Calls are in the AI records as `team.talk` and `team.product_*`.

## Release

Ship with `agents` off. Turn it on when drafts can be reviewed (plan-and-tasks.md, Release). To stop it, turn the flag off; nothing needs clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/team.ts
files:
  !apps/api/src/modules/core/team/domain/team-proposals.ts
  !apps/api/src/modules/core/team/domain/team-readers.ts
  !apps/api/src/modules/core/team/domain/team-feedback.ts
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
  apps/api/test/integration/product-designer.int-spec.ts
  apps/dashboard/src/lib/model/**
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
  core/auth: the signed-in person who asks
  core/ai: a role's answer is an AI action, and a conversation may be about a campaign
  core/brief: every answer starts from the workspace's brief
  providers/ai: the turns a role is sent
  core/files: the product's photos are the workspace's pictures
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/team.ts`. A workspace's team (docs/features/team-roles.md). Every workspace has every role, and nothing about that is stored or chosen; what a role's work costs is charged when it runs.

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `team.prisma` | ---- The team's work (docs/features/team-roles.md, docs/features/plan-and-tasks.md): a campaign's plan, the tasks and their drafts, the posts, and the conversations with a role. |

**`apps/api/src/modules/admin/team/`**

| File | What it is for |
| --- | --- |
| `team.module.ts` | Staff's view of the team's tasks (docs/features/plan-and-tasks.md): numbers, and recovery of failed and stuck tasks. The kill switch is the `agents` flag. |

**`apps/api/src/modules/core/team/`**

| File | What it is for |
| --- | --- |
| `retention.ts` | What the team keeps (docs/features/team-roles.md, plan-and-tasks.md). |
| `team.module.ts` | Public surface for other modules (they import only this file). |

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `landing-pages.ts` | A campaign's landing page, asked for by a plan's task (docs/features/sites/custom-pages.md). The team knows no store: the pages module, which builds on this one, registers itself at start. |  |
| `product-rules.ts` | The rules of the Product designer's work (docs/features/team-roles.md, The Product designer): what it can be asked to make, what an ask needs, and what it is told about its shots. |  |
| `product-work.ts` | Asking the Product designer for work (docs/features/team-roles.md, The Product designer): a person picks photos of the product, or describes it, and says what to make. | `CampaignTask` |
| `role-chat-rules.ts` | The rules of talking to one role (docs/features/team-roles.md, Talking to a role): what the role is told, what it reads of the conversation, and the limits. Pure, so each is tested alone. |  |
| `role-chat.dto.ts` | What the routes of one role answer (docs/features/team-roles.md, Routes): its conversation. |  |
| `role-chats.ts` | Working with one role alone (docs/features/team-roles.md, Talking to a role): a conversation with it, in general or about one campaign, where it answers as a specialist in its craft, and the work it made. | `RoleChat`, `RoleChatMessage` |
| `role-work-rules.ts` | What kind of work an AI call was, from its action's name (docs/features/team-roles.md, The registry): the one place that maps an action to a kind, for the numbers by role. Pure. |  |
| `roles.ts` | The roles of the marketing team (docs/features/team-roles.md): what each is told, what it gives back and the most it writes. A role is instructions plus an output shape; it runs no loop and decides no next step. |  |
| `team.dto.ts` | What the team routes answer (docs/features/team-roles.md, Routes). |  |
| `team.events.ts` | Log event names for a campaign's plan. Ids, counts and credits only: never the goal or a task's text. |  |
| `team.ts` | A workspace's team (docs/features/team-roles.md). Every workspace has every role, and nothing about that is stored or chosen; what a role's work costs is charged when it runs. |  |

**`apps/api/src/modules/customer/team/`**

| File | What it is for |
| --- | --- |
| `team.module.ts` | Dashboard routes for a workspace's team: its roles, hiring and letting go, a campaign's plan, working with one role alone, and asking the Product designer for work. |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `product/product.controller.ts` | Asking the Product designer for work (docs/features/team-roles.md, The Product designer): product shots, or a 3D model, from photos of the product or a description. No plan gives this role work: a person asks here. |
| `roles/roles.controller.ts` | Working with one role alone (docs/features/team-roles.md, Talking to a role): its conversation and its work. Anyone who can open the workspace may ask and read. |
| `team/team.controller.ts` | A workspace's team (docs/features/team-roles.md). Anyone who can open the workspace sees it. |

**`apps/dashboard/src/lib/model/`**

| File | What it is for |
| --- | --- |
| `load-model.ts` | Reads a GLB from the workspace's files and parses it. Three.js is large: it is fetched here, only when a model is opened. |
| `model-download.tsx` | Downloading a 3D model in the format the person needs (files-and-storage.md): the file as the team made it (GLB), or written from it in the browser for the others. |
| `model-export.ts` | A loaded model written in `format`: the file itself for GLB, and Three.js's exporters for the rest (each fetched when asked for). OBJ, STL and PLY carry the shape only, without textures. |
| `model-formats.ts` | The formats a 3D model is downloaded in. The team makes a GLB; the others are written from it in the browser, so they exist whatever model made the file. |
| `model-messages.ts` | The 3D model viewer's strings (`model.*`). Arabic copy needs native review before launch. |
| `model-panel.tsx` | A 3D model to look at (team-roles.md, The Product designer): a stage the person turns and zooms by dragging, scrolling or pinching, with the same moves as buttons. |
| `model-stage.tsx` | A 3D model on a stage the person turns and zooms (drag, scroll, pinch, or the buttons beside it). The default export of its own file: Three.js is fetched only when a model is shown. |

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
| `product/product-ask.schema.ts` | The form rules of asking the Product designer. |
| `product/product-ask.tsx` | Asking the Product designer, as a form on the studio's page (team-roles.md, The Product designer): what to make (product shots, or a 3D model), the photos of the product from the workspace's files, and a note. |
| `product/product.page.tsx` | The product studio (team-roles.md, The Product designer): the page where the Product designer is asked for product shots or a 3D model, with everything that was asked under it. |
| `product/use-product-ask.ts` | Asking the Product designer (team-roles.md, The Product designer): what can be asked for now, the form (what to make, the photos, the note) and sending it. |
| `room/auto-approve-switch.tsx` | A role's auto-approve (team-roles.md, Auto-approve): its drafts approved as soon as they are ready, in the name of who switched it on. The owner and admins switch it; others read it. |
| `room/human.tsx` | A person, built from simple shapes: head with hair and eyes, neck, shirt, arms with hands, trousers and shoes. Walks its loop (room-rules) with the arms and legs swinging, and stands at its desk in between. |
| `room/role-talk.dialog.tsx` | Talking to one role (team-roles.md, Talking to a role): choose what it is about (a campaign, or nothing in particular), read the conversation and ask. UI only; see useRoleTalk. |
| `room/role-work.dialog.tsx` | One role's work (team-roles.md, The room): the drafts that wait for review, each with Approve and Ask for changes, and the way to its whole work history. UI only; see useRoleWork. |
| `room/room-rules.ts` | The team room's layout and motion (team-roles.md, The room): where each role's desk stands, the loop each person walks, and where a person is at a moment. Pure, so each rule is tested alone; nothing here draws. |
| `room/room-scene.tsx` | The team room in 3D (team-roles.md, The room): a floor, a back wall, a desk for every role and the people on the team walking between their desks. A person, or their name tag, opens their role. |
| `room/room.page.tsx` | Your team as a room (team-roles.md, The room): the page is the room, edge to edge, with the people on the team at their desks and walking. |
| `room/use-auto-approve.ts` | A role's auto-approve switch (team-roles.md, Auto-approve): shown at once, put back when the API refuses. No markup. |
| `room/use-role-talk.ts` | A conversation with one role (team-roles.md, Talking to a role): what it is about (a campaign, or nothing in particular), its messages, and asking. |
| `room/use-role-work.ts` | What one role made (team-roles.md, Talking to a role): the drafts that wait for a person's review. No markup. |
| `tasks/tasks.page.tsx` | Every task of the team in one place (plan-and-tasks.md, Tasks; plan 15, stage 7): what needs you first, then what is being made, then done, by role. Each opens its review. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `product.service.ts` | API calls for asking the Product designer (team-roles.md, The Product designer): what can be asked for now, and the ask itself. |
| `role-queries.ts` | The reads for one role, with their cache keys: its conversation (general, or about a campaign) and its work (what needs review, or all of it). |
| `role-tasks.tsx` | Where a role's open tasks are (team-roles.md, The room). Only what waits for the person asks for attention: a framed marker with a soft beat (still under reduced motion). |
| `role.service.ts` | API calls for working with one role alone (team-roles.md, Talking to a role): its conversation and its work. |
| `team-queries.ts` | The team's read, with its cache key: a workspace's roles and where each one's tasks are. |
| `team.service.ts` | API calls of the team module. Hooks and queries call these, never `api` directly. |
| `use-team-role.ts` | One role of the workspace's team, from the team's read. Undefined while it loads, when it failed, or for an id the team has not. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/ai` | a role's answer is an AI action, and a conversation may be about a campaign | `AiRunner`, `AutoApprovals`, `CHAT_ACTIONS`, `CHOICES_NOTE`, `Campaigns`, `ChatTextEventDto`, `MAKES_NOTE`, `MadeBy`, `MediaRunner`, `madeBy`, `splitChoices` |
| `core/auth` | the signed-in person who asks | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | every answer starts from the workspace's brief | `Briefs` |
| `core/files` | the product's photos are the workspace's pictures | `Files` |
| `core/flags` | `agents` turns the team on | `FeatureFlags` |
| `providers/ai` | the turns a role is sent | `TextTurn` |

**Tests**

- `apps/api/src/modules/core/team/domain/product-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/role-chat-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/role-work-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/roles.spec.ts`
- `apps/api/test/integration/product-designer.int-spec.ts`
- `apps/api/test/integration/role-chats.int-spec.ts`
- `apps/api/test/integration/team.int-spec.ts`
- `apps/dashboard/e2e/team.spec.ts`
- `apps/dashboard/src/lib/model/model-export.test.ts`
- `apps/dashboard/src/modules/team/features/history/role-history.page.test.tsx`
- `apps/dashboard/src/modules/team/features/product/product.page.test.tsx`
- `apps/dashboard/src/modules/team/features/room/room-rules.test.ts`
- `apps/dashboard/src/modules/team/features/room/room.page.test.tsx`
- `apps/dashboard/src/modules/team/features/tasks/tasks.page.test.tsx`
<!-- /code-map -->
