# Your skills

**Apps:** api, dashboard
**Status:** built (decided 2026-12-30). No flag of its own: it is part of the team, so the `agents` flag closes it with the rest.

## Purpose

A business has its own way of writing and of looking, and the team's craft cannot know it. A skill is that way in the person's own words: "posts are two lines at most", "never the word cheap", "pictures in warm morning light". The workspace keeps a few of them, each for the roles it names, and every piece of work those roles make is told them after the team's own craft, which they stand over. They change what the work says and looks like, and nothing about how the team works.

## Main flow

```mermaid
flowchart TD
    chat["Chat page: the Your skills button"] --> page["/w/{id}/team/skills"]
    page --> save["skills_add, skills_change, skills_remove<br/>Skills"]
    save --> rows[(team_skills: up to 10 per workspace)]
    work["Any role's call<br/>AiRunner.start / quote"] --> own{"OwnSkills.of(workspace, role)"}
    rows --> own
    own -- "on, and for this role or for everyone" --> told["withSkills: the note and the skills,<br/>at the end of the role's system turn"]
    own -- "none" --> plain["the turns as they are"]
    told --> model[The text model]
    plain --> model
```

- **One place adds them.** Every call a role makes goes through `AiRunner`, with its workspace and its role. The runner asks `OwnSkills` and puts what it answers at the end of the call's system turn, after the role's instructions and the brief, so no module that asks a role for work knows skills exist, and a new kind of work is told them with no change. The skills themselves are the team's (`Skills` in `modules/core/team`), which registers the reader at start: the AI module knows no role.
- **They stand over the craft, by a fixed note.** `OWN_SKILLS_NOTE` is said before the skills, the same for every role: where a skill differs from what was said about style, tone, wording, length, structure, layout, design or what makes a piece good, the skill is followed.
- **They never change how the team works.** The same note says what a skill cannot touch: the shape of an answer (so the work can still be read by code), what may be made and for whom, what was said about a product's photos, people's faces and facts that must come from the business, and what is put on a piece. A skill that asks for one of those is followed in everything else it says. Rules that code enforces stay enforced whatever a skill says: words on a picture are still drawn by code, a product shot is still refused with no photo, a video's fixed rules still go with every call to a media model, and approving is still a button.
- **What a picture or video model is sent is not theirs.** A skill reaches the role that writes what a picture shows (the Designer, the Videographer); the fixed texts code sends with every picture and clip (`NO_PRODUCT_RULE`, `VIDEO_RULES`, a campaign's look) are sent as before.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/team/skills` | everyone in the workspace; the owner and admins add, change and remove | a workspace the person cannot open sends them home; with `agents` off the page says the team is not open |

The way in is the "Your skills" button at the top of the chat page (shown while `agents` is on), and the command search ("Your skills"). It is not in the side menu.

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/team/skills` | `skills_list` | everyone in the workspace |
| `POST /v1/workspaces/{workspaceId}/team/skills` | `skills_add` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/team/skills/{skillId}` | `skills_change` | the account's owner and admins |
| `DELETE /v1/workspaces/{workspaceId}/team/skills/{skillId}` | `skills_remove` | the account's owner and admins |

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Read the skills | the page, everyone | `skills_list` | a loader | a row per skill: its name, who it is for, its words (three lines), "Off" when switched off; none yet says so with what to add; a failure says so with "Try again"; a member is told who changes them |
| Add a skill | "Add a skill", owner and admins; disabled at the limit, which is said | `skills_add` | the button loads | the row; a missing name or text and no role chosen are said under their fields before sending; `skills_full` above the buttons |
| Change a skill | "Change" on its row | `skills_change` | the button loads | the form opens with the skill's own values; the row as saved; its switch is kept |
| Switch a skill on or off | the switch on its row | `skills_change` | the switch waits | "Off" on the row; a failure is said above the list and the row stays as it was |
| Remove a skill | "Remove" on its row, then a confirmation | `skills_remove` | the button loads | the row is gone; a failure is said in the dialog |

## Rules and edge cases

- **What a skill is.** A name (up to 60 characters, for the person), its words (up to 1,500), the roles it is for, and a switch. No role means every role. A workspace keeps up to 10 (`SKILLS_MAX`): together the bounds cap what is added to each call at about 15,000 characters.
- **Which roles.** `SKILL_ROLES`, answered by the API as `forRoles`: every role that writes (the Team chat, the Social manager, the Designer, the Videographer, the Store manager, the Web designer). The Product designer is not one: a 3D model is made from the photos alone, with no words a skill could change.
- **The Team chat too.** A skill for the Team chat shapes its replies and the choices it makes for a proposal or a plan (a design, a look, a mix). A campaign's plan is the Team chat's work and is told the same skills.
- **From the next piece on.** A skill is read each time a role is asked; nothing made before is made again, and a draft in review is not touched. Removing or switching off works the same way.
- **Order.** Oldest first, on the page and in what a role is told.
- **Not every call of a role.** A call that makes no work of the business's is told none: a chat's summary and a picture read into words (`skills: false` on the call).
- **Cost.** A skill is read with every call of its roles, so it adds to what each costs, a little for a short one. The most a piece may take, said before asking (a site's fill, a film), counts the skills: `AiRunner.quote` is given the workspace and the role. The page says a long skill uses a few more credits.
- **The provider's cache.** The skills sit at the end of the system turn, which stays the same from call to call until a skill changes, so it is still cached.
- **Privacy.** A skill's name and words are the business's own writing: never logged and never in an audit event. The events (`workspace.skill_added`, `workspace.skill_changed`, `workspace.skill_removed`) say which skill, its roles and its switch, and for a change whether the words changed.
- **Retention.** Deleted with the workspace (`team.skills`); when the person who last changed one is deleted, it stays without them.
- **Staff.** Nothing to switch: the `agents` flag closes the page and the endpoints with the team (`team_closed`). What happened to a workspace's skills is in the audit log. Skills cost nothing by themselves; the calls they ride on are in the AI cost views as before.
- **Not exported.** An account's export has its brief and details; the team's own work and settings (plans, posts, skills) are not in it.

## Links

- [team-roles.md](team-roles.md): the roles and what each is told.
- [ai-and-chat.md](ai-and-chat.md): the runner every call goes through, and the Team chat's own instructions. Its code map holds the two files of this feature that live there: `own-skills.ts` (the note and the registry) and the chat page's `skills-button.tsx`.
- [feature-flags-and-audit.md](feature-flags-and-audit.md): the audit log.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/skills.ts
files:
  apps/api/src/modules/core/team/domain/skill*.ts
  apps/api/src/modules/customer/team/features/skills/**
  apps/api/test/integration/skills.int-spec.ts
  apps/dashboard/src/modules/team/shared/skills*.ts
  apps/dashboard/src/modules/team/features/skills/**
  apps/dashboard/e2e/skills.spec.ts
uses:
  core/accounts: who is a member of the workspace, and with which role
  core/auth: the signed-in person who changes them
  core/ai: the runner every role's call goes through, which tells the role its skills
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/skills.ts`. A workspace's own skills (docs/features/skills.md): kept, changed and told to the roles they are for.

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `skill-rules.ts` | The rules of a workspace's own skills (docs/features/skills.md): how many it keeps, what one may hold, which roles it can be for and who is told it. Pure. |  |
| `skill.dto.ts` | A workspace's own skills as the API takes and answers them (docs/features/skills.md). |  |
| `skills.ts` | A workspace's own skills (docs/features/skills.md): kept, changed and told to the roles they are for. | `TeamSkill` |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `skills/skills.controller.ts` | The dashboard's routes for a workspace's own skills (docs/features/skills.md). |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `skills/remove-skill.dialog.tsx` | The confirmation before a skill is removed (docs/features/skills.md). UI only. |
| `skills/skill.dialog.tsx` | The form a skill is added or changed in (docs/features/skills.md). UI only. |
| `skills/skill.schema.ts` | A skill's form. It mirrors the API's bounds in `core/team/domain/skill-rules.ts` (SKILL_NAME_MAX, SKILL_TEXT_MAX, `readSkill`); the API checks again. |
| `skills/skills.page.tsx` | The page of a workspace's own skills (docs/features/skills.md). UI only. |
| `skills/use-skills.ts` | The skills page's data and forms (docs/features/skills.md). No markup. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `skills-queries.ts` | The read of a workspace's own skills, with its cache key (docs/features/skills.md). |
| `skills.service.ts` | API calls for a workspace's own skills (docs/features/skills.md). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/ai` | the runner every role's call goes through, which tells the role its skills | `OwnSkills` |
| `core/auth` | the signed-in person who changes them | `AuthenticatedUser`, `CurrentUser` |

**Tests**

- `apps/api/src/modules/core/team/domain/skill-rules.spec.ts`
- `apps/api/test/integration/skills.int-spec.ts`
- `apps/dashboard/e2e/skills.spec.ts`
- `apps/dashboard/src/modules/team/features/skills/skill.schema.test.ts`
- `apps/dashboard/src/modules/team/features/skills/skills.page.test.tsx`
<!-- /code-map -->
