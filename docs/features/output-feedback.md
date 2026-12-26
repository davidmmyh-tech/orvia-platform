# Feedback on outputs

**Apps:** api, dashboard, admin
**Status:** built 2026-12-14 (plan 08, section 19), behind `ai_feedback`, for chat replies. Since 2026-12-21 (plan 15, stage 1) for everything the team writes or makes, the same way.

## Purpose

People rate what their team writes or makes, and report what is wrong. Staff read it to judge the models in real use, next to the owner's own tests. Feedback changes nothing by itself: not the output, not later replies, not a setting. It is never sent to a model.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API
    participant S as admin
    D->>A: feedback_rate (kind, output, rating or a report)
    A->>A: the module that owns the kind finds the output in the workspace
    A->>A: one item per person per output, with the model, provider, action, role and credits copied
    S->>A: aiFeedback_list, aiFeedback_numbers
    S->>A: aiFeedback_get (the output, the notes)
    S->>A: aiFeedback_viewRequest
    A->>A: audit feedback.request_viewed
    S->>A: aiFeedback_review (internal note)
    A->>A: audit feedback.reviewed
```

- **Rate:** good or not good, in one tap. Sending again replaces it.
- **Report:** a reason from a short list on a not-good rating, with optional notes (up to 1,000 characters, any language). Notes need a reason. A rating turned good drops the report.
- **Who:** anyone who can open the workspace, on its outputs. Only what came back can be rated: a failed reply or a run that made nothing is `not_found`.
- **What can be rated** (`OutputKind`), each the same way, with one control in the dashboard (`RateOutput`):

| Kind | What | Where in the dashboard |
| --- | --- | --- |
| `chat_reply` | A reply of the Team chat in a chat | under the reply |
| `role_reply` | A role's answer in a talk with it | nowhere now: talking to a role was removed (plan 15, stage 8). The kind stays for the answers kept from before, and staff still see the feedback given on them |
| `campaign_plan` | A campaign's plan | the plan page |
| `task_draft` | A task's draft: text, a picture set as a whole, a 3D model, a landing page | the draft's review window |
| `draft_picture` | One picture of a set | under the picture, in the review window |
| `product_draft` | The Store manager's draft of a product | its review window |
| `site_fill` | The Web designer's draft of the site | when a run ends, and on a proposal |
| `page_run` | The Web designer's draft of a custom page | when a run ends, in the page editor |

- **Each draft keeps the model that made it** (`model`, `provider` on the draft's own row, from 2026-12-21), so a rating copies it as a chat reply's does. Older drafts show none.
- **One item per person per output.** Each person sees only their own.
- **Copied when given:** the model, the provider, the action, the role that made it and the credits the output used. A chat reply copies no role (the Team chat's replies are told apart by their action, `chat`). A later change of model does not rewrite it.
- **The output is not tied to the feedback.** Deleting the conversation leaves the item, without its output.
- **Staff read, they decide.** A default changes only by a setting, audited.

To rate a new kind of output: add its value to `OutputKind`, keep the model on the output's row, and register a `FeedbackTarget` from the module that owns it (`FeedbackTargets.register`): how to find it in a workspace, what staff see of it and what was asked. The AI module knows no other module's data. Then put `RateOutput` where the output is shown.

## Routes

| Page | Path | Who may open it | Otherwise |
| --- | --- | --- | --- |
| Every place in the table above | dashboard | whoever can open the workspace | as the page it is on |
| AI feedback | admin `/ai/feedback` (`?item=` opens one; the filters are in the address) | staff, `admin` and `editor`; reached from the AI page and the menu entry under AI, both of which only an `admin` sees | signed out: the admin's sign-in |

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `PUT /v1/workspaces/{workspaceId}/feedback/{kind}/{outputId}` | `feedback_rate` | whoever can open the workspace |
| `GET /v1/workspaces/{workspaceId}/feedback/{kind}?ids=` | `feedback_mine` | whoever can open the workspace |
| `GET /v1/admin/ai-feedback` | `aiFeedback_list` | staff |
| `GET /v1/admin/ai-feedback/numbers` | `aiFeedback_numbers` | staff |
| `GET /v1/admin/ai-feedback/{feedbackId}` | `aiFeedback_get` | staff |
| `POST /v1/admin/ai-feedback/{feedbackId}/request-view` | `aiFeedback_viewRequest` | staff |
| `POST /v1/admin/ai-feedback/{feedbackId}/review` | `aiFeedback_review` | staff |
| `DELETE /v1/admin/ai-feedback/{feedbackId}` | `aiFeedback_delete` | staff, `admin` |

The caller's own rating comes with each reply in `chat_get`; elsewhere the control reads it with `feedback_mine` (up to 100 ids).

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Rate an output | the two buttons under it | `feedback_rate` | buttons disabled | the chosen one is filled; a line says when it was not saved. `ai_feedback_closed`, `not_found` |
| Report an output | **Report**, a dialog | `feedback_rate` | **Send report** disabled | the dialog closes and the button reads **Reported**; errors show in the dialog. `validation_failed` |
| Filter the list | admin, the selects and the two days | `aiFeedback_list`, `aiFeedback_numbers` | loading rows | newest first, 50 a page; the filters stay in the address |
| Open an item | admin, **Open** | `aiFeedback_get` | "Loading" | the rating, report, notes and output |
| Show what was asked | item, **Show request** | `aiFeedback_viewRequest` | button disabled | for a chat reply, the message it answered; for a draft, what the role was asked to make; audited each time |
| Mark reviewed, note | item, **Mark reviewed** or **Save note** | `aiFeedback_review` | button disabled | "Saved."; audited without the note's text |
| Delete an item | item, **Delete item**, then **Delete**; `admin` | `aiFeedback_delete` | button disabled | the dialog closes; audited without the notes. `forbidden` |

## Data

`OutputFeedback`: the workspace, the output's kind (any in the table above) and id, the action, model, provider, role and credits copied from it, the rating, the report reason, the notes, who gave it and when, the status (`new`, `reviewed`), who reviewed it and when, and staff's internal note.

- Deleted with its workspace. A deleted person leaves the item without the person.
- **Notes are removed 12 months after the feedback was given** (rule `ai.feedback_notes`); the rating and reason stay.

## Admin monitoring and controls

- **Flag `ai_feedback`.** Off: the buttons are hidden and new feedback is refused; what was given stays for staff.
- **Numbers**, per model and action, over a range of UTC days (default 30): good and not-good ratings, reports by reason, how many have notes, and credits per good rating. That last one compares what a good output costs with each model.
- **Audit:** `feedback.request_viewed`, `feedback.reviewed`, `feedback.deleted`. Never the notes or the internal note's text.
- **Log:** `feedback.given`, `feedback.reviewed`, `feedback.request_viewed`, `feedback.deleted`, with ids and the rating only.
- **Privacy:** notes can hold personal data. An admin deletes an item on a person's request.

## Release

Ship with `ai_feedback` off. Turn it on with `ai_chat`. To stop it, turn the flag off: nothing needs cleaning up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/ai/domain/output-feedback.ts
files:
  apps/api/src/modules/core/ai/domain/output-feedback*
  apps/api/src/modules/customer/ai/features/output-feedback/**
  apps/api/src/modules/admin/ai/domain/ai-feedback*
  apps/api/src/modules/admin/ai/features/ai-feedback/**
  apps/dashboard/src/modules/chat/features/reply-feedback/**
  apps/dashboard/src/lib/feedback/**
  apps/api/src/modules/core/ai/domain/feedback-targets.ts
  apps/api/src/modules/core/ai/domain/made-by.ts
  apps/api/src/modules/core/team/domain/team-feedback.ts
  apps/api/src/modules/core/commerce/domain/product-draft-feedback.ts
  apps/api/src/modules/core/sites/domain/site-fill-feedback.ts
  apps/api/src/modules/core/pages/domain/page-run-feedback.ts
  apps/admin/src/modules/ai/features/ai-feedback/**
  apps/admin/src/modules/ai/features/feedback-item/**
  apps/admin/src/modules/ai/shared/ai-feedback.service.ts
  apps/admin/src/modules/ai/shared/feedback-labels.ts
  apps/api/test/integration/output-feedback.int-spec.ts
  apps/admin/e2e/ai-feedback.spec.ts
uses:
  core/flags: `ai_feedback` turns rating and reporting on
  core/accounts: who is a member of the account or workspace, and with which role
  core/auth: the signed-in person who acts
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/ai/domain/output-feedback.ts`. Feedback on outputs (docs/features/output-feedback.md): a person rates, and can report, an output they can open, of any kind the team makes. One item per person per output.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `ai-feedback/ai-feedback.page.tsx` | Feedback people gave on outputs (output-feedback.md): the numbers per model and action, then every item, newest first. Staff read and decide; feedback changes no setting by itself. |
| `ai-feedback/ai-feedback.schema.ts` | The feedback list's filters, kept in the page address so a filtered list can be shared (output-feedback.md). Pure. |
| `ai-feedback/use-ai-feedback.ts` | The feedback list for the filters, and the numbers over the same days. No markup. |
| `feedback-item/feedback-item.dialog.tsx` | One feedback item (output-feedback.md): what was rated and why, the review and the internal note. What the person asked is read only on request, and each reading is recorded. |
| `feedback-item/feedback-item.schema.ts` | The review form of one feedback item: the status staff set and their internal note (output-feedback.md). Pure. |
| `feedback-item/use-feedback-item.ts` | One feedback item for staff (output-feedback.md): its output and notes, what was asked (read only when staff ask, since each reading is recorded), the review, and deleting it. No markup. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `ai-feedback.service.ts` | API calls for staff's feedback pages (output-feedback.md). Hooks and queries call these, never `api` directly. |
| `feedback-labels.ts` | Words and badge tones for feedback, shared by the list and the item. English only: the admin has no catalogs. |

