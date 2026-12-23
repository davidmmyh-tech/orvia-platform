# Support chat

**Apps:** api, dashboard, admin
**Status:** built (2026-12-22): the API, the dashboard's Help panel, the admin's inbox, conversation and hours pages, the `support` staff role, and their unit, integration, component and e2e tests (the dashboard in English and Arabic, the admin in English).

## Purpose

A merchant can ask Orvistra for help from any page of the dashboard, and staff answer from the admin. It is live over the same connection as a store's chat ([realtime.md](realtime.md)) and works as a help desk: one conversation at a time per user, taken by one staff member, with the merchant's context beside it.

## Main flow

```mermaid
stateDiagram-v2
    [*] --> waiting_on_staff: merchant writes
    waiting_on_staff --> waiting_on_merchant: staff reply
    waiting_on_merchant --> waiting_on_staff: merchant replies
    waiting_on_staff --> closed: staff close
    waiting_on_merchant --> closed: staff close, or 7 days with no reply (no_reply)
    closed --> [*]: deleted 90 days after closing
```

A closed conversation never opens again: the user's next line starts a new one.

```mermaid
sequenceDiagram
    participant D as Dashboard (Help)
    participant A as API
    participant S as Admin (/support)
    D->>A: POST /v1/support/lines (workspace, page, words or a picture)
    A-->>S: support.changed (support:staff room)
    S->>A: POST …/take, then POST …/lines
    A-->>D: support.changed (the user's room)
    Note over A,D: no dashboard open: the "support answered you" email, at most once an hour
```

- **The merchant's side:** Help in the dashboard's top bar (a life buoy, with a dot once support answered) opens a panel over the page. The first line keeps where they were: the workspace they are in and the page's path (never its query or fragment), so staff do not have to ask. Pictures are taken like a store chat's: by a button, dropped on the box or pasted. Closed conversations stay readable until they are deleted. Opening the panel marks staff's answer read.
- **The staff side:** `/support` in the admin: Unassigned, Mine, Waiting on the merchant, Closed, with the numbers above. A staff member takes a conversation before answering, so two never answer the same one (a reply to one nobody has takes it; one someone else has refuses with `support_taken`); an admin can give it to someone else. Notes sit in the thread, dashed, and never reach the merchant. Beside the thread: who wrote (email, language), the plan, their workspaces, the workspace and page they wrote from; an admin also has the link to the account.
- **Who:** the staff role `support` sees the support pages only; admins can do everything support can, and only they give a conversation to someone or change the hours. Editors have no support. Any signed-in user of the dashboard can write, for themselves, from a workspace they can open.
- **Support hours** are set by staff admins in the admin, per weekday in Cairo's time, with the same editor and the same rules as a store's chat hours. Outside them the panel says when answers come (the API works out the next opening) and still takes the message.
- **Email:** when staff reply and the user has no dashboard open (no socket in their room on any API copy), they get "Orvistra support answered you" with a link to `/support`, which opens the panel over the home page. At most one per conversation an hour; the reply's words are never in it.

## Data

