# Plan and tasks

**Apps:** api, dashboard
**Status:** in progress. Built 2026-12-15 (plan 08, step 8, first part), behind `agents`: the Strategist's plan, editing it and approving it. Not built yet: running the tasks (the worker jobs), their drafts, and the staff numbers.

## Purpose

A campaign's work starts from a plan the person approved, so nothing runs and nothing is charged that they did not agree to. The Strategist writes the plan in one AI action; the person changes or removes tasks and approves it; each line then becomes a task for one hired role.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Plans)
    participant M as text model
    D->>A: plan_get
    A-->>D: no plan, and whether the Strategist can be asked
    D->>A: plan_draft
    A->>M: one action, team.plan (brief, goal, summary, latest messages, hired roles, products)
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
- **Who can be asked.** The workspace must have hired the Strategist and at least one role that makes things (`plan_needs_team` otherwise). The Strategist only plans: no task is for it.
- **What the Strategist reads:** the compiled brief (workspace-brief.md), the campaign's goal and working summary, the chat's latest 8 messages, the hired roles it may give work to, and the brief's product names.
- **What it answers:** at most 10 tasks, each with a role, what to make (up to 300 characters), the products it is about, and at most one earlier task it waits for.
- **The answer is checked** (Zod). Not a plan: no JSON, no task, more than 10, a role that is not hired, or a task waiting for one that is not before it. It is then asked for once more; a second failure answers `plan_failed`. A product name that is not in the brief is dropped and the task stands.
- **Both attempts are charged**, and added to the campaign's credits. No cost is shown before; the plan shows the credits it used.
- **Editing a draft:** change what a task asks for, or remove it. A task that waited for a removed one waits for nothing. Removing the last task removes the plan. There is no adding a task by hand.
- **Asking again** replaces the draft, with any changes made to it.
- **Approving** makes a task of each line with the same id: `queued`, or `waiting` when it starts from another task's approved draft. It is refused (`plan_needs_team`) when a line's role was let go since. An approved plan is final: it is not edited or asked for again (`plan_approved`). Approving twice changes nothing.
- **One request for a plan at a time** per campaign (`plan_running`).
- **A campaign's state** follows its plan and tasks (ai-and-chat.md, Campaigns): a draft until the plan is approved, being prepared while tasks are open, created once every task that was not cancelled is approved.
- **Task statuses:** queued, waiting, working, in review, approved, changes requested, failed, cancelled. Only the first two are reached until the tasks run.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/campaigns/{campaignId}/plan` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan` | `plan_get` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan` | `plan_draft` | the same |
| `PUT /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}` | `plan_editTask` | the same |
| `DELETE /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}` | `plan_removeTask` | the same |
| `POST /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/approve` | `plan_approve` | the same |

Every route answers `team_closed` while the flag is off. `plan_draft` is limited to 20 an hour per person.

## Actions

```mermaid
flowchart LR
    campaign[/campaign page/] --> plan[Plan]
    plan --> ask[Ask for a plan] --> draft[draft plan]
    draft --> edit[Edit a task] --> draft
    draft --> remove[Remove a task] --> draft
    draft --> again[Ask again] --> draft
    draft --> approve[Approve the plan] --> tasks[tasks with their status]
    plan --> team[Hire your Strategist first: Open your team]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Open the plan | a campaign's header, **Plan** (shown while `agents` is on); members | `plan_get` | the page's loader | no plan, the draft, or the tasks. Failed: what happened and **Try again**; a campaign that is gone: the way back to the campaigns |
| Ask for a plan | **Ask for a plan**; **Ask again** on a draft | `plan_draft` | the button is busy, and a line says it can take a minute | the draft's tasks. Refusals show above the plan (`plan_failed`, `plan_needs_team`, `credits_exhausted`, `ai_unavailable`…) |
| Change a task | its row, **Edit**: one row open at a time, the rest wait | `plan_editTask` | **Done** is busy | the row closes with the saved text. Errors under the field |
| Remove a task | its row, **Remove** | `plan_removeTask` | that button is busy | the row is gone |
| Approve | **Approve the plan** | `plan_approve` | the button is busy | each task shows its status; editing is over |

Without the Strategist and one more role hired, the page says who to hire and links to the team page.

## Data

```mermaid
erDiagram
    Campaign ||--o| CampaignPlan : has
    CampaignPlan ||--o{ CampaignTask : "became, on approval"
    Campaign ||--o{ CampaignTask : has
    CampaignTask ||--o{ CampaignTask : "waits for"
    User ||--o{ CampaignPlan : "asked for, approved (cleared when the person is deleted)"
```