**`apps/api/src/modules/admin/ai/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `ai-feedback.dto.ts` | What staff's feedback routes take and answer (output-feedback.md): the list and its filters, one item with the output it is about, the review, and the numbers. |  |
| `ai-feedback.ts` | Staff's side of output feedback (docs/features/output-feedback.md): read, mark reviewed, note, and delete on request. Feedback never changes a setting by itself. | `OutputFeedback` |

**`apps/api/src/modules/admin/ai/features/`**

| File | What it is for |
| --- | --- |
| `ai-feedback/ai-feedback.controller.ts` | Feedback on outputs, for staff (docs/features/output-feedback.md). Admins and editors read and review; admins delete. |

**`apps/api/src/modules/core/ai/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `feedback-targets.ts` | Every kind of output that can be rated, by its kind. |  |
| `made-by.ts` | The model that made an output and the service it ran on, kept with the output so a rating of it can copy them (docs/features/output-feedback.md). |  |
| `output-feedback-rules.ts` | The rules of one feedback item (docs/features/output-feedback.md): a rating alone is enough; a report is a reason on a not-good rating; notes belong to a report and are optional. |  |
| `output-feedback.dto.ts` | The caller's own feedback on an output. |  |
| `output-feedback.ts` | Feedback on outputs (docs/features/output-feedback.md): a person rates, and can report, an output they can open, of any kind the team makes. One item per person per output. | `OutputFeedback` |

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for |
| --- | --- |
| `product-draft-feedback.ts` | The Store manager's drafts, rated like a chat reply (docs/features/output-feedback.md). Only one that came back can be rated. |

