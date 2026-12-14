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
| Chat (the buttons under each reply) | dashboard `/w/{workspaceId}/chat` | whoever can open the workspace |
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