- `CampaignPlan`: one per campaign. While a draft, its lines are JSON; once approved the lines are emptied and the tasks carry them.
- `CampaignTask`: the role, what to make, the brief products it is about (ids, not foreign keys: a product removed from the brief is left out when shown), the task it waits for, its place and its status.
- Both go with their campaign (rules `team.campaign_plans`, `team.campaign_tasks`).

## Admin monitoring and controls

- **Kill switch:** the flag `agents` (team-roles.md). Off: the plan page is hidden and its routes refuse; plans and tasks stay saved.
- **Cost:** each request is an AI action `team.plan`, in the AI call records and the ledger like every other, under the daily cap.
- **Log:** `plan.drafted`, `plan.draft_failed`, `plan.edited`, `plan.approved`, with ids, counts and credits. The goal, the messages and a task's text are never logged.
- **Not built yet:** tasks per status, stuck and failed tasks with retry and cancel, and credits by role. They come with the jobs that run the tasks.

## Release

Ships with `agents` off, and stays off until tasks run: an approved plan's tasks would otherwise wait with nothing to do them. To stop it, turn the flag off; nothing needs clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/plans.ts
files:
  apps/api/src/modules/core/team/domain/plan*
  apps/api/src/modules/customer/team/features/plan/**
  apps/api/test/integration/plan.int-spec.ts
  apps/dashboard/src/modules/team/features/plan/**
  apps/dashboard/src/modules/team/shared/plan*
  apps/dashboard/e2e/plan.spec.ts
uses:
  providers/ai: the shape of a turn sent to the text model
  core/ai: the plan is an AI action through AiRunner, written from a campaign's goal, summary and messages
  core/brief: the compiled brief the plan starts from, and the products a task names
  core/accounts: who is a member of the workspace
  core/auth: the signed-in person who asks and approves
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/plans.ts`. A campaign's plan (docs/features/plan-and-tasks.md): the Strategist writes a task list in one AI action, the person edits and approves it, and only then do tasks exist. Nothing here runs a task.

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `plan-rules.ts` | The rules of a campaign's plan (docs/features/plan-and-tasks.md): what the Strategist is asked, how its answer is checked, how a person edits the lines, and what state a line's task starts in. |  |
| `plan.dto.ts` | What the plan routes take and answer (docs/features/plan-and-tasks.md). |  |
| `plans.ts` | A campaign's plan (docs/features/plan-and-tasks.md): the Strategist writes a task list in one AI action, the person edits and approves it, and only then do tasks exist. Nothing here runs a task. | `CampaignPlan`, `CampaignTask` |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `plan/plan.controller.ts` | A campaign's plan (docs/features/plan-and-tasks.md): the Strategist's task list, edited and approved by a person before anything runs. Everyone who can open the workspace. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `plan/plan-task-row.tsx` | A task of a plan as a summary row: who makes it, what, for which products and after which task. In a draft plan it opens to change its text, one row at a time. |
| `plan/plan-task.schema.ts` | The form rules of a plan task's text. Mirrors the API's EditPlanTaskDto (TASK_WHAT_MAX in plan-rules.ts), which checks again. |
| `plan/plan.page.tsx` | A campaign's plan (plan-and-tasks.md): the Strategist's tasks, which the person edits and approves before anything runs; then the tasks with their status. UI only; see usePlan. |
| `plan/use-plan.ts` | A campaign's plan (plan-and-tasks.md): reading it, asking the Strategist, removing a task and approving. Every change answers the whole plan, which is shown as saved. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `plan-queries.ts` | A campaign's plan, with its cache key (under the workspace's campaigns, so they are refreshed together). |
| `plan.service.ts` | API calls for a campaign's plan (plan-and-tasks.md). Hooks and queries call these, never `api` directly. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/ai` | the plan is an AI action through AiRunner, written from a campaign's goal, summary and messages | `AiRunner`, `Campaigns` |
| `core/auth` | the signed-in person who asks and approves | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | the compiled brief the plan starts from, and the products a task names | `Briefs`, `firstJsonObject` |
| `providers/ai` | the shape of a turn sent to the text model | `TextTurn` |

**Tests**

- `apps/api/src/modules/core/team/domain/plan-rules.spec.ts`
- `apps/api/test/integration/plan.int-spec.ts`
- `apps/dashboard/e2e/plan.spec.ts`
- `apps/dashboard/src/modules/team/features/plan/plan.page.test.tsx`
<!-- /code-map -->
