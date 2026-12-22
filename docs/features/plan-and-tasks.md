# Plan and tasks

**Apps:** api, dashboard, admin
**Status:** in progress. Built 2026-12-15 (plan 08, step 8), behind `agents`: the Team lead's plan, editing and approving it, the worker jobs that run its tasks into drafts, and the staff's numbers, retry and cancel. Not built yet: reviewing a draft (the inbox, step 9), so a task ends in review and a task waiting for it does not start; 3D models and the Product designer role.

## Purpose

A campaign's work starts from a plan the person approved, so nothing runs and nothing is charged that they did not agree to. The Team lead writes the plan in one AI action; the person changes or removes tasks and approves it; each line then becomes a task for one hired role.


- **Ask again with a note** (plan 15, stage 6): `plan_draft` takes an optional `note` (up to 1,000 characters). With it the Team lead is given the draft as it is and what to change, and writes the plan again from both. Without it, a new plan. Every review screen now has the same three answers: rate it, approve it, or ask again with a note (a task's draft and one picture of a set, a product draft's part, a site's group, a page, a 3D preview, the plan).

## Tasks

Built 2026-12-21 (plan 15, stage 7). One page of every task the team was given (`/w/{workspaceId}/team/tasks`, "Tasks" in the menu; `task_list`): what needs you first (a draft to review, then a failed task), then what is being made, then the latest done; tabs for each with the count that needs you, a filter by role, and by campaign or chat through the API (`campaignId`, `chatId`). Each row opens its review window, and one approved by its role's auto-approve says so. Cancelled tasks are left out; up to 50 a group.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Plans)
    participant M as text model
    D->>A: plan_get
    A-->>D: no plan, and whether the Team lead can be asked
    D->>A: plan_draft
    A->>M: one action, team.plan (brief, goal, summary, latest messages, the roles, products)
    M-->>A: a task list in JSON
    opt the answer is not a valid plan
        A->>M: the same request, once more
    end
    A-->>D: the draft plan
    loop until the person is happy
        D->>A: plan_editTask, plan_removeTask (or plan_draft again)
    end
    D->>A: plan_approve
    A->>A: a task per line: queued, or waiting for another task
    A-->>D: the approved plan with its tasks
```

- **Only an approved plan creates work** (decided 2026-12-13). A draft plan is lines the person edits; tasks exist only after approval.
- **Who can be asked.** Every workspace has every role (team-roles.md), so a plan can always be asked for. The Team lead only plans: no task is for it.
- **What the Team lead reads:** the compiled brief (workspace-brief.md), the campaign's goal and working summary, the chat's latest 8 messages, the roles it may give work to (every role that makes things for a campaign; never the Product designer, and the Web designer only where a landing page can be made: [custom pages](sites/custom-pages.md)), and the brief's product names.
- **What it answers:** at most 10 tasks, each with a role, what to make (up to 300 characters), the products it is about, and at most one earlier task it waits for.
- **The answer is checked** (Zod). Not a plan: no JSON, no task, more than 10, a role it may not give work to, or a task waiting for one that is not before it. It is then asked for once more; a second failure answers `plan_failed`. A product name that is not in the brief is dropped and the task stands.
- **Both attempts are charged**, and added to the campaign's credits. No cost is shown before; the plan shows the credits it used.
- **Editing a draft:** change what a task asks for, or remove it. A task that waited for a removed one waits for nothing. Removing the last task removes the plan. There is no adding a task by hand.
- **Asking again** replaces the draft, with any changes made to it.
- **Approving** makes a task of each line with the same id: `queued`, or `waiting` when it starts from another task's approved draft. An approved plan is final: it is not edited or asked for again (`plan_approved`). Approving twice changes nothing.
- **One request for a plan at a time** per campaign (`plan_running`).
- **A campaign's state** follows its plan and tasks (ai-and-chat.md, Campaigns): a draft until the plan is approved, being prepared while tasks are open, created once every task that was not cancelled is approved.
- **Task statuses:** queued, waiting, working, in review, approved, changes requested, failed, cancelled. Approved and changes requested are reached by reviewing a draft (below).

## Running the tasks

```mermaid
flowchart TD
    approve[plan_approve, plan_retryTask, staff retry] --> wake[a run job for the workspace]
    sweep[every minute: workspaces with work nobody runs] --> wake
    wake --> lock{another run of this workspace?}
    lock -- yes --> stop[ends: that run takes the work]
    lock -- no --> flag{agents on?}
    flag -- no --> wait[tasks stay queued]
    flag -- yes --> next[the oldest ready task becomes working]
    next --> make[its role writes: one AI action, credits held first]
    make --> designer{the Designer?}
    designer -- yes --> picture[a picture from that text: one media action]
    designer -- no --> draft
    picture --> draft[draft version 1, task in review]
    make -- credits, plan, brief, a switch --> paused[queued again, with the reason]
    make -- nothing usable --> failed[failed, with the reason]
    draft --> next
```

- **Tasks run in the worker, one at a time per workspace** (decided 2026-12-13): a lock per workspace in Redis, renewed before each task and released by itself if the worker dies. Several workspaces run side by side.
- **A ready task** is a queued one, or a waiting one whose task is approved (or gone). The oldest first.
- **What a role reads:** its instructions and the compiled brief (the same for every task of that role in the workspace, so the provider's cache can hit), then the campaign's goal and working summary, the task's products, the approved draft it starts from, and the task.
- **A task is one AI action by its role** (`team.task`) that ends as a draft. The Designer's is more: the role writes the descriptions, then the image model makes each picture of the set from its description (`team.design`, ai-media.md; The Designer's pictures, below).
- **A made picture is a temporary file** like every file the team makes (files-and-storage.md): kept only if someone saves it.
- **Credits are held before each model is called**, by the same runners as every AI action, and what was used is added to the task, its draft and the campaign. A picture that was not made costs nothing; the writing before it does.
- **Paused, not failed,** when the reason is not the task's: no credits, no active plan, AI unavailable, pictures off (`ai_media`), an incomplete brief. The task stays queued with the reason and is tried again by itself after 10 minutes, and whenever the workspace is woken.
- **Failed** when the model gave nothing usable. A person or staff run it again; it is charged like the first time.
- **Safe to run twice.** A task is taken by one run only (a single conditional update), so a job run twice makes nothing twice. A draft that comes back after staff took its task back is dropped.
- **The flag off** stops new tasks from starting; one already working finishes. Queued tasks start again when it is back on.
- **Stuck:** a task working for more than 30 minutes (its worker died or lost it). Nothing recovers it by itself: staff run it again or cancel it.
- **Cancelling** a task cancels the tasks waiting for it: they could never start.

A locked workspace ([renewing-lines.md](billing/renewing-lines.md)) is skipped: its tasks wait in the state they are in, spend nothing, and start again within a minute of it being unlocked.

## The Designer's pictures

- **A Designer's task makes a set of pictures, not one** (decided 2026-12-15): up to 8, each charged like one picture. Its draft keeps every picture with what it was made from, its shape and the posts it is for (`TaskDraftPicture`).
- **After the Social manager, a picture for each post.** A Designer's task that waits for a Social manager's task is given that draft's posts, numbered as they will be stored, in place of the draft. It names the posts each picture is for. Two posts share a picture only when they say the same thing on channels that take the same shape.
- **The Team lead is told how to ask** (`PICTURES_PLAN_NOTE`): one Designer task that waits for the posts task, never one picture for many posts.
- **One brief for every picture** (`PICTURE_NOTE`, the base of every picture the team makes): the Designer writes what an image model can show, in English, in a fixed order: subject, composition, setting, light, style, the brand's colours, then the exact words on the picture or none. A set keeps one style and never repeats a picture. No logo it was not given, no other brand, no real person, no price or claim the brief lacks.
- **Four shapes**, chosen from the post's channel: square, portrait, tall and wide, the longest side 1024. A model that does not take a shape draws it square.
- **How the Designer writes a set:** each picture is a block under `### Picture: posts <numbers> | <format>`. A draft with no such heading is one square picture.
- **A set cut short is kept:** when a picture after the first cannot be made (credits ran out, the model failed), the pictures already made are the draft (`task.set_cut_short` in the log). When the first cannot be made, the task pauses or fails as before.
- **Which picture a post gets** (`pictureForPost`): the one that names it; when no picture names any post, the picture in the same place; a set of one goes with every post. Otherwise none.
- **Reviewing** shows every picture of the set in its shape, with the posts it is for. Approving is for the whole set. Changes are asked for on the whole set, or on one picture with its own note (decided 2026-12-15): the Designer writes that one picture again from its description and the note, only it is drawn and charged, and the next version of the draft holds it with the others unchanged (`CampaignTask.changePicture`, cleared with the note).

## Reviewing a draft

- **A person decides on every draft** (built 2026-12-15): a task in review is approved, or sent back with a note of up to 1,000 characters. Anyone who can open the workspace decides.
- **Where:** the role's window in the team room (team-roles.md, The room), and the task's row on the campaign's plan (**Review the draft**). Both show the same card.
- **A draft reads as it was written** (decided 2026-12-15): headings, lists and tables are shown formatted, by the one component every reply and draft goes through (`RichText` in the dashboard's `lib`). A wide table scrolls inside its card.
- **Approving** ends the task. A task that waited for it starts, from this draft. The last approval of a campaign creates it and puts its posts on the calendar (posts-and-calendar.md).
- **Asking for changes** makes the task `changes_requested` and keeps the note on it. The role writes the whole draft again from its last draft and the note: the next version, charged like the first. The note is cleared once that draft is made, and is never logged.
- **Only a task in review is decided** (`task_not_in_review` otherwise), so two people deciding at once cannot both win.
- **A picture that is approved is still a temporary file** until someone saves it to the library (later-decisions.md).
- **The team makes text and pictures only** (decided 2026-12-15): every role, the Team lead's plan, the campaign chat and a conversation with a role are told so in one text (`MAKES_NOTE`). For a video they offer the script, the shot list, the caption and a cover picture.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/campaigns/{campaignId}/plan` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place |
| admin | `/ai`, the card "The team's tasks" | staff, `admin` | editors: the card says it could not be read |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan` | `plan_get` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan` | `plan_draft` | the same |
| `PUT /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}` | `plan_editTask` | the same |
| `DELETE /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}` | `plan_removeTask` | the same |
| `POST /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/approve` | `plan_approve` | the same |
| `POST /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}/retry` | `plan_retryTask` | the same |
| `GET /v1/workspaces/{workspaceId}/team/tasks/{taskId}` | `task_get` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/approve` | `task_approve` | the same |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/changes` | `task_askChanges` | the same |
| `GET /v1/admin/team-tasks` | `teamTasks_get` | staff, `admin` |
| `POST /v1/admin/team-tasks/{taskId}/retry` | `teamTasks_retry` | staff, `admin` (audited) |
| `POST /v1/admin/team-tasks/{taskId}/cancel` | `teamTasks_cancel` | staff, `admin` (audited) |

Every workspace route answers `team_closed` while the flag is off; the staff routes stay open. `plan_draft` is limited to 20 an hour per person.

## Actions

```mermaid
flowchart LR
    campaign[/campaign page/] --> plan[Plan]
    plan --> ask[Ask for a plan] --> draft[draft plan]
    draft --> edit[Edit a task] --> draft
    draft --> remove[Remove a task] --> draft
    draft --> again[Ask again] --> draft
    draft --> approve[Approve the plan] --> tasks[tasks with their status]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Open the plan | a campaign's header, **Plan** (shown while `agents` is on); members | `plan_get` | the page's loader | no plan, the draft, or the tasks. Failed: what happened and **Try again**; a campaign that is gone: the way back to the campaigns |
| Ask for a plan | **Ask for a plan**; **Ask again** on a draft | `plan_draft` | the button is busy, and a line says it can take a minute | the draft's tasks. Refusals show above the plan (`plan_failed`, `credits_exhausted`, `ai_unavailable`…) |
| Change a task | its row, **Edit**: one row open at a time, the rest wait | `plan_editTask` | **Done** is busy | the row closes with the saved text. Errors under the field |
| Remove a task | its row, **Remove** | `plan_removeTask` | that button is busy | the row is gone |
| Approve | **Approve the plan** | `plan_approve` | the button is busy | each task shows its status; editing is over |
| Follow the tasks | the approved plan | `plan_get`, again every 5 seconds while a task can move, every minute while one is paused | nothing: the rows change in place | each task's status, the credits it used, and why it is paused or failed |
| Run a failed task again | its row, **Run again** | `plan_retryTask` | that button is busy | the task is queued. Refusals show above the plan (`task_not_retryable`) |
| Read a draft | a task's row once it has a draft, **Review the draft** (in review) or **See the draft**; members | `task_get` | a loader in the window | the draft, its version, and for a picture what it was made from. Failed: what happened and **Try again** |
| Approve a draft | the draft's card, **Approve**; members | `task_approve` | the button is busy | the card and the row say Approved; what waited for it starts. Refused (`task_not_in_review`): said above the buttons |
| Ask for changes | the draft's card, **Ask for changes**, a note, **Send back**; members | `task_askChanges` | the button is busy | the card says Changes requested with the note, then the next draft arrives by itself. Errors show under the note |
| Staff: run again | admin, a failed or stuck task's row, **Run again** | `teamTasks_retry` | that button is busy | the row leaves the list. A refusal shows above the table |
| Staff: cancel | admin, a task's row, **Cancel**, then confirm | `teamTasks_cancel` | the dialog's button is busy | the row leaves the list. A refusal shows in the dialog |

## Data

```mermaid
erDiagram
    Campaign ||--o| CampaignPlan : has
    CampaignPlan ||--o{ CampaignTask : "became, on approval"
    Campaign ||--o{ CampaignTask : has
    CampaignTask ||--o{ CampaignTask : "waits for"
    CampaignTask ||--o{ TaskDraft : "made"
    TaskDraft }o--o| WorkspaceFile : "the picture (cleared when the file goes)"
    User ||--o{ CampaignPlan : "asked for, approved (cleared when the person is deleted)"
```

- `CampaignPlan`: one per campaign. While a draft, its lines are JSON; once approved the lines are emptied and the tasks carry them.
- A `CampaignTask` with no plan and no campaign is work asked of the Product designer directly (team-roles.md, The Product designer): it also carries what to make, the product's photos (ids, not foreign keys), a seed, whether the full model was asked for and who asked. It goes with its workspace.
- `CampaignTask`: the role, what to make, the brief products it is about (ids, not foreign keys: a product removed from the brief is left out when shown), the task it waits for, its place and its status; once it ran, the credits it used, when it last started and why it is paused or failed (a key).
- `TaskDraft`: a version of what a task made: the text, and for the Designer the descriptions and the first picture's file. `TaskDraftPicture`: each picture of that draft (rule `team.task_draft_pictures`). Version 1 is the first; each time changes are asked for adds the next.
- Plans and tasks go with their campaign, drafts with their task (rules `team.campaign_plans`, `team.campaign_tasks`, `team.task_drafts`).

## Admin monitoring and controls

- **Kill switch:** the flag `agents` (team-roles.md). Off: the plan page is hidden, its routes refuse and no new task starts; plans, tasks and drafts stay saved. Pictures alone are stopped by `ai_media`: the Designer's tasks pause.
- **Monitoring** (admin, AI page, "The team's tasks"): tasks in each status, how many are stuck, each role's work over 30 days (tasks given, AI calls, and credits split into chat, plans, talks and tasks; team-roles.md, The registry), and the latest 100 tasks that need someone (failed, stuck, paused) with the workspace, the reason and a link to the account. Never a task's or a draft's text.
- **Recovery:** staff admins run a failed or stuck task again, or cancel a task that has not ended. Both are audited (`task.retried`, `task.cancelled`: the status before and after, the workspace and the role).
- **Cost:** every request is an AI action (`team.plan`, `team.task`, `team.design`), in the AI call records and the ledger like every other, under the daily cap.
- **Log:** `plan.drafted`, `plan.draft_failed`, `plan.edited`, `plan.approved`, `task.started`, `task.paused`, `task.failed`, `task.lost`, `task.retried`, `task.cancelled`, `task.approved`, `task.changes_asked`, `draft.made`, with ids, the role, counts, credits and error keys. The goal, the messages, a task's text, a draft and a change note are never logged.

## Release

Ships with `agents` off. Drafts can be reviewed since 2026-12-15, so that no longer holds it back; the inbox (step 9) is what is left. The worker must be running: the API only queues. To stop it, turn the flag off; nothing needs clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/plans.ts
files:
  apps/api/src/modules/core/team/domain/plan*
  apps/api/src/modules/core/team/domain/task*
  apps/api/src/modules/core/team/domain/design*
  apps/api/src/modules/core/team/jobs/**
  apps/api/src/modules/core/team/team.jobs.module.ts
  apps/api/src/modules/customer/team/features/plan/**
  apps/api/src/modules/customer/team/features/tasks/**
  apps/dashboard/src/modules/team/shared/task*
  apps/dashboard/src/modules/team/shared/use-task-review.ts
  apps/dashboard/src/modules/team/shared/change-note.schema.ts
  apps/api/src/modules/admin/team/domain/team-tasks*
  apps/api/src/modules/admin/team/features/tasks/**
  apps/api/test/integration/plan.int-spec.ts
  apps/api/test/integration/tasks.int-spec.ts
  apps/admin/src/modules/ai/features/team-tasks/**
  apps/admin/src/modules/ai/shared/team-tasks.service.ts
  apps/dashboard/src/modules/team/features/plan/**
  apps/dashboard/src/modules/team/shared/plan*
  apps/dashboard/e2e/plan.spec.ts
uses:
  providers/ai: the shape of a turn sent to the text model
  core/ai: the plan and each task are AI actions through AiRunner, written from a campaign's goal, summary and messages; the Designer's picture is made through MediaRunner
  core/flags: `agents` off stops new tasks from starting
  core/brief: the compiled brief the plan starts from, and the products a task names
  core/accounts: who is a member of the workspace
  core/auth: the signed-in person who asks and approves
  core/files: the product's photos a task reads, and saving what is approved
  providers/media: the pictures sent to a model as inputs
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/plans.ts`. A campaign's plan (docs/features/plan-and-tasks.md): the Team lead writes a task list in one AI action, the person edits and approves it, and only then do tasks exist.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `team-tasks/team-tasks.tsx` | The team's tasks, for staff (plan-and-tasks.md): how many are in each status, each role's work and what it used (team-roles.md, The registry), and the failed, stuck and paused tasks with a way to run one again or cancel it. |
| `team-tasks/use-team-tasks.ts` | The team's tasks for staff (plan-and-tasks.md): reading them, running one again and cancelling one. Each change answers the whole view, which is shown as saved. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `team-tasks.service.ts` | The team's tasks (plan-and-tasks.md): numbers, and the tasks that need someone. Never a task's text. |

**`apps/api/src/modules/admin/team/domain/`**

| File | What it is for |
| --- | --- |
| `team-tasks.dto.ts` | What the staff's task routes answer (docs/features/plan-and-tasks.md). Never a task's or a draft's text. |
| `team-tasks.ts` | Staff's view of the team's tasks (docs/features/plan-and-tasks.md): the numbers, the tasks that need someone, and running one again or cancelling it. |

**`apps/api/src/modules/admin/team/features/`**

| File | What it is for |
| --- | --- |
| `tasks/team-tasks.controller.ts` | The team's tasks, for staff (docs/features/plan-and-tasks.md): numbers, and recovery of failed and stuck tasks. Never a task's text. |

**`apps/api/src/modules/core/team/`**

| File | What it is for |
| --- | --- |
| `team.jobs.module.ts` | The team's job processor: running tasks into drafts. Only the worker imports this. |

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `design-rules.ts` | The rules of the Designer's pictures (docs/features/plan-and-tasks.md, The Designer's pictures): the brief every picture is written to, how the Designer marks each picture of a set, how its draft is split into pictures, and which picture goes with which post. |  |
| `plan-rules.ts` | The rules of a campaign's plan (docs/features/plan-and-tasks.md): what the Team lead is asked, how its answer is checked, how a person edits the lines, and what state a line's task starts in. |  |
| `plan.dto.ts` | What the plan routes take and answer (docs/features/plan-and-tasks.md). |  |
| `plans.ts` | A campaign's plan (docs/features/plan-and-tasks.md): the Team lead writes a task list in one AI action, the person edits and approves it, and only then do tasks exist. | `CampaignPlan`, `CampaignTask` |
| `task-rules.ts` | The rules of running a task (docs/features/plan-and-tasks.md): what a role is asked, which refusals only pause a task, and when a working task counts as stuck. Pure, so each rule is tested alone. |  |
| `task-runner.ts` | Runs tasks into drafts (docs/features/plan-and-tasks.md), in the worker: one at a time per workspace, each one AI action by its role (for the Designer and the Product designer's shots, the prompt and then each picture; for a 3D model, the model alone). | `CampaignTask`, `TaskDraft`, `TaskDraftPicture` |
| `task-work.dto.ts` | What the routes of a task's work answer (docs/features/plan-and-tasks.md, Reviewing a draft): the task, its latest draft, and what a review sends. |  |
| `tasks.ts` | A campaign's tasks once its plan is approved, and the ones asked for directly (docs/features/plan-and-tasks.md): asking the worker to run them, reviewing their drafts, running a failed one again, cancelling. | `CampaignTask` |

**`apps/api/src/modules/core/team/jobs/`**

| File | What it is for |
| --- | --- |
| `run-tasks.processor.ts` | Runs tasks into drafts (docs/features/plan-and-tasks.md). `run`: one workspace's ready tasks, one after the other. |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `plan/plan.controller.ts` | A campaign's plan (docs/features/plan-and-tasks.md): the Team lead's task list, edited and approved by a person before anything runs. Everyone who can open the workspace. |
| `tasks/task-list.controller.ts` | Every task of the workspace in one list (docs/features/plan-and-tasks.md, Tasks). Everyone who can open the workspace. |
| `tasks/tasks.controller.ts` | Reviewing a task's draft (docs/features/plan-and-tasks.md, Reviewing a draft): reading it, approving it, or sending it back with what to change. Anyone who can open the workspace. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `plan/plan-task-row.tsx` | A task of a plan as a summary row: who makes it, what, for which products and after which task. In a draft plan it opens to change its text, one row at a time. |
| `plan/plan-task.schema.ts` | The form rules of a plan task's text. Mirrors the API's EditPlanTaskDto (TASK_WHAT_MAX in plan-rules.ts), which checks again. |
| `plan/plan.page.tsx` | A campaign's plan (plan-and-tasks.md): the Team lead's tasks, which the person edits and approves before anything runs; then the tasks with their status. UI only; see usePlan. |
| `plan/use-plan.ts` | A campaign's plan (plan-and-tasks.md): reading it, asking the Team lead, removing a task, approving, and running a failed task again. Every change answers the whole plan, which is shown as saved. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `change-note.schema.ts` | The form rules of the note sent with "ask for changes". Mirrors the API's AskChangesDto (CHANGE_NOTE_MAX in task-rules.ts), which checks again. |
| `plan-queries.ts` | How often the plan is read again while its tasks move: quickly while one runs or is about to, slowly while one is paused. |
| `plan.service.ts` | API calls for a campaign's plan (plan-and-tasks.md). Hooks and queries call these, never `api` directly. |
| `task-queries.ts` | How often work is read again while the team is on it. |
| `task-review.dialog.tsx` | One task's draft in a window (plan-and-tasks.md, Reviewing a draft), opened from a campaign's plan or from the product studio: read it, approve it or ask for changes. |
| `task-work.tsx` | One task's work (plan-and-tasks.md, Reviewing a draft): what was asked, where it is, its latest draft (for the Designer, every picture of the set with the posts it is for), and for a draft in review the two decisions: approve it, or ask for changes with a note. |
| `task.service.ts` | API calls for one task's work (plan-and-tasks.md, Reviewing a draft): reading its draft, approving it, asking for changes. |
| `use-task-review.ts` | Reviewing one task's draft (plan-and-tasks.md, Reviewing a draft): approving it, or sending it back with a note (all of it, or one picture of a Designer's set). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `IN_USE_WORKSPACE`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/ai` | the plan and each task are AI actions through AiRunner, written from a campaign's goal, summary and messages; the Designer's picture is made through MediaRunner | `AiRunner`, `AutoApprovals`, `Campaigns`, `MadeBy`, `MediaRunner`, `cairoOffsetMinutes`, `madeBy` |
| `core/auth` | the signed-in person who asks and approves | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | the compiled brief the plan starts from, and the products a task names | `Briefs`, `firstJsonObject` |
| `core/files` | the product's photos a task reads, and saving what is approved | `Files` |
| `core/flags` | `agents` off stops new tasks from starting | `FeatureFlags` |
| `providers/ai` | the shape of a turn sent to the text model | `TextTurn` |
| `providers/media` | the pictures sent to a model as inputs | `MediaInput` |

**Tests**

- `apps/admin/src/modules/ai/features/team-tasks/team-tasks.test.tsx`
- `apps/api/src/modules/core/team/domain/design-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/plan-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/task-rules.spec.ts`
- `apps/api/test/integration/plan.int-spec.ts`
- `apps/api/test/integration/tasks.int-spec.ts`
- `apps/dashboard/e2e/plan.spec.ts`
- `apps/dashboard/src/modules/team/features/plan/plan.page.test.tsx`
<!-- /code-map -->