**`apps/api/src/modules/core/pages/domain/`**

| File | What it is for |
| --- | --- |
| `page-run-feedback.ts` | The Web designer's draft of a custom page, rated like a chat reply (docs/features/output-feedback.md). Only a run that wrote the page can be rated. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `site-fill-feedback.ts` | The Web designer's draft of a site, rated like a chat reply (docs/features/output-feedback.md). Only a run that made something can be rated. |

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for |
| --- | --- |
| `team-feedback.ts` | What the team makes, rated like a chat reply (docs/features/output-feedback.md): a role's answer in a talk, a campaign's plan, a task's draft and each picture of a set. |

**`apps/api/src/modules/customer/ai/features/`**

| File | What it is for |
| --- | --- |
| `output-feedback/kind.pipe.ts` | A path's kind of output, or `validation_failed`. |
| `output-feedback/output-feedback.controller.ts` | Feedback on outputs (docs/features/output-feedback.md): anything the team writes or makes, of every kind. Everyone who can open the workspace. |

**`apps/dashboard/src/lib/feedback/`**

| File | What it is for |
| --- | --- |
| `feedback-messages.ts` | Rating what the team writes or makes (`feedback.*`, output-feedback.md): the same buttons and report under a chat reply, a draft, a picture, a plan or a page. Each kind names its thing. |
| `feedback-queries.ts` | The caller's own rating of one output, read when the output is shown. It changes only by the caller's own rating, which writes it here. |
| `feedback.service.ts` | Rating what the team writes or makes (output-feedback.md): the API calls. |
| `rate-output.schema.ts` | The report form of an output: the reasons offered and an optional note (output-feedback.md). Pure. |
| `rate-output.tsx` | Under anything the team wrote or made: rate it in one tap, or report it with a reason (output-feedback.md). The person's own rating stays marked. |
| `use-rate-output.ts` | A person's rating and report of one output (output-feedback.md). `given` is the rating the screen already has (a chat's replies carry it); without it, it is read here. |

**`apps/dashboard/src/modules/chat/features/`**

| File | What it is for |
| --- | --- |
| `reply-feedback/reply-feedback.tsx` | Under a reply: the shared rating (output-feedback.md), with the rating the conversation already holds; a saved one is written into the loaded conversation so it shows at once. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account or workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | the signed-in person who acts | `AuthenticatedUser`, `CurrentUser` |
| `core/flags` | `ai_feedback` turns rating and reporting on | `FeatureFlags` |

**Tests**

- `apps/admin/e2e/ai-feedback.spec.ts`
- `apps/admin/src/modules/ai/features/ai-feedback/ai-feedback.page.test.tsx`
- `apps/admin/src/modules/ai/features/feedback-item/feedback-item.dialog.test.tsx`
- `apps/api/src/modules/admin/ai/domain/ai-feedback.spec.ts`
- `apps/api/src/modules/core/ai/domain/output-feedback-rules.spec.ts`
- `apps/api/test/integration/output-feedback.int-spec.ts`
- `apps/dashboard/src/lib/feedback/rate-output.test.tsx`
- `apps/dashboard/src/modules/chat/features/reply-feedback/reply-feedback.test.tsx`
<!-- /code-map -->