- `support_conversations`: the user, the account and workspace they wrote from (the workspace cleared if it is deleted), the page's path, status (`waiting_on_staff`, `waiting_on_merchant`, `closed`), when the status began, the staff member it is with, unread by the user, when the last email went, when and why it closed (`staff`, `no_reply`).
- `support_lines`: the user or the staff member who wrote it, `internal` (a note), the words, and a picture (a `support_picture` file of the conversation's workspace, never listed among its files or counted).
- `support_hours`: one row, the hours per weekday.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | the Help panel, on every signed-in page | any signed-in user | flag `support_chat` off: no Help button |
| dashboard | `/support` (the email's link) | any signed-in user | opens Help over `/`; signed out: sign in first |
| admin | `/support`, `/support/{conversationId}` | staff `support` and `admin` | `editor`: `/cms` |
| admin | `/support/hours` | staff `support` (read only) and `admin` | `editor`: `/cms` |
| admin | every other page | `admin`, `editor` as before | `support`: `/support` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/support` | `support_mine` | a signed-in user, their own |
| `GET /v1/support/conversations/{conversationId}` | `support_open` | a signed-in user, their own |
| `POST /v1/support/conversations/{conversationId}/read` | `support_markRead` | a signed-in user, their own |
| `POST /v1/support/lines` | `support_write` | a signed-in user, from a workspace they can open; 30 a minute |
| `GET /v1/support/pictures/{fileId}` | `support_picture` | a signed-in user, their conversations' pictures |
| `GET /v1/admin/support/conversations` | `supportStaff_list` | staff `support`, `admin` |
| `GET /v1/admin/support/conversations/{conversationId}` | `supportStaff_open` | staff `support`, `admin` |
| `POST /v1/admin/support/conversations/{conversationId}/take` | `supportStaff_take` | staff `support`, `admin` |
| `POST /v1/admin/support/conversations/{conversationId}/assign` | `supportStaff_assign` | staff `admin` |
| `POST /v1/admin/support/conversations/{conversationId}/lines` | `supportStaff_write` | staff `support`, `admin` |
| `POST /v1/admin/support/conversations/{conversationId}/close` | `supportStaff_close` | staff `support`, `admin` |
| `GET /v1/admin/support/pictures/{fileId}` | `supportStaff_picture` | staff `support`, `admin` |
| `GET /v1/admin/support/staff` | `supportStaff_answering` | staff `support`, `admin` |
| `GET /v1/admin/support/hours` | `supportStaff_hours` | staff `support`, `admin` |
| `PUT /v1/admin/support/hours` | `supportStaff_saveHours` | staff `admin` |
| `GET /v1/admin/support/summary` | `supportStaff_summary` | staff `support`, `admin` |
| `POST /v1/admin/realtime/ticket` | `realtime_staffTicket` | staff `support`, `admin` |

## Actions

| Action | Where, who | Endpoint | While waiting | Result and errors |
| --- | --- | --- | --- | --- |
| Open Help | dashboard top bar, any user | `support_mine` | the panel's loader | the hours line, the open conversation or the intro, earlier ones; a failure with Try again; staff's answer marked read (`support_markRead`) |
| Write | Help panel, Enter or Send | `support_write` | Send is busy; the box keeps the words | the line shows, the box empties; `validation_failed`, `file_too_large`, `file_type_unsupported`, `storage_unavailable`, `support_closed` under the box, the words kept |
| Read an earlier conversation | Help panel, Earlier conversations | `support_open` | a loader | its lines, read only; `support_conversation_not_found` |
| Choose a list | admin `/support`, tabs | `supportStaff_list` | table loading rows | the list, or what it holds when empty; a failure with Try again |
| Take it | admin conversation, staff | `supportStaff_take` | the button is busy | "With you"; `support_taken`, `support_conversation_closed` on the line kept for it |
| Give to | admin conversation, staff `admin` | `supportStaff_assign` | the select is disabled | "With {name}"; `validation_failed` |
| Answer, or add a note | admin conversation, the composer with "Note for staff" | `supportStaff_write` | Send is busy | the line shows (a note dashed); `support_taken` for an answer to one someone else has |
| Close | admin conversation | `supportStaff_close` | the button is busy | "Closed", the composer gone |
| Save hours | admin `/support/hours`, staff `admin`, one day at a time | `supportStaff_saveHours` | Save is busy | "Saved."; a day's problem is said on Done before sending; `validation_failed` |

```mermaid
flowchart LR
    help[Help panel] -->|Write| line[line shown]
    help -->|Earlier conversations| earlier[closed conversation, read only]
    inbox["/support"] -->|row| conv["/support/{id}"]
    conv -->|Take it| mine[With you]
    conv -->|Give to, admin| other[With someone]
    conv -->|Answer| waiting[Waiting on the merchant]
    conv -->|Note for staff| note[note in the thread]
    conv -->|Close| closed[Closed]
    inbox -->|Support hours| hours["/support/hours"]
```

## Rules and edge cases

- Audit events for every staff action: `support.taken`, `support.assigned`, `support.replied`, `support.noted`, `support.closed`, `support.hours_changed`; ids only, never the words. Log events (`support.started`, `support.user_line`, `support.staff_replied`, `support.staff_noted`, `support.closed_no_reply`) carry ids and counts.
- The worker closes, each hour, what waited on the merchant 7 days (`no_reply`).
- Limits: 30 lines a minute per user; a line up to 2,000 characters, or a picture alone (JPEG, PNG or WebP up to 10 MB, kept at 1600 px).
- A picture belongs to the conversation's workspace; a conversation whose workspace was deleted takes no new picture (`validation_failed` on `file`).
- The admin is English only; a merchant's words are shown as written (`dir="auto"`).
- Monitoring in the admin, above the inbox: waiting on support (and of those, not taken), waiting on the merchant, the oldest wait, the median minutes to a first reply over conversations started in the last 7 days.
- Retention: a conversation, its lines and their pictures are deleted 90 days after it closes (`support.conversations`, `support.lines`), and at once with the user or the account. The hours are kept (`support.hours`).
- The `support_chat` flag: off, the dashboard shows no Help button and the user's side answers `support_closed`; staff still read every conversation, but nothing new is written, taken or closed. Nothing stored is lost.
- Staff routes: an admin route that names no roles allows `admin` and `editor` only, so support staff reach nothing they are not named for ([staff-login.md](staff-login.md), Roles).

## Code map

<!-- code-map
start: apps/api/src/modules/core/support/domain/support-conversations.ts
files:
  apps/api/src/modules/core/support/**
  apps/api/src/modules/customer/support/**
  apps/api/src/modules/admin/support/**
  !apps/api/src/modules/admin/support/features/live/**
  apps/api/prisma/schema/support.prisma
  apps/api/test/integration/support-chat.int-spec.ts
  apps/dashboard/src/modules/support/**
  apps/admin/src/modules/support/**
  apps/dashboard/e2e/support.spec.ts
  apps/admin/e2e/support.spec.ts
uses:
  core/auth: the workspaces a user can open, and the dashboard's link in the email
  core/files: a line's picture, kept in the conversation's workspace
  core/flags: the `support_chat` kill switch
  core/notifications: the "support answered you" email
  core/realtime: telling the user and staff a conversation changed, and whether the user has the dashboard open
  core/commerce: the time zone the hours are in
  core/sites: the list cursor the inbox pages with
  core/inbox: the hours' shape, the same as a store chat's
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/support/domain/support-conversations.ts`. Support conversations (docs/features/support-chat.md): a dashboard user asks Orvistra, staff answer from the admin.

**`apps/admin/src/modules/support/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the support module (merchants' conversations with Orvistra's support). Other code imports only from here. |
| `routes.tsx` | The admin's support pages (support-chat.md): the inbox, one conversation, and the hours. Support staff and admins; editors go to the CMS. |

**`apps/admin/src/modules/support/features/`**

| File | What it is for |
| --- | --- |
| `conversation/conversation.page.tsx` | One merchant's conversation with support (support-chat.md): the thread with staff's notes, who has it, and the account beside it. Take it to answer; a note stays with staff. |
| `conversation/use-conversation.ts` | One support conversation for staff (support-chat.md): read live; taken, given to someone (an admin), closed; answered or noted. Each action waits for the API, which says who has it. |
| `hours/support-hours.page.tsx` | Support's hours (support-chat.md), in Cairo's time: outside them the dashboard's Help panel says when answers come and still takes the message. Staff admins change them; support staff read them. |
| `hours/use-support-hours.ts` | Support's hours (support-chat.md): read, edited one day at a time (Cancel puts the day back), saved as one; a day's problem is said on Done before anything is sent. The API checks again. |
| `inbox/support-inbox.page.tsx` | The support inbox (support-chat.md): merchants' conversations by who they wait on, waiting ones the oldest first. Kept current by the live connection. |
| `inbox/support-numbers.tsx` | The support inbox's numbers (support-chat.md, Monitoring): what waits on whom, the oldest wait, how soon staff first answer. Counts only. |

**`apps/admin/src/modules/support/shared/`**

| File | What it is for |
| --- | --- |
| `support-queries.ts` | The admin's support reads (support-chat.md), shared by its features; the live connection reads them all again. |
| `support.service.ts` | The admin's support calls (support-chat.md): the inbox, a conversation and what staff do to it, the hours and the numbers. |
| `use-live-support.ts` | Reads support again when the live connection says a conversation changed, and after any gap (support-chat.md). |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `support.prisma` | Where a support conversation stands (docs/features/support-chat.md). |

**`apps/api/src/modules/admin/support/`**

| File | What it is for |
| --- | --- |
| `support.module.ts` | The admin's support inbox, hours and live connection (docs/features/support-chat.md). |

**`apps/api/src/modules/admin/support/features/`**

| File | What it is for |
| --- | --- |
| `conversations/conversations.controller.ts` | The admin's support inbox (docs/features/support-chat.md): support staff and admins read, take, answer, note and close; an admin gives a conversation to someone else. |
| `hours/hours.controller.ts` | Support's hours and numbers in the admin (docs/features/support-chat.md): support staff read them; only an admin changes the hours. |

**`apps/api/src/modules/core/support/`**

| File | What it is for |
| --- | --- |
| `retention.ts` | How long support conversations are kept (support-chat.md): 90 days after closing, lines and pictures going with them; hours kept for good. |
| `support.jobs.module.ts` | Support's job: closing what waited on the merchant too long. Only the worker imports this. |
| `support.module.ts` | Public surface for other modules (they import only this file). |

**`apps/api/src/modules/core/support/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `support-conversations.ts` | Support conversations (docs/features/support-chat.md): a dashboard user asks Orvistra, staff answer from the admin. | `SupportConversation`, `SupportLine` |
| `support-hours.ts` | Support's hours (docs/features/support-chat.md), one row set by staff, in Cairo's time: outside them the Help panel says when answers come and still takes the message. Same shape and checks as a store's chat hours. | `SupportHours` |
| `support-numbers.ts` | The support inbox's numbers for staff (support-chat.md, Monitoring): what waits on whom, the oldest wait, and how soon staff first answer. |  |
| `support-rules.ts` | The support chat's rules (docs/features/support-chat.md): its bounds, how long things wait, and which conversations each of the staff inbox's lists holds. Pure: no database, no clock of its own. |  |
| `support.dto.ts` | Support conversations as a user and staff see them, and support's hours (docs/features/support-chat.md). |  |
| `support.events.ts` | Log event names for support conversations (backend-logging skill). Ids and counts only: never what anyone wrote. |  |

**`apps/api/src/modules/core/support/jobs/`**

| File | What it is for |
| --- | --- |
| `close-unanswered.processor.ts` | Every hour: conversations that waited on the merchant 7 days with no word are closed (`no_reply`). |

**`apps/api/src/modules/customer/support/`**

| File | What it is for |
| --- | --- |
| `support.module.ts` | The dashboard's way to Orvistra's support (docs/features/support-chat.md). |

**`apps/api/src/modules/customer/support/features/`**

| File | What it is for |
| --- | --- |
| `help/help.controller.ts` | The dashboard's Help panel: a signed-in user asks Orvistra's support and reads the answers (docs/features/support-chat.md). |

**`apps/dashboard/src/modules/support/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the support module (the user's chat with Orvistra's support). Other code imports only from here. |
| `messages.ts` | Strings of the Help panel, the user's chat with Orvistra's support (`support.*`, support-chat.md). Arabic copy needs native review before launch. |
| `routes.tsx` | `/support`, where the "support answered you" email leads (support-chat.md): it leaves word for the Help panel to open and goes home, so the answer shows over the page the user lands on. |

**`apps/dashboard/src/modules/support/features/`**

| File | What it is for |
| --- | --- |
| `help/help.panel.tsx` | The top bar's Help (support-chat.md): a panel over the page where the user writes to Orvistra's support and reads the answers, live. A dot says support answered. |
| `help/use-help.ts` | The Help panel's data (support-chat.md): the user's conversation, kept current by the live connection; writing, which starts one when none is open; an earlier one read on its own; staff's answer marked read while the panel shows it. |

**`apps/dashboard/src/modules/support/shared/`**

| File | What it is for |
| --- | --- |
| `support-queries.ts` | The Help panel's reads (support-chat.md), shared by its features. |
| `support.service.ts` | The Help panel's calls to the API (support-chat.md): the user's own conversations with Orvistra's support. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/auth` | the workspaces a user can open, and the dashboard's link in the email | `AuthenticatedUser`, `CurrentUser`, `DashboardLinks`, `openWorkspaces` |
| `core/commerce` | the time zone the hours are in | `STORE_COUNTRY` |
| `core/files` | a line's picture, kept in the conversation's workspace | `Files`, `OpenedFile`, `UploadInterceptor`, `UploadedBytes` |
| `core/flags` | the `support_chat` kill switch | `FeatureFlags` |
| `core/inbox` | the hours' shape, the same as a store chat's | `ChatHoursDto` |
| `core/notifications` | the "support answered you" email | `Notifications` |
| `core/realtime` | telling the user and staff a conversation changed, and whether the user has the dashboard open | `Realtime` |
| `core/sites` | the list cursor the inbox pages with | `decodeCursor`, `encodeCursor` |

**Tests**

- `apps/admin/e2e/support.spec.ts`
- `apps/admin/src/modules/support/features/conversation/conversation.page.test.tsx`
- `apps/admin/src/modules/support/features/hours/support-hours.page.test.tsx`
- `apps/admin/src/modules/support/features/inbox/support-inbox.page.test.tsx`
- `apps/api/src/modules/core/support/domain/support-rules.spec.ts`
- `apps/api/test/integration/support-chat.int-spec.ts`
- `apps/dashboard/e2e/support.spec.ts`
- `apps/dashboard/src/modules/support/features/help/help.panel.test.tsx`
<!-- /code-map -->
