# Feedback on outputs

**Apps:** api, dashboard, admin
**Status:** built 2026-12-14 (plan 08, section 19), behind `ai_feedback`. Chat replies only: drafts and media files join when those features exist.

## Purpose

People rate what their team writes, and report what is wrong. Staff read it to judge the models in real use, next to the owner's own tests. Feedback changes nothing by itself: not the output, not later replies, not a setting. It is never sent to a model.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API
    participant S as admin
    D->>A: feedback_rateChatReply (rating, or a report)
    A->>A: one item per person per reply, with the model, provider and credits copied
    S->>A: aiFeedback_list, aiFeedback_numbers
    S->>A: aiFeedback_get (the output, the notes)
    S->>A: aiFeedback_viewRequest
    A->>A: audit feedback.request_viewed
    S->>A: aiFeedback_review (internal note)
    A->>A: audit feedback.reviewed
```

- **Rate:** good or not good, in one tap. Sending again replaces it.
- **Report:** a reason from a short list on a not-good rating, with optional notes (up to 1,000 characters, any language). Notes need a reason. A rating turned good drops the report.
- **Who:** anyone who can open the workspace, on its replies. A failed reply cannot be rated: nothing was written.
- **One item per person per output.** Each person sees only their own.
- **Copied when given:** the model, the provider, the action and the credits the output used. A later change of model does not rewrite it.
- **The output is not tied to the feedback.** Deleting the conversation leaves the item, without its output.
- **Staff read, they decide.** A default changes only by a setting, audited.

To rate a new kind of output: add its value to `OutputKind`, a method like `rateChatReply` that checks the output belongs to the workspace, and the way staff see it in `AiFeedback.get` and `request`.

## Routes

| Page | Path | Who may open it |
| --- | --- | --- |
| Chat (the buttons under each reply) | dashboard `/w/{workspaceId}/campaigns/{campaignId}` | whoever can open the workspace |
| AI feedback | admin `/ai/feedback` (`?item=` opens one) | staff; reached from the AI page, which is for `admin` |

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `PUT /v1/workspaces/{workspaceId}/chat/replies/{messageId}/feedback` | `feedback_rateChatReply` | whoever can open the workspace |
| `GET /v1/admin/ai-feedback` | `aiFeedback_list` | staff |
| `GET /v1/admin/ai-feedback/numbers` | `aiFeedback_numbers` | staff |
| `GET /v1/admin/ai-feedback/{feedbackId}` | `aiFeedback_get` | staff |
| `POST /v1/admin/ai-feedback/{feedbackId}/request-view` | `aiFeedback_viewRequest` | staff |
| `POST /v1/admin/ai-feedback/{feedbackId}/review` | `aiFeedback_review` | staff |
| `DELETE /v1/admin/ai-feedback/{feedbackId}` | `aiFeedback_delete` | staff, `admin` |

The caller's own rating comes with each reply in `chat_get`.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Rate a reply | chat, the two buttons under a reply | `feedback_rateChatReply` | buttons disabled | the chosen one is filled; a line says when it was not saved. `ai_feedback_closed`, `not_found` |
| Report a reply | chat, **Report**, a dialog | `feedback_rateChatReply` | **Send report** disabled | the dialog closes and the button reads **Reported**; errors show in the dialog. `validation_failed` |
| Filter the list | admin, the selects and the two days | `aiFeedback_list`, `aiFeedback_numbers` | loading rows | the filters stay in the address |
| Open an item | admin, **Open** | `aiFeedback_get` | "Loading" | the rating, report, notes and output |
| Show what was asked | item, **Show request** | `aiFeedback_viewRequest` | button disabled | the message the reply answered; audited each time |
| Mark reviewed, note | item, **Mark reviewed** or **Save note** | `aiFeedback_review` | button disabled | "Saved."; audited without the note's text |
| Delete an item | item, **Delete item**, then **Delete**; `admin` | `aiFeedback_delete` | button disabled | the dialog closes; audited without the notes. `forbidden` |

## Data

`OutputFeedback`: the workspace, the output's kind and id, the action, model, provider, role and credits copied from it, the rating, the report reason, the notes, who gave it and when, the status (`new`, `reviewed`), who reviewed it and when, and staff's internal note.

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
  apps/api/src/modules/admin/ai/retention.ts
  apps/dashboard/src/modules/chat/features/reply-feedback/**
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

**Start here:** `apps/api/src/modules/core/ai/domain/output-feedback.ts`. Feedback on outputs (docs/features/output-feedback.md): a person rates, and can report, an output they can open. One item per person per output.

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

**`apps/api/src/modules/admin/ai/`**

| File | What it is for |
| --- | --- |
| `retention.ts` | Retention rules of staff's AI module (data-retention.md): the AI settings row is kept. |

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
| `output-feedback-rules.ts` | The rules of one feedback item (docs/features/output-feedback.md): a rating alone is enough; a report is a reason on a not-good rating; notes belong to a report and are optional. |  |
| `output-feedback.dto.ts` | The caller's own feedback on an output. |  |
| `output-feedback.ts` | Feedback on outputs (docs/features/output-feedback.md): a person rates, and can report, an output they can open. One item per person per output. | `OutputFeedback` |

**`apps/api/src/modules/customer/ai/features/`**

| File | What it is for |
| --- | --- |
| `output-feedback/output-feedback.controller.ts` | Feedback on outputs (docs/features/output-feedback.md). Everyone who can open the workspace. |

**`apps/dashboard/src/modules/chat/features/`**

| File | What it is for |
| --- | --- |
| `reply-feedback/reply-feedback.schema.ts` | The report form of a reply: the reasons offered and an optional note (output-feedback.md). Pure. |
| `reply-feedback/reply-feedback.tsx` | Under a reply: rate it in one tap, or report it with a reason (output-feedback.md). The person's own rating stays marked. |
| `reply-feedback/use-reply-feedback.ts` | A person's rating and report of one reply (output-feedback.md). The saved feedback is written into the conversation already loaded, so the buttons show it at once. |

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
- `apps/dashboard/src/modules/chat/features/reply-feedback/reply-feedback.test.tsx`
<!-- /code-map -->
